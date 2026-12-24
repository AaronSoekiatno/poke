import type { SavedTeam, Team } from "../types";
import { names } from "./formations";
import { backgrounds, type SharedTeam } from "./teamLink";
import { isTrainer } from "./trainer";

const storageKey = "pokemonTeams";

function isRoster(team: unknown): team is Team {
  return Array.isArray(team) && team.length === 6 &&
    team.every(p => p === null ||
      (p && Number.isInteger(p.id) && typeof p.name === "string" && typeof p.imageUrl === "string"));
}

function readTeams(): SavedTeam[] {
  const raw = localStorage.getItem(storageKey);
  if (!raw) return [];
  const entries: unknown = JSON.parse(raw);
  if (!Array.isArray(entries)) return [];
  return entries.filter(entry =>
    entry && typeof entry.name === "string" && entry.name.trim() &&
    isRoster(entry.team)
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

// Keep one independent slot for edits to a shared link, matched to the original URL.
function draftKey(source: string) {
  return source ? "pokemonSharedDraft.v1" : "pokemonDraft.v1";
}

export function loadDraft(source: string): SharedTeam | undefined {
  try {
    const raw = localStorage.getItem(draftKey(source));
    if (!raw) return;
    const draft = JSON.parse(raw);
    if (draft?.source !== source || typeof draft.name !== "string" || !isRoster(draft.team)) return;
    const { team, formation, scene, avatarSize, trainer } = draft;
    if (!Number.isInteger(scene) || !backgrounds[scene] ||
        !Number.isInteger(avatarSize) || avatarSize < 50 || avatarSize > 100 ||
        (trainer !== undefined && !isTrainer(trainer)) ||
        (formation !== null && (!names.includes(formation?.name) ||
          !Number.isInteger(formation.variant) || formation.variant < 0 || formation.variant > 31))) return;
    const ids = new Set<number>();
    for (const member of team) {
      if (!member) continue;
      const { id, position, scale, airborne } = member;
      if (id <= 0 || ids.has(id) ||
          (position !== undefined && ![position?.x, position?.y].every(n => Number.isFinite(n) && n >= 0 && n <= 100)) ||
          (scale !== undefined && (!Number.isFinite(scale) || scale <= 0 || scale > 100)) ||
          (airborne !== undefined && typeof airborne !== "boolean")) return;
      ids.add(id);
    }
    return draft;
  } catch {
    return;
  }
}

export function storeDraft(source: string, draft: SharedTeam) {
  const raw = JSON.stringify({ ...draft, source });
  localStorage.setItem(draftKey(source), raw);
  return raw;
}

export function clearDraft(source: string, raw: string) {
  const key = draftKey(source);
  // A second tab may have written a newer draft.
  if (localStorage.getItem(key) === raw) localStorage.removeItem(key);
}
