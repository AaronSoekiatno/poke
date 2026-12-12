export interface Pokemon {
  id: number;
  name: string;
  imageUrl: string;
}

export async function fetchPokemonList(signal?: AbortSignal): Promise<Pokemon[]> {
  const response = await fetch("https://pokeapi.co/api/v2/pokemon?limit=151", { signal });
  if (!response.ok) throw new Error(`PokéAPI returned ${response.status}`);
  const data = await response.json();
  return data.results.map(({ name, url }: { name: string; url: string }) => {
    const match = /\/pokemon\/(\d+)\/?$/.exec(url);
    if (!match) throw new Error("Invalid Pokémon URL");
    const id = Number(match[1]);
    return {
      id,
      name: name.charAt(0).toUpperCase() + name.slice(1),
      imageUrl: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png`
    };
  });
}
