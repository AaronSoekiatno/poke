import type { MenuState } from "./components/TeamMenu";
import { SiteHeader } from "./components/SiteHeader";
import { useState } from "react";
import { PokedexControls } from "./components/PokedexControls";
import { PokedexScreen } from "./components/PokedexScreen";
import { PokemonPickerModal } from "./components/PokemonPickerModal";
import { TeamPanel } from "./components/TeamPanel";
import { usePokemon } from "./hooks/usePokemon";
import { useTeam } from "./hooks/useTeam";
import type { Pokemon } from "./types";

export default function App() {
  const [activeSlot, setActiveSlot] = useState(0);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [menuState, setMenuState] = useState<MenuState>(null);
  const lineup = useTeam();
  const dex = usePokemon(pickerOpen || lineup.teamIds.size > 0);

  function openPicker(index: number) {
    setActiveSlot(index);
    dex.clearError();
    setPickerOpen(true);
  }

  function pick(pokemon: Pokemon) {
    if (lineup.place(pokemon, activeSlot)) setPickerOpen(false);
  }

  return (
    <>
      <SiteHeader onTeams={() => setMenuState("open")} editing={menuState === "save" || menuState === "rename"} />
      <main className="landing">
        <section id="build" aria-labelledby="build-title">
          <div className="build-intro">
            <h1 id="build-title">Build your dream team</h1>
            <p>Choose your six. Create your portrait.</p>
          </div>
          <div className="dex">
            <section className="panel">
              <TeamPanel team={lineup.team} catalog={dex.list} onMove={lineup.move} menu={lineup.menu}
                menuState={menuState} setMenuState={setMenuState}
                formation={lineup.formation} onFormation={lineup.selectFormation}
                avatarSize={lineup.avatarSize} onResize={lineup.resizeAvatar}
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
