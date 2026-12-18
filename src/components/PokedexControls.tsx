import { playHandheld } from "../services/handheldAudio";

interface ControlsProps {
  activeSlot: number;
  occupied: boolean;
  onSlot: (index: number) => void;
  onChoose: () => void;
  onRemove: () => void;
}

export function PokedexControls({ activeSlot, occupied, onSlot, onChoose, onRemove }: ControlsProps) {
  const column = activeSlot % 3;
  const directions = [
    { step: -3, label: "Slot above", icon: "▲", disabled: activeSlot < 3 },
    { step: -1, label: "Previous slot", icon: "◀", disabled: column === 0 },
    { step: 1, label: "Next slot", icon: "▶", disabled: column === 2 },
    { step: 3, label: "Slot below", icon: "▼", disabled: activeSlot >= 3 },
  ];

  return (
    <div className="controls">
      <div className="dpad">
        {directions.map(({ step, label, icon, disabled }) => (
          <button key={step} aria-label={label} disabled={disabled} onClick={() => {
            playHandheld("arrow");
            onSlot(activeSlot + step);
          }}>
            {icon}
          </button>
        ))}
      </div>
      <div className="actions">
        <button className="add" onClick={onChoose}>
          {occupied ? "Replace" : "+ Add Pokémon"}
        </button>
        <button disabled={!occupied} onClick={onRemove}>Remove</button>
      </div>
    </div>
  );
}
