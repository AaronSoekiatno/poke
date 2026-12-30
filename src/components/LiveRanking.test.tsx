import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import catalog from "../../public/pokemon.json";
import { teamData, teamLink } from "../services/teamLink";
import { starter } from "../services/trainer";
import { Rank } from "./Rank";
import { Profile } from "./Profile";
import { Publish } from "./Publish";

const { rpc, daily } = vi.hoisted(() => ({ rpc: vi.fn(), daily: vi.fn() }));
vi.mock("../services/auth", () => ({
  client: { rpc: (name: string, args: unknown) => name === "has_ranking_pool" ? Promise.resolve({ data: true }) : name === "daily_vote_count" ? daily(args) : rpc(name, args) },
}));
const dex = catalog.slice(0, 12).map(p => ({ ...p, imageUrl: "/local.png" }));
const team = {
  name: "First", team: dex.slice(0, 6), scene: 2, avatarSize: 80,
  formation: { name: "Leader" as const, variant: 1 }, trainer: starter,
};
const first = { id: "a", snapshot: { data: teamData(team) } };
const second = { id: "b", snapshot: { data: teamData({ ...team, name: "Second", team: dex.slice(6) }) } };

test("publishing requires six members and sends the portrait without image URLs", async () => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  rpc.mockReset().mockResolvedValue({ data: "a" });
  const done = vi.fn();
  const view = render(<Publish signedIn={false} snapshot={team} onPublished={done} />);
  fireEvent.click(screen.getByText("Publish team"));
  expect(screen.getByRole("dialog", { name: "Sign in to publish" })).toBeVisible();
  fireEvent.click(screen.getByLabelText("Close sign-in"));
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.click(screen.getByText("Publish team"));
  expect(screen.queryByText("Publish now")).toBeNull();
  expect(rpc).not.toHaveBeenCalled();
  view.rerender(<Publish signedIn snapshot={{...team, team: dex.slice(0, 5)}} onPublished={done} />);
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByText(/Choose six/)).toBeVisible();
  expect(rpc).not.toHaveBeenCalled();
  view.rerender(<Publish signedIn snapshot={team} onPublished={done} />);
  fireEvent.click(screen.getByText("Publish now"));
  await waitFor(() => expect(done).toHaveBeenCalledOnce());
  expect(rpc).toHaveBeenCalledWith("publish_team", { p_data: first.snapshot.data });
  expect(JSON.stringify(rpc.mock.calls)).not.toContain("local.png");
});

test("a duplicate public name keeps the draft open for correction", async () => {
  rpc.mockReset().mockResolvedValueOnce({ error: { code: "23505" } }).mockResolvedValueOnce({ data: "a" });
  const done = vi.fn();
  render(<Publish signedIn snapshot={team} onPublished={done} />);
  fireEvent.click(screen.getByText("Publish team"));
  fireEvent.click(screen.getByText("Publish now"));
  expect(await screen.findByRole("alert")).toHaveTextContent("published team with this name");
  expect(done).not.toHaveBeenCalled();
  const input = screen.getByLabelText("Public team name");
  expect(input).toHaveValue(team.name);
  fireEvent.change(input, { target: { value: "Another team" } });
  expect(screen.queryByRole("alert")).toBeNull();
  fireEvent.click(screen.getByText("Publish now"));
  await waitFor(() => expect(done).toHaveBeenCalledOnce());
});

test("uses server totals in display order and only reveals them after a successful vote", async () => {
  daily.mockReset().mockResolvedValueOnce({ data: 19 }).mockResolvedValue({ data: 20 });
  rpc.mockReset().mockResolvedValueOnce({ data: { id: "match", pair: [second, first] } })
    .mockResolvedValueOnce({ error: { message: "lost response" } })
    .mockResolvedValueOnce({ data: { team_a: "a", votes_a: 3, total: 4 } })
    .mockResolvedValueOnce({ data: null });
  render(<Rank catalog={dex} />);
  const vote = await screen.findByLabelText("Vote for Second");
  expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "19");
  expect(daily).toHaveBeenCalledWith({ p_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
  fireEvent.click(vote);
  expect(screen.queryByText(/Saving vote/)).toBeNull();
  await waitFor(() => expect(vote).toBeEnabled());
  expect(screen.getByRole("alert")).toHaveTextContent("Vote could not be confirmed");
  expect(daily).toHaveBeenCalledOnce();
  expect(screen.getByText("19 / 20")).toBeVisible();
  expect(screen.queryByText("Your choice")).toBeNull();
  expect(screen.queryByText(/%$/)).toBeNull();
  fireEvent.click(vote);
  await screen.findByText("Your choice");
  expect(screen.queryByRole("alert")).toBeNull();
  expect(await screen.findByText("20 / 20")).toBeVisible();
  expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "20");
  expect(rpc).toHaveBeenCalledWith("cast_vote", { p_matchup: "match", p_winner: "b" });
  expect(screen.getByText("25%").closest(".rank-card")).toHaveAttribute("data-picked","true");
  expect(screen.getByText("4 votes in this matchup")).toBeVisible();
  fireEvent.click(screen.getByText("Next matchup"));
  expect(await screen.findByText("Try again")).toBeVisible();
  expect(screen.getByText("20 / 20")).toBeVisible();
});

