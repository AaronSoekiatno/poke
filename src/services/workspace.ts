import { createContext } from "react";
import type { SharedTeam } from "./teamLink";

export const AccountScope = createContext("");
export type TeamAction = "publish" | "save" | "share";
export type TeamIntent = { action: TeamAction; snapshot: SharedTeam };
export type ProfileIntent = TeamIntent & { action: "save" | "share" };
export const PendingTeam = createContext<{ current: TeamIntent | null }>({ current: null });
