import { names, shuffle, smart, type Formation } from "../services/formations";

interface Props {
  disabled: boolean;
  formation: Formation | null;
  onSelect: (next: Formation) => void;
}

export function FormationCarousel({ formation, onSelect, disabled }: Props) {
  const current = formation ? names.indexOf(formation.name) : -1;
  function select(index: number) {
    onSelect({ name: names[(index + names.length) % names.length], variant: 0 });
  }

  return (
    <fieldset className="formations" disabled={disabled} aria-label="Team formations">
      <button type="button" aria-label="Previous formation" onClick={() => select(current < 0 ? -1 : current - 1)}>‹</button>
      <div className="formation-display">
        <span aria-live="polite" aria-atomic="true">{formation?.name ?? "Custom"}</span>
        <div className="formation-dots">
          {names.map((name, i) => (
            <button key={name} type="button" aria-label={name + " formation"} title={name}
              aria-pressed={i === current} onClick={() => select(i)} />
          ))}
        </div>
      </div>
      <button type="button" aria-label="Next formation" onClick={() => select(current + 1)}>›</button>
      <button type="button" className="shuffle" aria-label="Shuffle formation"
        title={formation ? "Shuffle formation" : "Shuffle using Smart"} onClick={() => onSelect(shuffle(formation ?? smart))}>
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
          stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2q2 0 4-3m6-7q1-2 3-2h3m-3-3 3 3-3 3"/>
        </svg>
      </button>
    </fieldset>
  );
}
