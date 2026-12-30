import { createContext } from "react";
import type { SharedTeam } from "./teamLink";

export const AccountScope = createContext("");
export const PublishIntent = createContext<{ current: SharedTeam | null }>({ current: null });
