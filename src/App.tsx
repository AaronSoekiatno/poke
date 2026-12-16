import { useState } from "react";
import { PokedexControls } from "./components/PokedexControls";
import { PokedexScreen } from "./components/PokedexScreen";
import { PokemonPickerModal } from "./components/PokemonPickerModal";
import { SavedTeams } from "./components/SavedTeams";
import { TeamPanel } from "./components/TeamPanel";
import { usePokemon } from "./hooks/usePokemon";
import { useTeam } from "./hooks/useTeam";
import type { Pokemon } from "./types";

export default function App() {
  const [activeSlot, setActiveSlot] = useState(0);
  const [pickerOpen, setPickerOpen] = useState(false);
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
    <main className="dex">
      <section className="panel">
        <TeamPanel team={lineup.team} catalog={dex.list} onMove={lineup.move} />
        <SavedTeams
          savedTeams={lineup.savedTeams}
          selectedName={lineup.selectedName}
          storageError={lineup.storageError}
          onSave={lineup.saveTeam}
          onLoad={lineup.loadTeam}
          onDelete={lineup.deleteTeam}
        />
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
  );
}
