import React from "react";
import { beforeEach, expect, test, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import App from "./App";

const saved = { name: "Kanto", team: Array(6).fill(null) };

beforeEach(() => {
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
});

test("restores saved teams under Strict Mode and ignores malformed entries", () => {
  const raw = JSON.stringify([null, saved]);
  localStorage.setItem("pokemonTeams", raw);
  render(<React.StrictMode><App /></React.StrictMode>);
  expect(screen.getByRole("option", { name: "Kanto" })).toBeInTheDocument();
  expect(localStorage.getItem("pokemonTeams")).toBe(raw);
});

test("retries a failed request and saves, reloads and deletes a team", async () => {
  const fetchMock = vi.fn()
    .mockResolvedValueOnce({ ok: false, status: 503 })
    .mockResolvedValue({ ok: true, json: async () => [
      { id: 25, name: "pikachu", generation: 1, types: ["electric"] },
      { id: 130, name: "gyarados", generation: 1, types: ["water", "flying"] },
      { id: 912, name: "quaxly", generation: 9, types: ["water"] }
    ] });
  vi.stubGlobal("fetch", fetchMock);
  const { unmount } = render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Slot 3, empty" }));
  fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
  const type = await screen.findByLabelText("Type");
  const generation = screen.getByLabelText("Generation");
  const search = screen.getByRole("searchbox");
  fireEvent.click(type);
  fireEvent.click(screen.getByRole("option", { name: "Water" }));
  expect(screen.queryByRole("button", { name: /Pikachu/i })).toBeNull();
  expect(screen.getByText("Quaxly")).toBeInTheDocument();
  fireEvent.click(generation);
  fireEvent.click(screen.getByRole("option", { name: "Kanto (Gen 1)" }));
  expect(screen.queryByText("Quaxly")).toBeNull();
  expect(screen.getByText("Gyarados")).toBeInTheDocument();
  fireEvent.change(search, { target: { value: "#025" } });
  expect(screen.getByRole("status")).toHaveTextContent("No Pokémon");
  fireEvent.click(type);
  fireEvent.keyDown(type, { key: "Home" });
  fireEvent.keyDown(type, { key: "Enter" });
  fireEvent.click(screen.getByRole("button", { name: /Pikachu electric/i }));
  expect(screen.getByRole("button", { name: "Already on team" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Slot 1, empty" }));
  expect(screen.getByRole("button", { name: /Pikachu electric/i })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: /Gyarados water flying/i }));
  expect(screen.getByText("water")).toBeInTheDocument();
  expect(screen.getByText("flying")).toBeInTheDocument();
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Kanto" } });
  fireEvent.click(screen.getByRole("button", { name: "Save Team" }));
  unmount();
  render(<App />);
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "Kanto" } });
  expect(screen.getByRole("button", { name: "Slot 3, Pikachu" })).toBeInTheDocument();
  expect(screen.getByAltText("Gyarados").getAttribute("src")).toMatch(/\/130\.png$/);
  expect(await screen.findByText("flying")).toBeInTheDocument();
  vi.spyOn(window, "confirm").mockReturnValue(true);
  fireEvent.click(screen.getByRole("button", { name: "Delete Kanto" }));
  expect(localStorage.getItem("pokemonTeams")).toBe("[]");
});

test("shares the catalog between navigation and the picker, including wraparound", async () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => [
      { id: 1, name: "bulbasaur", generation: 1, types: ["grass", "poison"] },
      { id: 25, name: "pikachu", generation: 1, types: ["electric"] }
    ]
  });
  vi.stubGlobal("fetch", fetchMock);
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Next Pokémon" }));
  expect(await screen.findByAltText("Bulbasaur")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Browse Pokémon" }));
  fireEvent.click(screen.getByRole("button", { name: /Pikachu electric/i }));
  expect(screen.getByAltText("Pikachu")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Slot 1, empty" })).toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test("loading a legacy team clears repeated members without rewriting the save", () => {
  const pikachu = { id: 25, name: "Pikachu", imageUrl: "/pikachu.png" };
  const raw = JSON.stringify([{ name: "Legacy", team: [pikachu, null, pikachu, null, null, null] }]);
  localStorage.setItem("pokemonTeams", raw);
  render(<App />);
  fireEvent.change(screen.getByLabelText("Load a saved team"), { target: { value: "Legacy" } });
  expect(screen.getByLabelText("Slot 1, Pikachu")).toBeInTheDocument();
  expect(screen.getByLabelText("Slot 3, empty")).toBeInTheDocument();
  expect(localStorage.getItem("pokemonTeams")).toBe(raw);
});
