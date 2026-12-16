import { useLayoutEffect, useRef, useState } from "react";
import type { DexEntry } from "../types";
import { TypeBadges } from "./TypeBadges";

const gap = 9;
const minWidth = 106;
const rowHeight = 132 + gap;
const overscan = 1;

// Each sheet contains 5 × 5 high-density thumbnails in national number order.
function thumbnail(id: number) {
  const index = id - 1;
  const sheet = Math.floor(index / 25);
  const column = index % 5;
  const row = Math.floor(index / 5) % 5;
  return {
    backgroundImage: `url("${import.meta.env.BASE_URL}thumbnails/v1/${sheet}.webp")`,
    backgroundPosition: `${column * 25}% ${row * 25}%`,
  };
}

interface ChoicesProps {
  matches: DexEntry[];
  blockedIds?: ReadonlySet<number>;
  onPick: (pokemon: DexEntry) => void;
}

export function PokemonChoices({ matches, blockedIds, onPick }: ChoicesProps) {
  const viewport = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ columns: 2, height: 224 });
  const [scrollTop, setScrollTop] = useState(0);

  useLayoutEffect(() => {
    const element = viewport.current!;
    function measure() {
      if (!element.clientWidth) return;
      const columns = Math.max(1, Math.floor((element.clientWidth + gap) / (minWidth + gap)));
      setSize({ columns, height: element.clientHeight });
      setScrollTop(element.scrollTop);
    }
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const { columns, height } = size;
  const previousColumns = useRef(columns);
  useLayoutEffect(() => {
    if (previousColumns.current === columns) return;
    // Keep the first visible Pokémon on screen when the grid reflows.
    const element = viewport.current!;
    const anchor = Math.floor(scrollTop / rowHeight) * previousColumns.current;
    previousColumns.current = columns;
    element.scrollTop = Math.floor(anchor / columns) * rowHeight;
    setScrollTop(element.scrollTop);
  }, [columns, scrollTop]);

  const rows = Math.ceil(matches.length / columns);
  const first = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
  const end = Math.ceil((scrollTop + height) / rowHeight) + overscan;

  return (
    <div className="pokemon-choices" ref={viewport} onScroll={event => setScrollTop(event.currentTarget.scrollTop)}>
      {!matches.length ? <p role="status">No Pokémon match these filters.</p> : (
        <div style={{ height: rows * rowHeight, position: "relative" }}>
          <div className="choice-rows" style={{
            top: first * rowHeight, gap, gridAutoRows: rowHeight - gap,
            gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
          }}>
            {matches.slice(first * columns, end * columns).map(pokemon => (
              <button key={pokemon.id} disabled={blockedIds?.has(pokemon.id)}
                aria-label={[pokemon.name, ...pokemon.types].join(" ")}
                title={blockedIds?.has(pokemon.id) ? "Already on team" : undefined}
                onClick={() => onPick(pokemon)}>
                <span aria-hidden="true" className="choice-art" style={thumbnail(pokemon.id)} />
                <span>{pokemon.name}</span>
                <TypeBadges types={pokemon.types} />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
