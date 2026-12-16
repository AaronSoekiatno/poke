import { useEffect, useState } from "react";
import { fetchPokemonList } from "../services/pokemon";
import type { DexEntry } from "../types";

export function usePokemon(needsCatalog: boolean) {
  const [list, setList] = useState<DexEntry[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (list || !needsCatalog || failed) return;
    const controller = new AbortController();
    fetchPokemonList(controller.signal).then(entries => {
      if (controller.signal.aborted) return;
      setList(entries);
    }).catch(() => {
      if (controller.signal.aborted) return;
      setFailed(true);
    });
    return () => controller.abort();
  }, [needsCatalog, list, failed]);

  return { list, failed, clearError: () => setFailed(false) };
}
