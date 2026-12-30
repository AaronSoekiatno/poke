import { useRef, type RefObject } from "react";
import type { DexEntry } from "../types";
import type { SharedTeam } from "../services/teamLink";
import { TeamPortrait } from "./TeamPortrait";

export function PublishedPortrait({ entry, catalog, portrait }: {
  entry: SharedTeam; catalog: DexEntry[]; portrait?: RefObject<HTMLDivElement | null>;
}) {
  const localPortrait = useRef<HTMLDivElement>(null);
  return <TeamPortrait portrait={portrait ?? localPortrait} catalog={catalog} team={entry.team} scene={entry.scene}
    trainer={entry.trainer} avatarWidth={0.14 * entry.avatarSize / 100}
    formation={entry.formation} />;
}
