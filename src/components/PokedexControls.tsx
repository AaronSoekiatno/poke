const directions = [
  { step: -10, label: "Back 10", icon: "▲" },
  { step: -1, label: "Previous Pokémon", icon: "◀" },
  { step: 1, label: "Next Pokémon", icon: "▶" },
  { step: 10, label: "Forward 10", icon: "▼" },
];

interface ControlsProps {
  browsing: boolean;
  onTeam: boolean;
  full: boolean;
  onStep: (step: number) => void;
  onAdd: () => void;
  onBrowse: () => void;
}

export function PokedexControls({ browsing, onTeam, full, onStep, onAdd, onBrowse }: ControlsProps) {
  return (
    <div className="controls">
      <div className="dpad">
        {directions.map(({ step, label, icon }) => (
          <button key={step} disabled={browsing} aria-label={label} onClick={() => onStep(step)}>
            {icon}
          </button>
        ))}
      </div>
      <div className="actions">
        <button className="add" disabled={onTeam || full || browsing} onClick={onAdd}>
          {onTeam ? "Already on team" : full ? "Team full" : "+ Add to team"}
        </button>
        <button className="browse" disabled={browsing} onClick={onBrowse}>Browse Pokémon</button>
      </div>
    </div>
  );
}
