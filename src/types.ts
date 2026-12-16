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
export type Team = ((Pokemon & { position?: Position }) | null)[];
export type SavedTeam = { name: string; team: Team };
