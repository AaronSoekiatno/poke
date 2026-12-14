export interface Pokemon {
  id: number;
  name: string;
  imageUrl: string;
}

export interface DexEntry extends Pokemon {
  generation: number;
  types: string[];
}

export const regions = [
  "Kanto", "Johto", "Hoenn", "Sinnoh", "Unova", "Kalos", "Alola", "Galar", "Paldea"
];

// National Dex species and default types from Pok?API's pokemon_species and pokemon_types CSVs.
export async function fetchPokemonList(signal?: AbortSignal): Promise<DexEntry[]> {
  const response = await fetch(process.env.PUBLIC_URL + "/pokemon.json", { signal });
  if (!response.ok) throw new Error("Could not load the Pok?dex");
  const entries: Omit<DexEntry, "imageUrl">[] = await response.json();
  return entries.map(entry => ({
    ...entry,
    name: entry.name.split("-").map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(" "),
    imageUrl: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${entry.id}.png`
  }));
}
