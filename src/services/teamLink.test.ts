import { expect, test } from "vitest";
import { readTeamData, readTeamLink, teamData, teamLink, type SharedTeam } from "./teamLink";
import { starter } from "./trainer";

const catalog = [{ id: 25, name: "Pikachu", imageUrl: "/trusted.png", types: ["electric"], generation: 1, heightDm: 4 }];
const snapshot: SharedTeam = {
  name: "Poké ⚡",
  team: [null, { id: 25, name: "Pikachu", imageUrl: "/trusted.png", position: { x: 12.5, y: 100 },
    scale: 9, airborne: false }, null, null, null, null],
  formation: null, avatarSize: 91, scene: 2,
};

function roundTrip(team: SharedTeam) {
  return readTeamLink(new URL(teamLink(team)).hash, catalog);
}

test("preserves the v1 trainer slot and accepts snapshots with shadows turned off", () => {
  const team = { ...snapshot, trainer: starter };
  const data = teamData(team);
  expect(data[7]).toBe(true);
  data[7] = false;
  expect(readTeamData(data, catalog)).toEqual(team);
});

test("restores custom and shuffled teams using only catalog artwork", () => {
  expect(roundTrip(snapshot)).toEqual(snapshot);
  const formation = { name: "Smart", variant: 29 } as const;
  const team = [null, { ...catalog[0], imageUrl: "https://example.com/unknown" }, null, null, null, null];
  const restored = roundTrip({ ...snapshot, team, formation });
  expect(restored?.formation).toEqual(formation);
  expect(restored?.team[1]?.imageUrl).toBe("/trusted.png");
});

test("rejects invalid, duplicate or unknown team members and out-of-range settings", () => {
  expect(readTeamLink("#team=broken", catalog)).toBeNull();
  expect(readTeamLink(new URL(teamLink(snapshot)).hash, [])).toBeNull();
  expect(roundTrip({ ...snapshot, team: Array(6).fill(snapshot.team[1]) })).toBeNull();
  expect(roundTrip({ ...snapshot, scene: 20 })).toBeNull();
  expect(roundTrip({ ...snapshot, avatarSize: 101 })).toBeNull();
});

test("includes a custom trainer and rejects unsupported color values", () => {
  const trainer = { ...starter, hat: false, hair: "#cc8822" };
  expect(roundTrip({ ...snapshot, trainer })?.trainer).toEqual(trainer);
  expect(roundTrip({ ...snapshot, trainer: { ...trainer, hair: "url(#gradient)" } })).toBeNull();
});
