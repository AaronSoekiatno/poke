import { useState } from "react";
import { PokedexControls } from "./components/PokedexControls";
import { PokedexScreen } from "./components/PokedexScreen";
import { PokemonPickerModal } from "./components/PokemonPickerModal";
import { SavedTeams } from "./components/SavedTeams";
import { TeamPanel } from "./components/TeamPanel";
import { usePokemon } from "./hooks/usePokemon";
import { useTeam } from "./hooks/useTeam";
import type { Pokemon } from "./types";

type PickerTarget = "browse" | number;

export default function App() {
  const [picker, setPicker] = useState<PickerTarget | null>(null);
  const dex = usePokemon(picker !== null);
  const lineup = useTeam();

  function openPicker(target: PickerTarget) {
    dex.clearError();
    setPicker(target);
  }

  function pick(pokemon: Pokemon) {
    if (typeof picker === "number" && !lineup.place(pokemon, picker)) return;
    dex.select(pokemon);
    setPicker(null);
  }

  function load(name: string) {
    const first = lineup.loadTeam(name);
    if (first) dex.select(first);
  }

  return (
    <main className="dex">
      <section className="reader">
        <header>
          <div className="lens" aria-hidden="true" />
          <div className="lights" aria-hidden="true"><i /><i /><i /></div>
          <h1>Pokédex</h1>
        </header>
        <div className="reader-body">
          <PokedexScreen current={dex.current} types={dex.types} />
          <PokedexControls
            browsing={dex.browsing}
            onTeam={lineup.teamIds.has(dex.current.id)}
            full={lineup.emptySlot < 0}
            onStep={dex.browse}
            onAdd={() => lineup.place(dex.current, lineup.emptySlot)}
            onBrowse={() => openPicker("browse")}
          />
          {dex.failed && picker === null && <p role="alert">Couldn’t load Pokémon. Try the controls again.</p>}
        </div>
      </section>
      <div className="hinge" aria-hidden="true"><i /><i /></div>
      <section className="panel">
        <TeamPanel team={lineup.team} browsing={dex.browsing} onSlot={openPicker} />
        <SavedTeams
          savedTeams={lineup.savedTeams}
          selectedName={lineup.selectedName}
          storageError={lineup.storageError}
          onSave={lineup.saveTeam}
          onLoad={load}
          onDelete={lineup.deleteTeam}
        />
      </section>
      {picker !== null && (
        <PokemonPickerModal
          list={dex.list}
          failed={dex.failed}
          onRetry={dex.clearError}
          blockedIds={picker === "browse" ? undefined : lineup.teamIds}
          onClose={() => {
            dex.clearError();
            setPicker(null);
          }}
          onPick={pick}
        />
      )}
    </main>
  );
}
