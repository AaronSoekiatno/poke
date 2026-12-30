import { act, renderHook } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { starter } from "../services/trainer";
import { useTeam } from "./useTeam";

const member = { id: 25, name: "Pikachu", imageUrl: "/pikachu.png" };
const team = [member, null, null, null, null, null];

beforeEach(() => localStorage.clear());

test("an unnamed draft restores the full portrait and clears after manual save", () => {
  const first = renderHook(() => useTeam());
  act(() => {
    first.result.current.place(member, 0);
    first.result.current.applyAvatar(75, starter);
    first.result.current.cycleBackground();
    first.result.current.selectFormation({ name: "Squad", variant: 7 });
  });
  first.unmount();
  const next = renderHook(() => useTeam());
  expect(next.result.current).toMatchObject({
    team, avatarSize: 75, trainer: starter, scene: 1, formation: { name: "Squad", variant: 7 },
    menu: { selectedName: "", dirty: true, savedTeams: [] },
  });
  expect(localStorage.getItem("pokemonTeams")).toBeNull();
  act(() => { next.result.current.menu.saveTeam("First"); });
  next.unmount();
  const restored = renderHook(() => useTeam());
  expect(restored.result.current.menu).toMatchObject({ dirty: false, savedTeams: [{ name: "First", team }] });
  expect(restored.result.current.teamIds.size).toBe(0);
});

test("a saved team's draft preserves custom positions until discard is confirmed", ({ onTestFinished }) => {
  const original = JSON.stringify([{ name: "Original", team }]);
  localStorage.setItem("pokemonTeams", original);
  const first = renderHook(() => useTeam());
  act(() => first.result.current.menu.loadTeam("Original"));
  const moved = [{ ...member, position: { x: 32, y: 55 }, scale: 18, airborne: true }, null, null, null, null, null];
  act(() => first.result.current.move(moved));
  first.unmount();
  const next = renderHook(() => useTeam());
  expect(next.result.current).toMatchObject({
    team: moved, formation: null, menu: { selectedName: "Original", dirty: true, isSaved: true },
  });
  const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
  onTestFinished(() => confirm.mockRestore());
  act(() => next.result.current.menu.newTeam());
  expect(next.result.current.team).toEqual(moved);
  next.unmount();
  const retry = renderHook(() => useTeam());
  expect(retry.result.current.team).toEqual(moved);
  act(() => retry.result.current.menu.newTeam());
  retry.unmount();
  expect(renderHook(() => useTeam()).result.current.menu.dirty).toBe(false);
  expect(localStorage.getItem("pokemonTeams")).toBe(original);
});

test("shared link edits stay separate from the regular draft and other links", ({ onTestFinished }) => {
  const first = renderHook(() => useTeam());
  act(() => first.result.current.cycleBackground());
  first.unmount();
  const link = { team, name: "Shared", formation: null, scene: 0, avatarSize: 90 };
  history.replaceState(null, "", "#team=one");
  onTestFinished(() => history.replaceState(null, "", "/"));
  const shared = renderHook(() => useTeam(link));
  expect(shared.result.current.scene).toBe(0);
  act(() => shared.result.current.applyAvatar(70, starter));
  shared.unmount();
  expect(renderHook(() => useTeam(link)).result.current.avatarSize).toBe(70);
  history.replaceState(null, "", "#team=two");
  expect(renderHook(() => useTeam(link)).result.current.avatarSize).toBe(90);
  expect(renderHook(() => useTeam()).result.current).toMatchObject({ scene: 1, avatarSize: 90 });
});

test("malformed drafts are ignored and a failed manual save leaves edits recoverable", ({ onTestFinished }) => {
  localStorage.setItem("pokemonDraft.v1", "{");
  const first = renderHook(() => useTeam());
  expect(first.result.current.menu.dirty).toBe(false);
  act(() => { first.result.current.place(member, 0); });
  const write = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => { throw new Error("full"); });
  onTestFinished(() => write.mockRestore());
  act(() => { expect(first.result.current.menu.saveTeam("First")).toBe(false); });
  first.unmount();
  expect(renderHook(() => useTeam()).result.current.team).toEqual(team);
});

test("stale tabs merge independent writes and never overwrite a renamed team", () => {
  const a = renderHook(() => useTeam());
  const b = renderHook(() => useTeam());
  act(() => { a.result.current.menu.saveTeam("Alpha"); });
  act(() => { b.result.current.menu.saveTeam("Beta"); });
  expect(b.result.current.menu.savedTeams.map(t => t.name)).toEqual(["Alpha", "Beta"]);
  act(() => b.result.current.menu.loadTeam("Alpha"));
  act(() => { a.result.current.menu.renameTeam("Gamma"); });
  act(() => { b.result.current.cycleBackground(); });
  act(() => { expect(b.result.current.menu.saveTeam()).toBe(false); });
  expect(b.result.current.storageError).toContain("another tab");
  act(() => { b.result.current.menu.saveTeam("Recovered"); });
  expect(b.result.current.menu.savedTeams.map(t => t.name)).toEqual(["Gamma", "Beta", "Recovered"]);
});

test("damaged saves remain untouched and untrusted artwork is not rendered", () => {
  const raw = JSON.stringify([{ name: "Bad", team: [{ ...member, imageUrl: "https://example.org/pixel" }, ...team.slice(1)] }]);
  localStorage.setItem("pokemonTeams", raw);
  const view = renderHook(() => useTeam());
  expect(view.result.current.menu.savedTeams).toEqual([]);
  expect(view.result.current.storageError).toContain("paused");
  act(() => { expect(view.result.current.menu.saveTeam("New")).toBe(false); });
  expect(localStorage.getItem("pokemonTeams")).toBe(raw);
});
