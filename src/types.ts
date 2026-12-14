export interface Pokemon {
  id: number;
  name: string;
  imageUrl: string;
}

export interface DexEntry extends Pokemon {
  generation: number;
  types: string[];
}

export type Team = (Pokemon | null)[];
export type SavedTeam = { name: string; team: Team };
