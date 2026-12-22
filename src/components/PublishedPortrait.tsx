import { useRef } from "react";
import type { DexEntry } from "../types";
import type { SharedTeam } from "../services/teamLink";
import { TeamPortrait } from "./TeamPortrait";

export function PublishedPortrait({ entry, catalog }: { entry: SharedTeam; catalog: DexEntry[] }) {
  const portrait = useRef<HTMLDivElement>(null);
  return <TeamPortrait portrait={portrait} catalog={catalog} team={entry.team} scene={entry.scene}
    trainer={entry.trainer} avatarWidth={0.14 * entry.avatarSize / 100}
    shadows={entry.shadows} formation={entry.formation} />;
}