test("a progress error leaves voting available and a later refresh restores today's count", async () => {
  daily.mockReset().mockResolvedValueOnce({ error: { message: "offline" } }).mockResolvedValue({ data: 3 });
  rpc.mockReset().mockResolvedValue({ data: { id: "match", pair: [first, second] } });
  render(<Rank catalog={dex} />);
  expect(await screen.findByLabelText("Vote for First")).toBeEnabled();
  expect(screen.queryByText("Daily progress unavailable")).toBeNull();
  fireEvent(document, new Event("visibilitychange"));
  expect(await screen.findByText("3 / 20")).toBeVisible();
});

test("Share opens the selected published team's dialog and falls back to manual copying", async () => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  const stats = { global_rank: 1, total: 2, wins: 1, losses: 0 };
  rpc.mockReset().mockResolvedValue({ data: [first, second].map(row => ({ ...row, ...stats })) });
  const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("denied"));
  const original = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  try {
    render(<Profile catalog={dex} customize={vi.fn()} />);
    fireEvent.click((await screen.findAllByRole("button", { name: "Share" }))[1]);
    expect(screen.getByRole("dialog", { name: "Share your team" })).toBeVisible();
    const link = teamLink({ ...team, name: "Second", team: dex.slice(6) });
    const input = screen.getByLabelText<HTMLInputElement>("Team link");
    expect(input).toHaveValue(link);
    const copy = screen.getByText("Copy team link");
    fireEvent.click(copy);
    expect(await screen.findByText("Link copied.")).toBeVisible();
    expect(writeText).toHaveBeenCalledWith(link);
    fireEvent.click(copy);
    expect(await screen.findByText("Copy the selected link manually.")).toBeVisible();
    expect(input.selectionEnd! - input.selectionStart!).toBe(link.length);
  } finally {
    if (original) Object.defineProperty(navigator, "clipboard", original);
    else Reflect.deleteProperty(navigator, "clipboard");
  }
});

test("profile shows the published snapshot, checks confirmation and refreshes after unpublishing", async () => {
  rpc.mockReset().mockResolvedValueOnce({ data: [{ ...first, global_rank: 4, total: 11, wins: 8, losses: 2 }] })
    .mockResolvedValueOnce({ data: null }).mockResolvedValueOnce({ data: [] });
  const confirm = vi.spyOn(window,"confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
  render(<Profile catalog={dex} customize={vi.fn()} />);
  expect(await screen.findByText("#4 / 11")).toBeVisible();
  expect(screen.getByText("80%")).toBeVisible();
  const portrait = screen.getByLabelText("Team portrait");
  const members = portrait.querySelectorAll<HTMLElement>('.member[data-airborne="false"]');
  expect(members).toHaveLength(6);
  // Venusaur has more transparent space below its feet than Bulbasaur.
  const shadowCenter = (member: HTMLElement) => parseFloat(member.style.getPropertyValue("--shadow-center"));
  expect(shadowCenter(members[2])).toBeGreaterThan(shadowCenter(members[0]));
  expect(portrait.style.backgroundImage).toContain("sakura.svg");
  fireEvent.click(screen.getByText("Unpublish"));
  expect(confirm).toHaveBeenCalledOnce();
  expect(rpc).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByText("Unpublish"));
  expect(await screen.findByText(/Publish your first team/)).toBeVisible();
  expect(rpc).toHaveBeenCalledWith("unpublish_team", { p_team: "a" });
});

test("reports only the selected team without voting", async ({ onTestFinished }) => {
  rpc.mockReset().mockResolvedValueOnce({ data: { id: "match", pair: [first, second] } }).mockResolvedValue({ data: null });
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
  onTestFinished(() => confirm.mockRestore());
  render(<Rank catalog={dex} />);
  fireEvent.click(await screen.findByLabelText("Report Second"));
  expect(await screen.findByText("Reported")).toBeDisabled();
  expect(rpc).toHaveBeenLastCalledWith("report_team", { p_matchup: "match", p_team: "b" });
  expect(screen.getByLabelText("Vote for Second")).toBeEnabled();
});
