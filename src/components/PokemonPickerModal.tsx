import { useEffect, useRef, useState } from "react";
import type { DexEntry } from "../types";
import { regions } from "../services/pokemon";
import { FilterDropdown } from "./FilterDropdown";
import { PokemonChoices } from "./PokemonChoices";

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
        <div role="alert">Could not load Pokémon. <button onClick={onRetry}>Retry</button></div>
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
          <PokemonChoices key={JSON.stringify([search, type, generation])}
            matches={matches} blockedIds={blockedIds} onPick={onPick} />
        </>
      ) : <div aria-hidden="true" className="placeholder picker-preview">
        {Array.from({ length: 12 }, (_, index) => <i key={index} />)}
      </div>}
      <button onClick={onClose}>Close</button>
    </dialog>
  );
}
