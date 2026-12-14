import { useEffect, useState } from "react";
import { fetchPokemonList } from "../services/pokemon";
import type { DexEntry, Pokemon } from "../types";

const pikachu = { id: 25, name: "Pikachu", imageUrl: import.meta.env.BASE_URL + "pikachu.png" };

function move(entries: DexEntry[], id: number, step: number) {
  const index = entries.findIndex(entry => entry.id === id);
  const offset = step % entries.length;
  return entries[(index + offset + entries.length) % entries.length];
}

export function usePokemon(pickerOpen: boolean) {
  const [current, setCurrent] = useState<Pokemon>(pikachu);
  const [list, setList] = useState<DexEntry[] | null>(null);
  const [pendingStep, setPendingStep] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  // The opening screen has local artwork. Other screens share one lazy catalog.
  const needsCatalog = pickerOpen || pendingStep !== null || current.id !== pikachu.id;
  useEffect(() => {
    if (list || !needsCatalog || failed) return;
    const controller = new AbortController();
    fetchPokemonList(controller.signal).then(entries => {
      if (controller.signal.aborted) return;
      setList(entries);
      if (pendingStep !== null) setCurrent(move(entries, current.id, pendingStep));
      setPendingStep(null);
    }).catch(() => {
      if (controller.signal.aborted) return;
      setFailed(true);
      setPendingStep(null);
    });
    return () => controller.abort();
  }, [needsCatalog, list, current.id, pendingStep, failed]);

  function browse(step: number) {
    setFailed(false);
    if (list) setCurrent(move(list, current.id, step));
    else setPendingStep(step);
  }

  function select(pokemon: Pokemon) {
    setPendingStep(null);
    setCurrent(pokemon);
    setFailed(false);
  }

  const types = list?.find(entry => entry.id === current.id)?.types ??
    (current.id === pikachu.id ? ["electric"] : []);

  return {
    current, types, list, browse, select, failed,
    browsing: pendingStep !== null,
    clearError: () => setFailed(false),
  };
}
