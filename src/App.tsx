import type { User } from "@supabase/supabase-js";
import { configured } from "./services/ranking";
import { Rank, RankPlaceholder } from "./components/Rank";
import "./styles/rank.css";
import type { MenuState } from "./components/TeamMenu";
import { SiteHeader, type Page } from "./components/SiteHeader";
import { AccountScope, PendingTeam, type ProfileIntent, type TeamIntent } from "./services/workspace";
import { lazy, useCallback, Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { PokedexControls } from "./components/PokedexControls";
import { PokedexScreen } from "./components/PokedexScreen";
import { TeamPanel } from "./components/TeamPanel";
import { usePokemon } from "./hooks/usePokemon";
import { useTeam } from "./hooks/useTeam";
import type { Pokemon } from "./types";
import { PublishedPortrait } from "./components/PublishedPortrait";
import { readTeamLink } from "./services/teamLink";

const ProfileAccount = lazy(() => import("./components/ProfileAccount"));
const PokemonPickerModal = lazy(() => import("./components/PokemonPickerModal").then(module => ({ default: module.PokemonPickerModal })));
const EmailForm = lazy(() => import("./components/EmailForm"));
const Profile = lazy(() => import("./components/Profile").then(module => ({ default: module.Profile })));

export default function App() {
  const [hash, setHash] = useState(() => location.hash);
  useEffect(() => {
    const update = () => setHash(location.hash);
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  const shared = hash.startsWith("#team=");
  const catalog = usePokemon(shared);
  if (!shared) return <Builder />;
  if (!catalog.list) return (
    <main className="landing">
      {catalog.failed ? <><p role="alert">Could not load this shared team.</p>
        <button className="landing-button" onClick={catalog.clearError}>Retry</button></> : <div className="placeholder shared-preview" aria-hidden="true" />}
    </main>
  );
  // Legacy links display a snapshot without passing it to the editor.
  const entry = readTeamLink(hash, catalog.list);
  return (
    <main className="landing shared-view">
      <div className="build-intro">
        <h1>{entry ? entry.name || "Shared team" : "Invalid team link"}</h1>
        <a className="landing-button" href={import.meta.env.BASE_URL}>Build your own team</a>
      </div>
      {entry && <div className="rank-card"><PublishedPortrait entry={entry} catalog={catalog.list} /></div>}
    </main>
  );
}

function Builder() {
  const [page, setPage] = useState<Page>("rank");
  const home = useRef<HTMLElement>(null);
  const builder = useRef<HTMLElement>(null);
  const profile = page === "profile";
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(!configured);
  const signedIn = !!user && !user.is_anonymous;

  const [menuState, setMenuState] = useState<MenuState>(null);
  const intent = useRef<TeamIntent | null>(null);
  const [profileAction, setProfileAction] = useState<ProfileIntent["action"]>();
  const [incoming, setIncoming] = useState<{ owner: string; intent: TeamIntent } | null>(null);
  const [recoveryOwner, setRecoveryOwner] = useState("");
  const onSession = useCallback((next: User | null, reset = false) => {
    if (next && !next.is_anonymous && intent.current) {
      setIncoming({ owner: next.id, intent: intent.current });
      setPage("customize");
      setMenuState(intent.current.action === "save" ? "save" : null);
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

  function navigate(value: Page, request?: ProfileIntent) {
    setMenuState(null);
    if (profile || value === "profile") {
      // Leaving sign-in cancels the pending save or share without discarding the draft.
      intent.current = request ?? null;
      setProfileAction(request?.action);
      setPage(value);
    } else scrollToSection(value, true);
  }

  return (
    <>
      <SiteHeader recovery={!!owner && recoveryOwner === owner} finishRecovery={() => setRecoveryOwner("")}
        page={page} user={user} onNavigate={navigate} onSession={onSession} />
      {!ready ? <main className="landing"><RankPlaceholder /></main> : <AccountScope.Provider value={owner}>
        <PendingTeam.Provider value={intent}>
          <Workspace key={owner} user={user} owner={owner} page={page} profileAction={profileAction}
            menuState={menuState} setMenuState={setMenuState}
            home={home} builder={builder} navigate={navigate} incoming={incoming?.owner === owner ? incoming.intent : null} />
        </PendingTeam.Provider>
      </AccountScope.Provider>}
    </>
  );
}

function Workspace({ user, owner, page, profileAction, menuState, setMenuState, home, builder, navigate, incoming }: {
  user: User | null; owner: string; page: Page;
  profileAction?: ProfileIntent["action"];
  menuState: MenuState; setMenuState: (value: MenuState) => void; navigate: (page: Page, request?: ProfileIntent) => void;
  home: React.RefObject<HTMLElement | null>; builder: React.RefObject<HTMLElement | null>;
  incoming: TeamIntent | null;
}) {
  const profile = page === "profile";
  const signedIn = !!user && !user.is_anonymous;
  const [activeSlot, setActiveSlot] = useState(0);
  const [pickerOpen, setPickerOpen] = useState(false);
  const lineup = useTeam(owner, incoming?.snapshot);
  const dex = usePokemon(configured || pickerOpen || lineup.teamIds.size > 0);

  function continueFromGoal() {
    navigate("customize");
    document.getElementById("build-title")?.focus({ preventScroll: true });
  }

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
          <ProfileAccount key={user.id} user={user} />
        </Suspense>}
        <Suspense fallback={profilePreview}>
          {!configured ? customize :
            !signedIn ? <EmailForm action={profileAction} /> :
            dex.failed ? catalogError :
            !dex.list ? profilePreview :
            <Profile key={user.id} catalog={dex.list} customize={() => navigate("customize")} />}
        </Suspense>
      </main>}
      <main className="home" ref={home} hidden={profile}>
        <section className="landing rank" id="rank" aria-label="Rank">
          {!configured ? customize : dex.failed ? catalogError :
            dex.list && user ? <Rank key={user.id} catalog={dex.list} onBuild={page === "rank" ? continueFromGoal : undefined} /> : <RankPlaceholder />}
        </section>
        <section className="landing" ref={builder} id="build" aria-labelledby="build-title">
          <div className="build-intro">
            <h1 id="build-title" tabIndex={-1}>Build your own team</h1>
            <p>Choose your six. Create your graphic.</p>
          </div>
          {lineup.cloudFailed && <p role="alert">Could not load cloud saves. <button className="rank-skip" onClick={lineup.refreshCloud}>Retry</button></p>}
          <div className="dex" inert={lineup.saving || lineup.loading}>
            <section className="panel">
              <TeamPanel signedIn={signedIn} onPublished={() => navigate("profile")} team={lineup.team} catalog={dex.list} onMove={lineup.move} menu={lineup.menu}
                onSignIn={request => navigate("profile", request)}
                locked={lineup.locked} resume={incoming?.snapshot.team === lineup.team ? incoming.action : undefined}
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
