import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import catalog from "../../public/pokemon.json";
import App from "../App";
import { useDailyVotes } from "./DailyGoal";
import * as ranking from "../services/ranking";
import * as audio from "../services/handheldAudio";

const service = vi.hoisted(() => ({
  configured: true, nextMatch: vi.fn(), vote: vi.fn(), dailyVoteCount: vi.fn(),
}));
vi.mock("../services/ranking", () => service);
vi.mock("./Account", async () => {
  const { useEffect } = await import("react");
  return { Account: ({ onSession }: { onSession: (user: object) => void }) => {
    useEffect(() => onSession({ id: "guest", is_anonymous: true }), [onSession]);
    return null;
  } };
});

function match(id: string) {
  return { id, pair: [0, 6].map(i => ({
    name: id + i, id: id + i, scene: 1, avatarSize: 90, formation: null,
    team: catalog.slice(i, i + 6).map(p => ({ ...p, imageUrl: "" })),
  })) };
}

test("without Supabase, Rank never offers simulated matchups", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => catalog }));
  service.configured = false;
  try {
    render(<App />);
    fireEvent.click(screen.getByText("Rank"));
    expect(await screen.findByText("Ranking is currently unavailable.")).toBeVisible();
    expect(screen.queryByRole("button", { name: /^Vote for/ })).toBeNull();
  } finally {
    service.configured = true;
  }
});

test("skip without progress, keep voting past the goal and preserve both homepage sections", async () => {
  vi.mocked(ranking.nextMatch).mockResolvedValueOnce(match("a")).mockResolvedValueOnce(match("b"))
    .mockResolvedValueOnce(match("c"));
  vi.mocked(ranking.dailyVoteCount).mockResolvedValueOnce(20).mockResolvedValue(21);
  vi.mocked(ranking.vote).mockResolvedValue({ left: 60, total: 5 });
  const sound = vi.spyOn(audio, "playHandheld");
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => catalog }));
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Change background" }));
  const [first] = await screen.findAllByRole("button", { name: /^Vote for/ });
  expect(screen.queryByText(/%$/)).toBeNull();
  fireEvent.click(screen.getByText("Skip"));
  expect(first).not.toBeInTheDocument();
  expect(sound).not.toHaveBeenCalledWith("vote");
  const [left, right] = await screen.findAllByRole("button", { name: /^Vote for/ });
  expect(ranking.dailyVoteCount).toHaveBeenCalledOnce();
  expect(screen.getByText("Goal reached!")).toBeVisible();
  fireEvent.click(left);
  await screen.findByText("Your choice");
  await waitFor(() => expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuetext", "21 votes today, goal 20"));
  expect(sound).toHaveBeenCalledWith("vote");
  expect(right).toBeDisabled();
  expect(screen.getAllByText(/^\d+%$/).reduce((sum, el) => sum + parseInt(el.textContent!), 0)).toBe(100);
  const home = screen.getByRole("main");
  const builder = document.getElementById("build")!;
  home.scrollIntoView = vi.fn();
  builder.scrollIntoView = vi.fn();
  fireEvent.click(screen.getByText("Customize"));
  expect(builder.scrollIntoView).toHaveBeenCalledWith({ block: "start", behavior: "smooth" });
  expect(screen.getByText("Your choice")).toBeVisible();
  expect(screen.getByText("Tournament stadium")).toBeVisible();
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  fireEvent.click(screen.getByText("Rank"));
  expect(home.scrollIntoView).toHaveBeenCalledWith({ block: "start", behavior: "instant" });
  expect(screen.getByText("Your choice")).toBeVisible();
  fireEvent.click(screen.getByText("Next matchup"));
  expect(await screen.findByLabelText("Vote for c0")).toBeEnabled();
  expect(screen.queryByText(/%$/)).toBeNull();
});

test("an open ranking page refreshes at local midnight", async () => {
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date(2026, 11, 21, 23, 59, 59));
    vi.mocked(ranking.dailyVoteCount).mockReset().mockResolvedValueOnce(17).mockResolvedValue(0);
    const hook = renderHook(() => useDailyVotes());
    await act(() => vi.advanceTimersByTimeAsync(999));
    expect(hook.result.current).toBe(17);
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(hook.result.current).toBe(0);
    hook.unmount();
  } finally {
    vi.useRealTimers();
  }
});
