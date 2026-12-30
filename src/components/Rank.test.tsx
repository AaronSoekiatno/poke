import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import catalog from "../../public/pokemon.json";
import App from "../App";
import { useDailyVotes } from "./DailyGoal";
import * as ranking from "../services/ranking";
import * as audio from "../services/handheldAudio";

const service = vi.hoisted(() => ({
  configured: true, hasRankingPool: vi.fn(), nextMatch: vi.fn(), vote: vi.fn(), dailyVoteCount: vi.fn(),
}));
vi.mock("../services/ranking", () => service);
vi.mock("./Account", async () => {
  const { useEffect } = await import("react");
  return { SessionStatus: ({ onSession }: { onSession: (user: object) => void }) => {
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
    expect(screen.queryByText(/Ranking is currently unavailable/)).toBeNull();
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
  expect(first).toBeDisabled();
  expect(screen.getByText("Skip")).toBeDisabled();
  await waitFor(() => expect(first).not.toBeInTheDocument());
  expect(sound).not.toHaveBeenCalledWith("vote");
  const [left, right] = await screen.findAllByRole("button", { name: /^Vote for/ });
  expect(ranking.dailyVoteCount).toHaveBeenCalledOnce();
  expect(screen.getByText("20 / 20")).toBeVisible();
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

test("retains results through a slow prefetch, failure and retry", async () => {
  let fail!: () => void;
  const deferred = new Promise<never>((_, reject) => { fail = () => reject(new Error("offline")); });
  service.nextMatch.mockReset().mockResolvedValueOnce(match("a"))
    .mockReturnValueOnce(deferred).mockResolvedValueOnce(match("b"));
  service.dailyVoteCount.mockResolvedValue(1);
  service.vote.mockReset().mockResolvedValue({ left: 60, total: 5 });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => catalog }));
  render(<App />);
  expect(document.querySelector(".rank .placeholder")).toBeInTheDocument();
  fireEvent.click(await screen.findByLabelText("Vote for a0"));
  const next = await screen.findByText("Next matchup");
  fireEvent.click(next);
  expect(next).toBeDisabled();
  expect(screen.getByText("60%")).toBeVisible();
  expect(service.nextMatch).toHaveBeenCalledTimes(2);
  fail();
  expect(await screen.findByRole("alert")).toHaveTextContent("next matchup");
  expect(screen.getByText("60%")).toBeVisible();
  fireEvent.click(next);
  expect(await screen.findByLabelText("Vote for b0")).toBeEnabled();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(service.vote).toHaveBeenCalledOnce();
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

test("distinguishes a short pool, exhausted votes, rate limits and expired pairs", async () => {
  service.nextMatch.mockReset().mockResolvedValueOnce(null).mockResolvedValueOnce(null)
    .mockRejectedValueOnce({ code: "PT429" }).mockResolvedValueOnce(match("expired"));
  service.hasRankingPool.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  service.dailyVoteCount.mockResolvedValue(1);
  service.vote.mockReset().mockRejectedValueOnce({ message: "Matchup unavailable" });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => catalog }));
  render(<App />);
  expect(await screen.findByText(/More teams are needed/)).toBeVisible();
  fireEvent.click(screen.getByText("Try again"));
  expect(await screen.findByText(/caught up/)).toBeVisible();
  fireEvent.click(screen.getByText("Try again"));
  expect(await screen.findByText(/wait a minute/)).toBeVisible();
  fireEvent.click(screen.getByText("Try again"));
  const card = await screen.findByLabelText("Vote for expired0");
  fireEvent.click(card);
  expect(await screen.findByText(/matchup expired/)).toBeVisible();
  expect(card).toBeDisabled();
  expect(screen.getByText("Next matchup")).toBeEnabled();
});
