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
  vi.mocked(ranking.dailyVoteCount).mockResolvedValueOnce(10).mockResolvedValue(11);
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
  expect(screen.getByText("10 / 10")).toBeVisible();
  expect(document.querySelector(".goal-dialog")).toBeNull();
  fireEvent.click(left);
  await screen.findByText("Your choice");
  await waitFor(() => expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuetext", "11 votes today, goal 10"));
  expect(document.querySelector(".goal-dialog")).toBeNull();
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
  expect(screen.queryByText("Next matchup")).toBeNull();
  expect(await screen.findByLabelText("Vote for c0", {}, { timeout: 3500 })).toBeEnabled();
  expect(screen.queryByText(/%$/)).toBeNull();
});

test("the next pair appears two seconds from selection, including confirmation time", async () => {
  service.nextMatch.mockReset().mockResolvedValueOnce(match("a")).mockResolvedValueOnce(match("b"));
  service.dailyVoteCount.mockReset().mockResolvedValue(1);
  let confirm!: () => void;
  service.vote.mockReset().mockReturnValueOnce(new Promise(resolve => {
    confirm = () => resolve({ left: 60, total: 5 });
  }));
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => catalog }));
  render(<App />);
  const first = await screen.findByLabelText("Vote for a0");
  vi.useFakeTimers();
  try {
    fireEvent.click(first);
    await act(() => vi.advanceTimersByTimeAsync(400));
    await act(async () => confirm());
    expect(screen.getByText("60%")).toBeVisible();
    expect(screen.queryByText("Next matchup")).toBeNull();
    expect(screen.queryByText("Skip")).toBeNull();
    await act(() => vi.advanceTimersByTimeAsync(1599));
    expect(first).toBeDisabled();
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(screen.getByLabelText("Vote for b0")).toBeEnabled();
    await act(() => vi.advanceTimersByTimeAsync(3000));
    expect(service.nextMatch).toHaveBeenCalledTimes(2);
    expect(service.vote).toHaveBeenCalledOnce();
  } finally {
    vi.useRealTimers();
  }
});

test("the tenth confirmed vote offers a return to the draft and lets the voter continue", async () => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  service.nextMatch.mockReset().mockResolvedValueOnce(match("a")).mockResolvedValueOnce(match("b"))
    .mockResolvedValueOnce(match("c"));
  service.dailyVoteCount.mockReset().mockResolvedValueOnce(9).mockResolvedValueOnce(10).mockResolvedValue(11);
  service.vote.mockReset().mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ left: 60, total: 5 });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => catalog }));
  localStorage.setItem("pokemonDraft.v1", JSON.stringify({
    source: "", name: "Draft", scene: 0, avatarSize: 90, formation: null,
    team: [{ id: 25, name: "Pikachu", imageUrl: "/pikachu.png" }, null, null, null, null, null],
  }));
  render(<App />);
  const card = await screen.findByLabelText("Vote for a0");
  fireEvent.click(card);
  await screen.findByRole("alert");
  expect(document.querySelector(".goal-dialog")).toBeNull();
  fireEvent.click(card);
  await screen.findByText("10 / 10");
  expect(screen.getByText("60%")).toBeVisible();
  const dialog = await screen.findByRole("dialog", { name: "Your champion!" }, { timeout: 2500 });
  expect(dialog).toHaveTextContent("Build my team");
  expect(dialog).toHaveTextContent("10 matchups today");
  expect(dialog.querySelector("figcaption")).toHaveTextContent("a0");
  expect(dialog.querySelectorAll("[data-thumbnail]")).toHaveLength(6);
  expect(dialog).not.toHaveTextContent(/account|publish/i);
  fireEvent.click(screen.getByText("Keep voting"));
  expect(await screen.findByLabelText("Vote for b0", {}, { timeout: 3000 })).toBeEnabled();
  fireEvent.click(screen.getByLabelText("Vote for b0"));
  await waitFor(() => expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuetext", "11 votes today, goal 10"));
  expect(document.querySelector(".goal-dialog")).toBeNull();
  expect(screen.getByLabelText("Slot 1, Pikachu")).toBeInTheDocument();
  localStorage.removeItem("pokemonDraft.v1");
});

test("a delayed daily count still prompts after advancing without skipping the new matchup", async () => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  let confirm!: (value: number) => void;
  const pending = new Promise<number>(resolve => { confirm = resolve; });
  service.dailyVoteCount.mockReset().mockResolvedValueOnce(9).mockReturnValueOnce(pending);
  service.nextMatch.mockReset().mockResolvedValueOnce(match("first")).mockResolvedValueOnce(match("next"));
  service.vote.mockReset().mockResolvedValue({ left: 60, total: 5 });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => catalog }));
  render(<App />);
  fireEvent.click(await screen.findByLabelText("Vote for first6"));
  await screen.findByLabelText("Vote for next0", {}, { timeout: 3500 });
  await act(async () => confirm(10));
  const dialog = await screen.findByRole("dialog", { name: "Your champion!" }, { timeout: 2500 });
  // The voter chose the right team even though it lost the aggregate vote.
  expect(dialog.querySelector("figcaption")).toHaveTextContent("first6");
  expect(dialog.querySelector("[data-thumbnail]")).toHaveAttribute("data-thumbnail", "7");
  fireEvent.click(screen.getByText("Keep voting"));
  expect(screen.getByLabelText("Vote for next0")).toBeEnabled();
  expect(service.nextMatch).toHaveBeenCalledTimes(2);
});

test("a visibility refresh syncs the daily goal without prompting or replaying a previous vote", async () => {
  const onGoal = vi.fn();
  service.dailyVoteCount.mockReset().mockResolvedValueOnce(9).mockResolvedValue(10);
  const hook = renderHook(({ id }) => useDailyVotes(id, onGoal), { initialProps: { id: "vote-9" } });
  await waitFor(() => expect(hook.result.current).toBe(9));
  fireEvent(document, new Event("visibilitychange"));
  await waitFor(() => expect(hook.result.current).toBe(10));
  hook.rerender({ id: "vote-10" });
  await act(async () => {});
  expect(onGoal).not.toHaveBeenCalled();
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
  await waitFor(() => expect(document.querySelector(".rank-pair")).toHaveAttribute("aria-busy", "true"), { timeout: 3500 });
  expect(screen.getByText("60%")).toBeVisible();
  expect(service.nextMatch).toHaveBeenCalledTimes(2);
  fail();
  expect(await screen.findByRole("alert")).toHaveTextContent("next matchup");
  expect(screen.getByText("60%")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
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
  expect(screen.getByText("Skip")).toBeEnabled();
});
