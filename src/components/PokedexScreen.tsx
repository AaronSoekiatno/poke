import type { DexEntry, Team } from "../types";
import { TypeBadges } from "./TypeBadges";

interface ScreenProps {
  team: Team;
  catalog: DexEntry[] | null;
  activeSlot: number;
  onSlot: (index: number) => void;
}

export function PokedexScreen({ team, catalog, activeSlot, onSlot }: ScreenProps) {
  return (
    <div className="bezel">
      <div className="display">
        <div className="readout">
          <span aria-live="polite">Slot 0{activeSlot + 1} · {team[activeSlot]?.name ?? "Empty"}</span>
          <i className="signal" />
        </div>
        <div className="team-grid" role="group" aria-label="Team slots">
          {team.map((pokemon, index) => {
            const types = pokemon && catalog?.find(entry => entry.id === pokemon.id)?.types;
            return (
              <button key={index} aria-current={index === activeSlot}
                aria-label={`Slot ${index + 1}, ${pokemon?.name ?? "empty"}`}
                aria-description={types?.join(", ")}
                onClick={() => onSlot(index)}>
                {pokemon ? <img src={pokemon.imageUrl} alt="" /> : <b>+</b>}
                <span className="slot-name">{pokemon?.name ?? `Slot 0${index + 1}`}</span>
                {types && <TypeBadges types={types} />}
              </button>
            );
          })}
        </div>
      </div>
      <div className="bezel-bottom"><i /><div className="speaker" /></div>
    </div>
  );
}
