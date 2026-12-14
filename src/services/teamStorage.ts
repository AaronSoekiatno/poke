import type { Pokemon, SavedTeam } from "../types";

const storageKey = "pokemonTeams";

function readTeams(): SavedTeam[] {
  const raw = localStorage.getItem(storageKey);
  if (!raw) return [];
  const entries: unknown = JSON.parse(raw);
  if (!Array.isArray(entries)) return [];
  return entries.filter(entry =>
    entry && typeof entry.name === "string" && entry.name.trim() &&
    Array.isArray(entry.team) && entry.team.length === 6 &&
    entry.team.every((p: Pokemon | null) => p === null ||
      (p && Number.isInteger(p.id) && typeof p.name === "string" && typeof p.imageUrl === "string"))
  );
}

export function loadTeams(): SavedTeam[] {
  try {
    return readTeams();
  } catch {
    return [];
  }
}

export function storeTeams(teams: SavedTeam[]) {
  localStorage.setItem(storageKey, JSON.stringify(teams));
}
