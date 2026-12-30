import type { DexEntry } from "../types";

export const regions = [
  "Kanto", "Johto", "Hoenn", "Sinnoh", "Unova", "Kalos", "Alola", "Galar", "Paldea"
];

export function artwork(id: number) {
  return "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/" + id + ".png";
}

// National Dex species with default heights and types from PokéAPI's pokemon_species, pokemon and pokemon_types CSVs.
export async function fetchPokemonList(signal?: AbortSignal): Promise<DexEntry[]> {
  const response = await fetch(import.meta.env.BASE_URL + "pokemon.json", { signal });
  if (!response.ok) throw new Error("Could not load the Pokédex");
  const entries: Omit<DexEntry, "imageUrl">[] = await response.json();
  if (!entries.length) throw new Error("Empty Pokédex");
  return entries.map(entry => ({
    ...entry,
    name: entry.name.split("-").map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(" "),
    imageUrl: artwork(entry.id)
  }));
}
