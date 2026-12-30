import type { DexEntry, Team } from "../types";
import { TypeBadges } from "./TypeBadges";

interface ScreenProps {
  locked: boolean;
  onToggleLock: () => void;
  team: Team;
  catalog: DexEntry[] | null;
  activeSlot: number;
  onSlot: (index: number) => void;
}

export function PokedexScreen({ locked, onToggleLock, team, catalog, activeSlot, onSlot }: ScreenProps) {
  return (
    <div className="bezel">
      <div className="display">
        <div className="readout">
          <span aria-live="polite">Slot 0{activeSlot + 1} · {team[activeSlot]?.name ?? "Empty"}</span>
          {team.some(Boolean) && <button type="button" className="portrait-lock" data-locked={locked}
            onClick={onToggleLock} aria-label={locked ? "Unlock team" : "Lock team"}
            title={locked ? "Unlock team" : "Lock team"}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <rect x="4" y="10" width="16" height="11" rx="3" />
              <path d={locked ? "M7 10V7a5 5 0 0 1 10 0v3" : "M7 10V7a5 5 0 0 1 10 0"} />
              <path d="M12 15v2" />
            </svg>
          </button>}
          <i className="signal" />
        </div>
        <div className="team-grid" role="group" aria-label="Team slots">
          {team.map((pokemon, index) => {
            const types = pokemon && catalog?.find(entry => entry.id === pokemon.id)?.types;
            return (
              <button disabled={locked} key={index} aria-current={index === activeSlot}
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
