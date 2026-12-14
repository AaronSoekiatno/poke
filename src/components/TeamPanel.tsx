import type { Team } from "../types";

interface TeamPanelProps {
  team: Team;
  browsing: boolean;
  onSlot: (index: number) => void;
}

export function TeamPanel({ team, browsing, onSlot }: TeamPanelProps) {
  return (
    <div className="roster">
      <h2><i className="ball" />My favorite lineup <span>{team.filter(Boolean).length} / 6</span></h2>
      <div className="slots">
        {team.map((pokemon, idx) => (
          <button key={idx} className="slot" disabled={browsing}
            aria-label={`Slot ${idx + 1}, ${pokemon?.name ?? "empty"}`}
            onClick={() => onSlot(idx)}>
            <small>0{idx + 1}</small>
            {pokemon ? <><img src={pokemon.imageUrl} alt="" /><span>{pokemon.name}</span></> : <b>+</b>}
          </button>
        ))}
      </div>
    </div>
  );
}
