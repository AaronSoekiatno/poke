import type { User } from "@supabase/supabase-js";
import { configured } from "./services/ranking";
import { Rank, RankPlaceholder } from "./components/Rank";
import "./styles/rank.css";
import type { MenuState } from "./components/TeamMenu";
import { SiteHeader, type Page } from "./components/SiteHeader";
import { AccountScope, PublishIntent } from "./services/workspace";
import { lazy, useCallback, Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { PokedexControls } from "./components/PokedexControls";
import { PokedexScreen } from "./components/PokedexScreen";
import { TeamPanel } from "./components/TeamPanel";
import { usePokemon } from "./hooks/usePokemon";
import { useTeam } from "./hooks/useTeam";
import type { DexEntry, Pokemon } from "./types";
import { readTeamLink, type SharedTeam } from "./services/teamLink";

const ProfileAccount = lazy(() => import("./components/ProfileAccount"));
const PokemonPickerModal = lazy(() => import("./components/PokemonPickerModal").then(module => ({ default: module.PokemonPickerModal })));
const EmailForm = lazy(() => import("./components/EmailForm"));
const Profile = lazy(() => import("./components/Profile").then(module => ({ default: module.Profile })));

export default function App() {
  const [hash] = useState(() => location.hash);
  const shared = hash.startsWith("#team=");
  const catalog = usePokemon(shared);
  if (!shared) return <Builder />;
  if (!catalog.list) return (
    <main className="landing">
      {catalog.failed ? <><p role="alert">Could not load this shared team.</p>
        <button className="landing-button" onClick={catalog.clearError}>Retry</button></> : <div className="placeholder shared-preview" aria-hidden="true" />}
    </main>
  );
  const initial = readTeamLink(hash, catalog.list);
  return <Builder initial={initial ?? undefined} catalog={catalog.list} invalid={!initial} />;
}

function Builder({ initial, catalog, invalid }: { initial?: SharedTeam; catalog?: DexEntry[]; invalid?: boolean }) {
  const [page, setPage] = useState<Page>(catalog ? "customize" : "rank");
  const home = useRef<HTMLElement>(null);
  const builder = useRef<HTMLElement>(null);
  const profile = page === "profile";
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(!configured);
  const signedIn = !!user && !user.is_anonymous;

  const [menuState, setMenuState] = useState<MenuState>(null);
  const intent = useRef<SharedTeam | null>(null);
  const [incoming, setIncoming] = useState<{ owner: string; team: SharedTeam } | null>(null);
  const [recoveryOwner, setRecoveryOwner] = useState("");
  const onSession = useCallback((next: User | null, reset = false) => {
    if (next && !next.is_anonymous && intent.current) {
      setIncoming({ owner: next.id, team: intent.current });
      intent.current = null;
    }
    if (!next || next.is_anonymous) {
      setIncoming(null);
      setRecoveryOwner("");
    }
    if (reset && next) {
      setRecoveryOwner(next.id);
      setPage("profile");
    }
    setReady(true);
    setUser(next);
  }, []);
  const owner = signedIn ? user.id : "";
  const returningFromProfile = useRef(false);
  function scrollToSection(value: Page, animate = false) {
    const target = value === "customize" ? builder.current : home.current;
    const smooth = animate && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    target?.scrollIntoView?.({ block: "start", behavior: smooth ? "smooth" : "instant" });
  }

  // Wait until the homepage is visible when returning from Profile.
  useLayoutEffect(() => {
    if (profile) {
      returningFromProfile.current = true;
      if (window.scrollY) window.scrollTo(0, 0);
      return;
    }
    const header = document.querySelector<HTMLElement>(".site-header")!;
    function measure() {
      home.current?.style.setProperty("--header-height", header.offsetHeight + "px");
    }
    if (!ready) return;
    measure();
    scrollToSection(page, returningFromProfile.current);
    returningFromProfile.current = false;
    function trackSection() {
      if (!builder.current) return;
      const top = builder.current.getBoundingClientRect().top;
      setPage(top <= header.offsetHeight + window.innerHeight * 0.3 ? "customize" : "rank");
    }
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    observer?.observe(header);
    window.addEventListener("scroll", trackSection, { passive: true });
    return () => {
      observer?.disconnect();
      window.removeEventListener("scroll", trackSection);
    };
  }, [profile, owner, ready]);

  function navigate(value: Page) {
    setMenuState(null);
    if (profile || value === "profile") setPage(value);
    else scrollToSection(value, true);
  }

  return (
    <>
      <SiteHeader page={page} user={user} onNavigate={navigate} onSession={onSession} />
      {!ready ? <main className="landing"><RankPlaceholder /></main> : <AccountScope.Provider value={owner}>
        <PublishIntent.Provider value={intent}>
          <Workspace key={owner} user={user} owner={owner} profile={profile} initial={location.hash.startsWith("#team=") ? initial : undefined}
            catalog={catalog} invalid={invalid} menuState={menuState} setMenuState={setMenuState}
            home={home} builder={builder} navigate={navigate} incoming={incoming?.owner === owner ? incoming.team : null}
            recovery={!!owner && recoveryOwner === owner} finishRecovery={() => setRecoveryOwner("")} />
        </PublishIntent.Provider>
      </AccountScope.Provider>}
    </>
  );
}

function Workspace({ user, owner, profile, initial, catalog, invalid, menuState, setMenuState, home, builder, navigate, incoming, recovery, finishRecovery }: {
  user: User | null; owner: string; profile: boolean; initial?: SharedTeam; catalog?: DexEntry[]; invalid?: boolean;
  menuState: MenuState; setMenuState: (value: MenuState) => void; navigate: (page: Page) => void;
  home: React.RefObject<HTMLElement | null>; builder: React.RefObject<HTMLElement | null>;
  incoming: SharedTeam | null; recovery: boolean; finishRecovery: () => void;
}) {
  const signedIn = !!user && !user.is_anonymous;
  const [activeSlot, setActiveSlot] = useState(0);
  const [pickerOpen, setPickerOpen] = useState(false);
  const lineup = useTeam(initial, owner, incoming);
  const dex = usePokemon(configured || pickerOpen || lineup.teamIds.size > 0, catalog);
  useEffect(() => {
    if (!lineup.shared && location.hash.startsWith("#team=")) history.replaceState(null, "", location.pathname + location.search);
  }, [lineup.shared]);
  useEffect(() => {
    // Pasting a second team link in this tab only changes the URL fragment.
    function openLink(event: HashChangeEvent) {
      if (!location.hash.startsWith("#team=")) return;
      if (lineup.menu.dirty && !window.confirm("Discard unsaved changes to this team?")) {
        history.replaceState(null, "", event.oldURL);
        return;
      }
      lineup.discardDraft();
      location.reload();
    }
    window.addEventListener("hashchange", openLink);
    return () => window.removeEventListener("hashchange", openLink);
  }, [lineup.menu.dirty, lineup.discardDraft]);

  function openPicker(index: number) {
    setActiveSlot(index);
    dex.clearError();
    setPickerOpen(true);
  }

  function pick(pokemon: Pokemon) {
    if (lineup.place(pokemon, activeSlot)) setPickerOpen(false);
  }

  const profilePreview = <div className="placeholder profile-preview" aria-hidden="true"><i /><i /><i /></div>;
  const customize = <button className="landing-button" onClick={() => navigate("customize")}>Build a team</button>;
  const catalogError = <>
    <p role="alert">Could not load teams.</p>
    <button className="landing-button" onClick={dex.clearError}>Retry</button>
  </>;

  return (
    <>
      {profile && <main className="landing">
        {configured && signedIn && <Suspense fallback={profilePreview}>
          <ProfileAccount key={user.id} user={user} recovery={recovery} finishRecovery={finishRecovery} />
        </Suspense>}
        <Suspense fallback={profilePreview}>
          {!configured ? customize :
            !signedIn ? <EmailForm /> :
            dex.failed ? catalogError :
            !dex.list ? profilePreview :
            <Profile key={user.id} catalog={dex.list} customize={() => navigate("customize")} />}
        </Suspense>
      </main>}
      <main className="home" ref={home} hidden={profile}>
        <section className="landing rank" id="rank" aria-label="Rank">
          {!configured ? customize : dex.failed ? catalogError :
            dex.list && user ? <Rank key={user.id} catalog={dex.list} /> : <RankPlaceholder />}
        </section>
        <section className="landing" ref={builder} id="build" aria-labelledby="build-title">
          <div className="build-intro">
            {invalid && !lineup.menu.dirty && !lineup.menu.selectedName && <p role="alert">Invalid team link. Ask for a new link.</p>}
            <h1 id="build-title">{lineup.shared ? initial?.name || "Shared team" : "Build your own team"}</h1>
            {lineup.shared ? <>
              <p>Edit your own copy or start with six empty slots.</p>
              <button className="landing-button" onClick={lineup.menu.newTeam}>Build your own team</button>
            </> : <p>Choose your six. Create your graphic.</p>}
          </div>
          {lineup.cloudFailed && <p role="alert">Could not load cloud saves. <button className="rank-skip" onClick={lineup.refreshCloud}>Retry</button></p>}
          <div className="dex" inert={lineup.saving || lineup.loading}>
            <section className="panel">
              <TeamPanel signedIn={signedIn} onPublished={() => navigate("profile")} team={lineup.team} catalog={dex.list} onMove={lineup.move} menu={lineup.menu}
                locked={lineup.locked}
                scene={lineup.scene} onChangeBackground={lineup.cycleBackground}
                menuState={menuState} setMenuState={setMenuState}
                formation={lineup.formation} onFormation={lineup.selectFormation}
                avatarSize={lineup.avatarSize} trainer={lineup.trainer} onAvatar={lineup.applyAvatar}
                onStart={() => openPicker(0)} />
              {lineup.storageError && <p role="alert">{lineup.storageError}</p>}
            </section>
            <section className="reader">
              <header>
                <div className="lens" aria-hidden="true" />
                <div className="lights" aria-hidden="true"><i /><i /><i /></div>
                <h2>Pokédex</h2>
              </header>
              <div className="reader-body">
                <PokedexScreen team={lineup.team} catalog={dex.list} activeSlot={activeSlot} onSlot={openPicker}
                  locked={lineup.locked} onToggleLock={() => lineup.setLocked(!lineup.locked)} />
                <fieldset disabled={lineup.locked}>
                  <PokedexControls
                    activeSlot={activeSlot}
                    occupied={!!lineup.team[activeSlot]}
                    onSlot={setActiveSlot}
                    onChoose={() => openPicker(activeSlot)}
                    onRemove={() => lineup.place(null, activeSlot)}
                  />
                </fieldset>
              </div>
            </section>
          </div>
        </section>
        {pickerOpen && <Suspense fallback={<p role="status">Opening picker…</p>}>
          <PokemonPickerModal
            list={dex.list}
            failed={dex.failed}
            onRetry={dex.clearError}
            blockedIds={lineup.teamIds}
            onClose={() => setPickerOpen(false)}
            onPick={pick}
          />
        </Suspense>}
      </main>
    </>
  );
}
