export interface Pokemon {
  id: number;
  name: string;
  imageUrl: string;
}

export interface DexEntry extends Pokemon {
  heightDm: number;
  generation: number;
  types: string[];
}

export type Position = { x: number; y: number };
export type Team = ((Pokemon & { position?: Position; scale?: number; airborne?: boolean }) | null)[];
export type SavedTeam = {
  id?: string;
  revision?: number;
  version?: 1;
  name: string;
  team: Team;
  scene?: number;
  formation?: import("./services/formations").Formation;
  avatarSize?: number;
  trainer?: import("./services/trainer").Trainer;
};
