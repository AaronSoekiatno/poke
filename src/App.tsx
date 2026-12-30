import type { User } from "@supabase/supabase-js";
import { configured } from "./services/ranking";
import { Rank, RankPlaceholder } from "./components/Rank";
import "./styles/rank.css";
import type { MenuState } from "./components/TeamMenu";
import { SiteHeader, type Page } from "./components/SiteHeader";
import { ProfileAccount } from "./components/Account";
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { PokedexControls } from "./components/PokedexControls";
import { PokedexScreen } from "./components/PokedexScreen";
import { PokemonPickerModal } from "./components/PokemonPickerModal";
import { TeamPanel } from "./components/TeamPanel";
import { usePokemon } from "./hooks/usePokemon";
import { useTeam } from "./hooks/useTeam";
import type { DexEntry, Pokemon } from "./types";
import { readTeamLink, type SharedTeam } from "./services/teamLink";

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
  const signedIn = !!user && !user.is_anonymous;

  const [activeSlot, setActiveSlot] = useState(0);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [menuState, setMenuState] = useState<MenuState>(null);
  const lineup = useTeam(initial);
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
  }, [profile]);

  function navigate(value: Page) {
    setMenuState(null);
    if (profile || value === "profile") setPage(value);
    else scrollToSection(value, true);
  }

  const profilePreview = <div className="placeholder profile-preview" aria-hidden="true"><i /><i /><i /></div>;
  const customize = <button className="landing-button" onClick={() => navigate("customize")}>Build a team</button>;
  const catalogError = <>
    <p role="alert">Could not load teams.</p>
    <button className="landing-button" onClick={dex.clearError}>Retry</button>
  </>;

  return (
    <>
      <SiteHeader page={page} user={user} onNavigate={navigate} onSession={setUser} />
      {profile && <main className="landing">
        {configured && signedIn && <ProfileAccount key={user.id} user={user} />}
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
          <div className="dex" inert={lineup.saving}>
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
        {pickerOpen && (
          <PokemonPickerModal
            list={dex.list}
            failed={dex.failed}
            onRetry={dex.clearError}
            blockedIds={lineup.teamIds}
            onClose={() => setPickerOpen(false)}
            onPick={pick}
          />
        )}
      </main>
    </>
  );
}
