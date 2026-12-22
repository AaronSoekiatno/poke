import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import catalog from "../../public/pokemon.json";
import App from "../App";
import { demoRounds } from "../services/demoRanking";
import * as audio from "../services/handheldAudio";

vi.mock("../services/auth", () => ({ client: null }));
vi.mock("./Account", () => ({ Account: () => null }));

test("all fifteen pairs are distinct, with no consecutive repeats", () => {
  const rounds = demoRounds(catalog.map(p => ({ ...p, imageUrl: "" })));
  const pairs = rounds.map(r => r.pair.map(t => t.name));
  expect(new Set(pairs.map(pair => [...pair].sort().join("|"))).size).toBe(15);
  pairs.forEach((pair, i) => {
    expect(new Set(pair).size).toBe(2);
    expect(pair.every(name => !pairs[i - 1]?.includes(name))).toBe(true);
  });
});

test("skip, reveal one result with sound, and preserve both views across tabs", async () => {
  const sound = vi.spyOn(audio, "playHandheld");
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => catalog }));
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Change background" }));
  fireEvent.click(screen.getByText("Rank"));
  const [first] = await screen.findAllByRole("button", { name: /^Vote for/ });
  expect(screen.queryByText(/%$/)).toBeNull();
  fireEvent.click(screen.getByText("Skip"));
  expect(first).not.toBeInTheDocument();
  expect(sound).not.toHaveBeenCalledWith("vote");
  const [left, right] = screen.getAllByRole("button", { name: /^Vote for/ });
  fireEvent.click(left);
  await screen.findByText("Your choice");
  expect(sound).toHaveBeenCalledWith("vote");
  expect(right).toBeDisabled();
  expect(screen.getAllByText(/^\d+%$/).reduce((sum, el) => sum + parseInt(el.textContent!), 0)).toBe(100);
  fireEvent.click(screen.getByText("Customize"));
  expect(screen.getByText("Tournament stadium")).toBeVisible();
  fireEvent.click(screen.getByText("Rank"));
  expect(screen.getByText("Your choice")).toBeVisible();
  fireEvent.click(screen.getByText("Next matchup"));
  expect(screen.queryByText(/%$/)).toBeNull();
});
