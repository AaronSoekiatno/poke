import type { SavedTeam, Team } from "../types";
import { names } from "./formations";
import { artwork } from "./pokemon";
import { backgrounds, type SharedTeam } from "./teamLink";
import { isTrainer } from "./trainer";

export const storageKey = "pokemonTeams";
const within = (n: number, min: number, max: number) => Number.isFinite(n) && n >= min && n <= max;

function isRoster(team: unknown, legacy: boolean): team is Team {
  if (!Array.isArray(team) || team.length !== 6) return false;
  const seen = new Set<number>();
  for (const p of team) {
    if (p === null) continue;
    if (!p || !Number.isInteger(p.id) || !within(p.id, 1, 1025) || (!legacy && seen.has(p.id)) ||
        typeof p.name !== "string" || !p.name.trim() || typeof p.imageUrl !== "string" ||
        (p.imageUrl !== artwork(p.id) && !/^\/[\w-]+\.(png|webp|svg)$/.test(p.imageUrl)) ||
        (p.position !== undefined && (!within(p.position?.x, 0, 100) || !within(p.position?.y, 0, 100))) ||
        (p.scale !== undefined && !within(p.scale, 5, 34)) ||
        (p.airborne !== undefined && typeof p.airborne !== "boolean")) return false;
    seen.add(p.id);
  }
  return true;
}

function validPortrait(value: SavedTeam | SharedTeam, legacy = false) {
  const { scene = 0, formation, avatarSize = 90, trainer } = value;
  return isRoster(value.team, legacy) && Number.isInteger(scene) && !!backgrounds[scene] &&
    Number.isInteger(avatarSize) && within(avatarSize, 50, legacy ? 150 : 100) &&
    (trainer === undefined || isTrainer(trainer)) &&
    (formation == null || (names.includes(formation.name) &&
      Number.isInteger(formation.variant) && within(formation.variant, 0, 31)));
}

export function validSave(value: SavedTeam) {
  return !!value && typeof value.name === "string" && !!value.name.trim() &&
    ((value.version === undefined && value.id === undefined && value.revision === undefined) || (value.version === 1 && typeof value.id === "string" && !!value.id &&
      Number.isSafeInteger(value.revision) && value.revision! > 0)) &&
    validPortrait(value, value.version === undefined);
}

export function readLibrary() {
  try {
    const raw = localStorage.getItem(storageKey);
    const entries = raw === null ? [] : JSON.parse(raw);
    if (!Array.isArray(entries)) throw new Error();
    const ids = new Set<string>(), labels = new Set<string>();
    const teams: SavedTeam[] = entries.filter((entry: SavedTeam) => {
      if (!validSave(entry) || (entry.id && ids.has(entry.id)) || labels.has(entry.name.toLowerCase())) return false;
      if (entry.id) ids.add(entry.id);
      labels.add(entry.name.toLowerCase());
      return true;
    });
    return { teams, damaged: teams.length !== entries.length };
  } catch {
    return { teams: [] as SavedTeam[], damaged: true };
  }
}

export const damagedMessage = "Some saved teams could not be read. Saving is paused to protect your original data.";
export const conflictMessage = "This team changed in another tab. Reload it or save your edits under a new name.";

export function changeLibrary(base: SavedTeam | undefined, record: SavedTeam | null) {
  const { teams, damaged } = readLibrary();
  if (damaged) throw new Error(damagedMessage);
  const index = base ? teams.findIndex(t => base.id ? t.id === base.id : t.name === base.name) : -1;
  if (base && JSON.stringify(teams[index]) !== JSON.stringify(base)) throw new Error(conflictMessage);
  if (record) {
    if (teams.some((t, i) => i !== index && t.name.toLowerCase() === record.name.toLowerCase()))
      throw new Error("That team name is already taken.");
    const next: SavedTeam = { ...record, version: 1, id: base?.id ?? crypto.randomUUID(),
      revision: (base?.revision ?? 0) + 1 };
    if (!validSave(next)) throw new Error("Check the team layout before saving.");
    teams[index < 0 ? teams.length : index] = next;
  } else if (index >= 0) teams.splice(index, 1);
  localStorage.setItem(storageKey, JSON.stringify(teams));
  return teams;
}

function draftKey(source: string, owner: string) {
  return (source ? "pokemonSharedDraft.v1" : "pokemonDraft.v1") + (owner ? "." + owner : "");
}

type Draft = SharedTeam & { base?: SavedTeam };
export function loadDraft(source: string, owner = ""): Draft | undefined {
  try {
    const raw = localStorage.getItem(draftKey(source, owner));
    if (!raw) return;
    const draft = JSON.parse(raw);
    if (draft?.source === source && typeof draft.name === "string" && draft.scene !== undefined &&
        draft.avatarSize !== undefined && draft.formation !== undefined && validPortrait(draft) &&
        (draft.base === undefined || validSave(draft.base))) return draft;
  } catch {
    return;
  }
}

export function storeDraft(source: string, draft: Draft, owner = "") {
  const key = draftKey(source, owner);
  const old = localStorage.getItem(key);
  if (old && !loadDraft(source, owner)) localStorage.setItem(key + ".backup", old);
  const raw = JSON.stringify({ ...draft, source });
  localStorage.setItem(key, raw);
  return raw;
}

export function clearDraft(source: string, raw: string, owner = "") {
  const key = draftKey(source, owner);
  if (localStorage.getItem(key) === raw) localStorage.removeItem(key);
}
