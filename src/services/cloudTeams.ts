import type { SavedTeam } from "../types";
import { client } from "./auth";
import { conflictMessage, validSave } from "./teamStorage";

export const cloudChange = "pokemonCloudChange";
function decode(rows: unknown): SavedTeam[] {
  if (!Array.isArray(rows) || !rows.every(t => validSave(t) && t.version === 1)) {
    throw new Error("Cloud saves could not be read.");
  }
  return rows;
}

export async function readCloud(owner: string) {
  if (!client) throw new Error("Cloud unavailable");
  const { data, error } = await client.rpc("saved_library", { p_owner: owner });
  if (error) throw error;
  return decode(data);
}

export async function changeCloud(owner: string, base: SavedTeam | undefined, record: SavedTeam | null) {
  if (!client) throw new Error("Cloud unavailable");
  if (record && !validSave(record)) throw new Error("Check the team layout before saving.");
  const { data, error } = await client.rpc("change_save", {
    p_owner: owner, p_id: base?.id ?? null, p_revision: base?.revision ?? 0, p_data: record,
  });
  if (error) {
    if (error.code === "PT409") throw new Error(conflictMessage);
    if (error.code === "23505") throw new Error("That team name is already taken.");
    if (error.code === "PT413") throw new Error("Your cloud library is full. Remove a save first.");
    throw new Error("Could not update cloud saves. Check your connection and retry.");
  }
  const teams = decode(data);
  try { localStorage.setItem(cloudChange, crypto.randomUUID()); } catch { /* Refetch on window focus. */ }
  return teams;
}
