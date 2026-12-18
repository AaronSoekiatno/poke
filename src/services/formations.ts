import type { DexEntry, Team } from "../types";

export const names = ["Smart", "Chamption", "Leader", "Squad", "Squad 2", "Family", "Tournament"] as const;
export type Formation = { name: typeof names[number]; variant: number };
export const smart: Formation = { name: "Smart", variant: 0 };

export function shuffle({ name, variant }: Formation): Formation {
  // Always swap the lead pair, independently randomize the other pairs.
  return { name, variant: 2 * (1 + Math.floor(Math.random() * 15)) + (1 - (variant & 1)) };
}

type Anchor = [center: number, feet: number, maxWidth: number];
const ground = {
  Chamption: [[17, 64, 30], [30, 80, 22], [40, 97, 13]],
  Leader: [[10, 55, 19], [23, 69, 18], [35, 83, 15]],
  Squad: [[35, 77, 14], [21, 77, 14], [7, 77, 14]],
  Family: [[30, 53, 21], [13, 74, 23], [32, 94, 20]],
  Tournament: [[16, 57, 29], [32, 73, 20], [12, 95, 22]],
} satisfies Record<string, Anchor[]>;

function aerial(count: number): Anchor[] {
  if (count === 1) return [[50, 30, 16]];
  if (count === 2) return [[30, 37, 20], [70, 37, 20]];
  if (count === 3) return [[20, 42, 23], [80, 42, 23], [50, 30, 16]];
  const inner = count === 4 ? 37 : 32;
  const rows: Anchor[] = [[12, 40, 22], [88, 40, 22], [inner, 27, 15], [100 - inner, 27, 15]];
  if (count === 5) rows.push([50, 30, 16]);
  if (count === 6) rows.push([30, 59, 17], [70, 59, 17]);
  return rows;
}

function grounded(name: Formation["name"], count: number): Anchor[] {
  if (name === "Squad 2") {
    return [[50, 30, 16], [27, 62, 25], [73, 62, 25], [13, 91, 23], [87, 91, 23], [50, 98, 12]];
  }
  if (name === "Squad" && count <= 2) return [[25, 77, 30], [75, 77, 30]];
  const pairs: Anchor[] = name === "Squad" && count <= 4
    ? [[31, 77, 20], [11, 77, 20]] : ground[name === "Smart" ? "Chamption" : name];
  return pairs.flatMap(([x, y, cap]): Anchor[] => {
    return [[x, y, cap], [100 - x, y, cap]];
  });
}

export function arrange(team: Team, catalog: DexEntry[] | null, formation: Formation | null,
  field: { width: number; height: number }, avatarWidth: number) {
  const members = team.map(member => {
    if (!member) return null;
    const entry = catalog?.find(item => item.id === member.id);
    const width = Math.min(34, Math.max(5, (entry?.heightDm ?? 10) * 1.3));
    const airborne = formation ? formation.name === "Smart" && !!entry?.types.includes("flying") : !!member.airborne;
    const scale = member.scale;
    const customSize = typeof scale === "number" && scale >= 5 && scale <= 34;
    return { width: !formation && customSize ? scale : width, airborne, position: member.position };
  });
  if (!formation) return members;
  const { name, variant } = formation;
  const w = field.width || 600;
  const h = field.height || 348;
  const flyers = members.filter(m => m?.airborne).length;
  for (const sky of [true, false]) {
    const group = members.filter((m): m is NonNullable<typeof m> => m !== null && m.airborne === sky)
      .sort((a, b) => b.width - a.width);
    const anchors = sky ? aerial(group.length) : grounded(name, group.length);
    let pair = 0;
    group.forEach((item, i) => {
      let [center, feet, cap] = anchors[i];
      // Reserve sky space so large grounded teammates don't hide flyers.
      if (!sky && flyers >= 2) {
        if (i < 2) {
          feet = 78;
          cap = flyers >= 4 ? 19 : 21;
        } else {
          center = group.length === 3 ? 50 : i === 2 ? 34 : 66;
          feet = 96;
          cap = group.length === 3 ? 11 : 15;
        }
      }
      if (center !== 50) {
        if (variant & (1 << pair)) center = 100 - center;
        if (anchors[i][0] > 50) pair++;
      } else if (variant) {
        center += variant & 1 ? 4 : -4;
      }
      if (variant && name !== "Squad") feet += ((variant >> 3) - 1.5) * (sky ? 0.6 : 1.2);
      // Keep overhead sprites above the trainer even at maximum avatar size.
      if (Math.abs(center - 50) <= 4 && feet < 50) {
        const clearance = h * 0.74 - w * avatarWidth * 93 / 56 - 4;
        feet = Math.min(feet, clearance * 100 / h);
        cap = Math.min(cap, clearance * 100 / w);
      }
      item.width = Math.min(item.width, cap);
      const size = Math.max(28, w * item.width / 100);
      // The portrait translates sprites by their own percentage of the anchor.
      item.position = {
        x: (center * w - 50 * size) / Math.max(1, w - size),
        y: (feet * h - 100 * size) / Math.max(1, h - size),
      };
    });
  }
  return members;
}
