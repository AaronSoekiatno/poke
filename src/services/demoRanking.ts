import type { DexEntry } from "../types";
import type { SharedTeam } from "./teamLink";
import { starter } from "./trainer";

const teams = [
  { name: "Midnight Crew", ids: [94, 197, 359, 461, 571, 609], scene: 1, color: "#8543bc" },
  { name: "Solar Flare", ids: [6, 59, 38, 257, 136, 663], scene: 0, color: "#ec4935" },
  { name: "High Tide", ids: [9, 130, 131, 134, 350, 395], scene: 0, color: "#3484bd" },
  { name: "Petal Parade", ids: [3, 154, 470, 407, 700, 36], scene: 2, color: "#d44886" },
  { name: "Dragon Guard", ids: [149, 445, 373, 330, 612, 706], scene: 1, color: "#325c91" },
  { name: "Thunder Club", ids: [181, 405, 135, 26, 466, 25], scene: 0, color: "#d49e00" },
];

type DemoTeam = SharedTeam & { team: DexEntry[] };

export function demoRounds(catalog: DexEntry[]) {
  const entries = new Map(catalog.map(entry => [entry.id, entry]));
  const pool: DemoTeam[] = teams.map(({ name, ids, scene, color }) => ({
    name, scene, avatarSize: 100, shadows: true, formation: { name: "Smart" as const, variant: 0 }, trainer: { ...starter, top: color, cap: color },
    team: ids.map(id => entries.get(id)).filter(entry => entry !== undefined),
  })).filter(entry => entry.team.length === 6);

  // A round-robin schedule covers every unordered pair once.
  if (pool.length !== teams.length) return [];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const rounds = [];
  for (let i = 0; i < pool.length - 1; i++) {
    for (let j = 0; j < pool.length / 2; j++) {
      const pair = [pool[j], pool[pool.length - 1 - j]];
      if (Math.random() < 0.5) pair.reverse();
      rounds.push({ pair, leftVotes: 30 + Math.floor(Math.random() * 40) });
    }
    pool.splice(1, 0, pool.pop()!);
  }
  return rounds;
}
