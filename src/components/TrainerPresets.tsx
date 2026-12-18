import { useRef, useState, type FormEvent } from "react";
import { isTrainer, type Trainer } from "../services/trainer";
import { TrainerSprite } from "./TrainerSprite";

interface Preset {
  name: string;
  trainer: Trainer;
  size: number;
}

interface Props {
  trainer?: Trainer;
  size: number;
  onSelect: (preset?: Preset) => void;
  onCustomize: () => void;
}

const storageKey = "trainerPresets";

function loadPresets(): Preset[] {
  const raw = localStorage.getItem(storageKey);
  if (!raw) return [];
  const items = JSON.parse(raw);
  if (!Array.isArray(items)) throw new Error("Invalid preset list");
  return items.filter(item => item && typeof item.name === "string" && item.name.trim() &&
    isTrainer(item.trainer) && Number.isInteger(item.size) && item.size >= 50 && item.size <= 100);
}

function initialPresets() {
  try {
    return loadPresets();
  } catch {
    return null;
  }
}

export function TrainerPresets({ trainer, size, onSelect, onCustomize }: Props) {
  const grid = useRef<HTMLDivElement>(null);
  const [presets, setPresets] = useState(initialPresets);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const selected = trainer && presets?.find(preset => preset.size === size &&
    (Object.keys(trainer) as (keyof Trainer)[]).every(key => preset.trainer[key] === trainer[key]));

  function update(change: (current: Preset[]) => Preset[] | undefined, success: string) {
    setMessage("");
    setError("");
    try {
      const next = change(loadPresets());
      if (!next) return;
      localStorage.setItem(storageKey, JSON.stringify(next));
      setPresets(next);
      setMessage(success);
      setName("");
    } catch {
      setError("Couldn’t update presets. Check your browser storage.");
    }
  }

  function save(event: FormEvent) {
    event.preventDefault();
    if (!trainer) return;
    const label = name.trim();
    update(current => {
      if (!label) {
        setError("Enter a preset name.");
        return;
      }
      if (label.toLowerCase() === "shadow" || current.some(item => item.name.toLowerCase() === label.toLowerCase())) {
        setError("Choose a different preset name.");
        return;
      }
      return [{ name: label, size, trainer }, ...current];
    }, "Preset saved in this browser.");
    if (grid.current) grid.current.scrollTop = 0;
  }

  function select(preset?: Preset) {
    setError("");
    setMessage("");
    setName("");
    onSelect(preset);
  }

  return <>
    <div className="preset-list" ref={grid} role="group" aria-label="Trainer presets">
      <div className="preset-card">
        <button className="preset-choice" aria-label="Shadow" aria-pressed={!trainer} onClick={() => select()}>
          <TrainerSprite />
          <span>Shadow</span>
        </button>
      </div>
      {presets?.map(preset => (
        <div className="preset-card" key={preset.name}>
          <button className="preset-choice" aria-label={preset.name} aria-pressed={selected === preset}
            title={`${preset.name} · ${preset.trainer.hairstyle} · ${preset.trainer.shirt} · ${preset.size}%`}
            onClick={() => select(preset)}>
            <TrainerSprite trainer={preset.trainer} />
            <span>{preset.name}</span>
          </button>
          <button className="delete-preset" aria-label={`Delete preset ${preset.name}`} title="Delete preset" onClick={() => {
            if (window.confirm(`Delete the preset “${preset.name}”?`)) {
              update(current => current.filter(item => item.name !== preset.name), "Preset deleted.");
            }
          }}>
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none"
              stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7" />
            </svg>
          </button>
        </div>
      ))}
    </div>
    <div className="preset-actions">{trainer ? (
      <form className="preset-form" onSubmit={save}>
        <label htmlFor="preset-name">Save current trainer</label>
        <input id="preset-name" placeholder="Preset name" maxLength={32} value={name} onChange={event => {
          setName(event.target.value);
          setError("");
          setMessage("");
        }} />
        <button className="landing-button" type="submit">Save</button>
      </form>
    ) : <button className="design-trainer" onClick={onCustomize}>Design a trainer</button>}</div>
    {error || !presets
      ? <p role="alert" className="preset-note">{error || "Couldn’t load saved presets."}</p>
      : <p role="status" className="preset-note">{message || "Use saved presets across teams in this browser."}</p>}
  </>;
}
