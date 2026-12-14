import type { Pokemon } from "../types";
import { TypeBadges } from "./TypeBadges";

export function PokedexScreen({ current, types }: { current: Pokemon; types: string[] }) {
  return (
    <div className="bezel">
      <div className="display" aria-live="polite">
        <div className="readout"><span>No. {String(current.id).padStart(3, "0")}</span><i className="signal" /></div>
        <img src={current.imageUrl} alt={current.name} />
        <strong>{current.name}</strong>
        <TypeBadges types={types} />
      </div>
      <div className="bezel-bottom"><i /><div className="speaker" /></div>
    </div>
  );
}
