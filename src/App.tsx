import type { User } from "@supabase/supabase-js";
import { Profile } from "./components/Profile";
import { configured } from "./services/ranking";
import { Rank } from "./components/Rank";
import "./styles/rank.css";
import type { MenuState } from "./components/TeamMenu";
import { SiteHeader, type Page } from "./components/SiteHeader";
import { useEffect, useState } from "react";
import { PokedexControls } from "./components/PokedexControls";
import { PokedexScreen } from "./components/PokedexScreen";
import { PokemonPickerModal } from "./components/PokemonPickerModal";
import { TeamPanel } from "./components/TeamPanel";
import { usePokemon } from "./hooks/usePokemon";
import { useTeam } from "./hooks/useTeam";
import type { DexEntry, Pokemon } from "./types";
import { readTeamLink, type SharedTeam } from "./services/teamLink";

export default function App() {
  const [hash] = useState(() => location.hash);
  const shared = hash.startsWith("#team=");
  const catalog = usePokemon(shared);
  if (!shared) return <Builder />;
  if (!catalog.list) return (
    <main className="landing">
      {catalog.failed ? <><p role="alert">Couldn’t load this team.</p>
        <button className="landing-button" onClick={catalog.clearError}>Retry</button></>
        : <p role="status">Loading shared team…</p>}
    </main>
  );
  const initial = readTeamLink(hash, catalog.list);
  return <Builder initial={initial ?? undefined} catalog={catalog.list} invalid={!initial} />;
}

function Builder({ initial, catalog, invalid }: { initial?: SharedTeam; catalog?: DexEntry[]; invalid?: boolean }) {
  const [visitedRank, setVisitedRank] = useState(false);
  const [page, setPage] = useState<Page>("customize");
  const [user, setUser] = useState<User | null>(null);
  const signedIn = !!user && !user.is_anonymous;
  const [activeSlot, setActiveSlot] = useState(0);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [menuState, setMenuState] = useState<MenuState>(null);
  const lineup = useTeam(initial);
  const dex = usePokemon(page !== "customize" || pickerOpen || lineup.teamIds.size > 0, catalog);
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
      location.reload();
    }
    window.addEventListener("hashchange", openLink);
    return () => window.removeEventListener("hashchange", openLink);
  }, [lineup.menu.dirty]);

  function openPicker(index: number) {
    setActiveSlot(index);
    dex.clearError();
    setPickerOpen(true);
  }

  function pick(pokemon: Pokemon) {
    if (lineup.place(pokemon, activeSlot)) setPickerOpen(false);
  }

  function navigate(value: Page) {
    if (value === "rank") setVisitedRank(true);
    setPage(value);
    setMenuState(null);
    if (window.scrollY) window.scrollTo(0, 0);
  }

  return (
    <>
      <SiteHeader page={page} dirty={lineup.menu.dirty} onNavigate={navigate} onSession={setUser} />
      {page !== "customize" && !dex.list && <main className="landing">
        {dex.failed ?
          <div role="alert">Couldn’t load teams. <button className="landing-button" onClick={dex.clearError}>Retry</button></div> :
          <p role="status">Loading teams...</p>}
      </main>}
      {dex.list && visitedRank && <main className="landing rank" hidden={page !== "rank"}>
        {!configured ? <p role="status">Ranking is currently unavailable.</p> :
          user ? <Rank key={user.id} catalog={dex.list} /> : <p>Waiting for a voting session...</p>}
      </main>}
      {dex.list && page === "profile" && <main className="landing">
        {signedIn && user ? <Profile key={user.id} catalog={dex.list} customize={() => navigate("customize")}
          name={typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : "Trainer profile"} /> :
          <div className="build-intro"><h1>Trainer profile</h1>
            <p>{configured ? "Sign in with Google to see your published teams and rankings." :
              "Profiles are currently unavailable."}</p></div>}
      </main>}
      <main className="landing" hidden={page !== "customize"}>
        <section id="build" aria-labelledby="build-title">
          <div className="build-intro">
            {invalid && <p role="alert">This team link is invalid. You can still build your own team.</p>}
            <h1 id="build-title">{lineup.shared ? initial?.name || "Shared team" : "Build your dream team"}</h1>
            {lineup.shared ? <>
              <p>Edit your own copy or start with six empty slots.</p>
              <button className="landing-button" onClick={lineup.menu.newTeam}>Build your own team</button>
            </> : <p>Choose your six. Create your graphic.</p>}
          </div>
          <div className="dex">
            <section className="panel">
              <TeamPanel signedIn={signedIn} onPublished={() => navigate("profile")} team={lineup.team} catalog={dex.list} onMove={lineup.move} menu={lineup.menu}
                initialScene={initial?.scene} initialShadows={initial?.shadows}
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
                <PokedexScreen team={lineup.team} catalog={dex.list} activeSlot={activeSlot} onSlot={openPicker} />
                <PokedexControls
                  activeSlot={activeSlot}
                  occupied={!!lineup.team[activeSlot]}
                  onSlot={setActiveSlot}
                  onChoose={() => openPicker(activeSlot)}
                  onRemove={() => lineup.place(null, activeSlot)}
                />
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
