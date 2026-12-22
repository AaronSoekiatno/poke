import type { DexEntry, Team } from "../types";
import { names, type Formation } from "./formations";
import { isTrainer, type Trainer } from "./trainer";

export const backgrounds = [
  { file: "field.svg", name: "Meadow" },
  { file: "stadium.svg", name: "Tournament stadium" },
  { file: "sakura.svg", name: "Sakura grove" },
];

export interface SharedTeam {
  name: string;
  team: Team;
  formation: Formation | null;
  avatarSize: number;
  trainer?: Trainer;
  scene: number;
}

// Versioned snapshot. Only species IDs are shared, never saved artwork URLs.
export function teamData({ name, team, formation, avatarSize, scene, trainer }: SharedTeam) {
  const slots = team.map(member => {
    if (!member) return null;
    if (formation || !member.position) return [member.id];
    const { x, y } = member.position;
    return [member.id, +x.toFixed(3), +y.toFixed(3), member.scale ?? null, !!member.airborne];
  });
  // V1 links and published snapshots reserve index 7 for the old shadow switch.
  return [1, Array.from(name).slice(0, 80).join(""), slots, formation ? names.indexOf(formation.name) : -1,
    formation?.variant ?? 0, avatarSize, scene, true, ...(trainer ? [trainer] : [])];
}

export function teamLink(snapshot: SharedTeam) {
  const data = teamData(snapshot);
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  const encoded = btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  return location.origin + location.pathname + "#team=" + encoded;
}

function integer(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}

export function readTeamLink(hash: string, catalog: DexEntry[]): SharedTeam | null {
  if (!hash.startsWith("#team=") || hash.length > 2048) return null;
  try {
    const raw = atob(hash.slice(6).replaceAll("-", "+").replaceAll("_", "/"));
    const json = new TextDecoder().decode(Uint8Array.from(raw, c => c.charCodeAt(0)));
    return readTeamData(JSON.parse(json), catalog);
  } catch {
    return null;
  }
}

export function readTeamData(data: unknown, catalog: DexEntry[]): SharedTeam | null {
  if (!Array.isArray(data)) return null;
  const [version, name, slots, preset, variant, avatarSize, scene, shadows, trainer] = data;
  if (trainer !== undefined && !isTrainer(trainer)) return null;
  if (version !== 1 || typeof name !== "string" || Array.from(name).length > 80 ||
    !Array.isArray(slots) || slots.length !== 6 || !integer(preset, -1, names.length - 1) ||
    !integer(variant, 0, 31) || !integer(avatarSize, 50, 100) ||
    !integer(scene, 0, backgrounds.length - 1) || typeof shadows !== "boolean") return null;
  const team: Team = [];
  const seen = new Set<number>();
  for (const slot of slots) {
    if (slot === null) {
      team.push(null);
      continue;
    }
    if (!Array.isArray(slot) || (slot.length !== 1 && slot.length !== 5)) return null;
    const [id, x, y, scale, airborne] = slot;
    const entry = catalog.find(item => item.id === id);
    if (!entry || seen.has(id)) return null;
    seen.add(id);
    const member = { id: entry.id, name: entry.name, imageUrl: entry.imageUrl };
    if (slot.length === 1) team.push(member);
    else {
      if (![x, y].every(n => Number.isFinite(n) && n >= 0 && n <= 100) ||
        (scale !== null && !(Number.isFinite(scale) && scale >= 5 && scale <= 34)) ||
        typeof airborne !== "boolean") return null;
      team.push({ ...member, position: { x, y }, scale: scale ?? undefined, airborne });
    }
  }
  if (!seen.size) return null;
  const formation = preset === -1 ? null : { name: names[preset], variant };
  return { name, team, formation, avatarSize, scene, trainer };
}
