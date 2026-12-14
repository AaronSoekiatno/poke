import { useEffect, useRef, useState } from "react";
import type { DexEntry } from "../types";
import { regions } from "../services/pokemon";
import { FilterDropdown } from "./FilterDropdown";
import { TypeBadges } from "./TypeBadges";

interface PickerProps {
  list: DexEntry[] | null;
  failed: boolean;
  blockedIds?: ReadonlySet<number>;
  onRetry: () => void;
  onClose: () => void;
  onPick: (pokemon: DexEntry) => void;
}

export function PokemonPickerModal({ list, failed, blockedIds, onRetry, onClose, onPick }: PickerProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [type, setType] = useState("");
  const [generation, setGeneration] = useState("");

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  const search = query.trim().toLowerCase().replace(/-/g, " ");
  const types = Array.from(new Set(list?.flatMap(p => p.types))).sort();
  const matches = list?.filter(p =>
    (!type || p.types.includes(type)) &&
    (!generation || p.generation === Number(generation)) &&
    (p.name.toLowerCase().includes(search) || p.id === Number(search.replace(/^#/, "")))
  ) ?? [];
  return (
    <dialog ref={dialog} className="modal" aria-labelledby="picker-title"
      onCancel={event => { event.preventDefault(); onClose(); }}>
      <h2 id="picker-title">Pick a Pokémon</h2>
      {failed ? (
        <div role="alert">
          Couldn’t load Pokémon. <button onClick={onRetry}>Retry</button>
        </div>
      ) : list ? (
        <>
          <div className="filters">
            <input type="search" placeholder="Search Pokémon" aria-label="Search Pokémon"
              value={query} onChange={event => setQuery(event.target.value)} />
            <FilterDropdown label="Type" value={type} onChange={setType} options={[
              { value: "", label: "All types" },
              ...types.map(t => ({ value: t, label: t[0].toUpperCase() + t.slice(1) }))
            ]} />
            <FilterDropdown label="Generation" value={generation} onChange={setGeneration} options={[
              { value: "", label: "All generations" },
              ...regions.map((region, i) => ({ value: String(i + 1), label: `${region} (Gen ${i + 1})` }))
            ]} />
          </div>
          <div className="pokemon-choices" key={JSON.stringify([search, type, generation])}>
            {!matches.length && <p role="status">No Pokémon match these filters.</p>}
            {matches.map(pokemon => (
              <button key={pokemon.id} disabled={blockedIds?.has(pokemon.id)}
                aria-label={[pokemon.name, ...pokemon.types].join(" ")}
                title={blockedIds?.has(pokemon.id) ? "Already on team" : undefined}
                onClick={() => onPick(pokemon)}>
                <img loading="lazy" src={pokemon.imageUrl} alt="" width="60" height="60" />
                <span>{pokemon.name}</span>
                <TypeBadges types={pokemon.types} />
              </button>
            ))}
          </div>
        </>
      ) : <p role="status">Loading...</p>}
      <button onClick={onClose}>Close</button>
    </dialog>
  );
}
