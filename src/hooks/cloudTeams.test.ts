import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { useTeam } from "./useTeam";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("../services/auth", () => ({ client: { rpc } }));

test("cloud saves and drafts follow the account, guest saves require explicit import", async () => {
  localStorage.clear();
  const guest = { name: "Guest", team: Array(6).fill(null) };
  localStorage.setItem("pokemonTeams", JSON.stringify([guest]));
  rpc.mockResolvedValueOnce({ data: [] });
  const a = renderHook(() => useTeam(undefined, "a"));
  await waitFor(() => expect(a.result.current.loading).toBe(false));
  expect(a.result.current.menu.savedTeams).toEqual([]);
  act(() => a.result.current.menu.importGuest(guest));
  const record = { ...guest, id: "sample", revision: 1, version: 1 };
  rpc.mockResolvedValueOnce({ data: [record] });
  await act(async () => { await a.result.current.menu.saveTeam(); });
  expect(rpc).toHaveBeenLastCalledWith("change_save", expect.objectContaining({ p_owner: "a", p_revision: 0 }));
  expect(a.result.current.menu.savedTeams).toEqual([record]);
  act(() => a.result.current.cycleBackground());
  a.unmount();
  rpc.mockResolvedValueOnce({ data: [] });
  const b = renderHook(() => useTeam(undefined, "b"));
  await waitFor(() => expect(b.result.current.loading).toBe(false));
  expect(b.result.current.menu.savedTeams).toEqual([]);
  expect(b.result.current.scene).toBe(0);
  b.unmount();
  rpc.mockResolvedValueOnce({ data: [record] });
  const restored = renderHook(() => useTeam(undefined, "a"));
  await waitFor(() => expect(restored.result.current.loading).toBe(false));
  expect(restored.result.current.scene).toBe(1);
  expect(restored.result.current.menu.isSaved).toBe(true);
  expect(localStorage.getItem("pokemonTeams")).toBe(JSON.stringify([guest]));
});
