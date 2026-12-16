import React from "react";
import { beforeEach, expect, test, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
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
  expect(screen.getByRole("button", { name: "Slot 3, Pikachu" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Slot 1, empty" }));
  expect(screen.getByRole("button", { name: /Pikachu electric/i })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: /Gyarados water flying/i }));
  expect(screen.getByLabelText("Slot 1, Gyarados")).toHaveTextContent("Gyaradoswaterflying");
  expect(screen.getByLabelText("Slot 3, Pikachu")).toHaveTextContent("Pikachuelectric");
  expect(screen.getByRole("group", { name: "Team portrait" })).toHaveTextContent("GyaradosPikachu");
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Kanto" } });
  fireEvent.click(screen.getByRole("button", { name: "Save Team" }));
  unmount();
  render(<App />);
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "Kanto" } });
  expect(screen.getByRole("button", { name: "Slot 3, Pikachu" })).toBeInTheDocument();
  const portrait = screen.getByRole("group", { name: "Team portrait" });
  expect(portrait).toHaveTextContent("GyaradosPikachu");
  expect(portrait.querySelector("img")).toHaveAttribute("src", expect.stringMatching(/\/130\.png$/));
  expect(await within(screen.getByLabelText("Slot 1, Gyarados")).findByText("flying")).toBeVisible();
  vi.spyOn(window, "confirm").mockReturnValue(true);
  fireEvent.click(screen.getByRole("button", { name: "Delete Kanto" }));
  expect(localStorage.getItem("pokemonTeams")).toBe("[]");
});

test("navigates the six device slots and mirrors edits in the display-only portrait", async () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => [
      { id: 1, name: "bulbasaur", generation: 1, types: ["grass", "poison"] },
      { id: 25, name: "pikachu", generation: 1, types: ["electric"] }
    ]
  });
  vi.stubGlobal("fetch", fetchMock);
  render(<App />);
  const portrait = screen.getByRole("group", { name: "Team portrait" });
  const slots = within(screen.getByRole("group", { name: "Team slots" }));
  expect(slots.getAllByRole("button")).toHaveLength(6);
  expect(within(portrait).queryByRole("button")).toBeNull();
  expect(portrait).toHaveTextContent(/^$/);
  const above = screen.getByLabelText("Slot above");
  const below = screen.getByLabelText("Slot below");
  const left = screen.getByLabelText("Previous slot");
  const right = screen.getByLabelText("Next slot");
  expect(above).toBeDisabled();
  expect(left).toBeDisabled();
  fireEvent.click(below);
  expect(below).toBeDisabled();
  expect(left).toBeDisabled();
  fireEvent.click(below);
  expect(slots.getByLabelText("Slot 4, empty")).toHaveAttribute("aria-current", "true");
  fireEvent.click(right);
  fireEvent.click(right);
  expect(right).toBeDisabled();
  expect(below).toBeDisabled();
  fireEvent.click(above);
  expect(right).toBeDisabled();
  expect(above).toBeDisabled();
  expect(fetchMock).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "+ Add Pokémon" }));
  fireEvent.click(await screen.findByRole("button", { name: /Bulbasaur grass poison/i }));
  expect(portrait.children[2]).toHaveTextContent("Bulbasaur");
  expect(slots.getByLabelText("Slot 3, Bulbasaur")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Replace" }));
  fireEvent.click(screen.getByRole("button", { name: /Pikachu electric/i }));
  expect(portrait).toHaveTextContent(/^Pikachu$/);
  expect(slots.getByLabelText("Slot 3, Pikachu")).toHaveTextContent(/^Pikachuelectric$/);
  fireEvent.click(screen.getByRole("button", { name: "Remove" }));
  expect(portrait).toHaveTextContent(/^$/);
  expect(slots.getByLabelText("Slot 3, empty")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Remove" })).toBeDisabled();
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test("loading a legacy team restores types and clears repeated members without rewriting the save", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
    ok: true, json: async () => [{ id: 25, name: "pikachu", generation: 1, types: ["electric"] }]
  }));
  const pikachu = { id: 25, name: "Pikachu", imageUrl: "/pikachu.png" };
  const raw = JSON.stringify([{ name: "Legacy", team: [pikachu, null, pikachu, null, null, null] }]);
  localStorage.setItem("pokemonTeams", raw);
  render(<App />);
  fireEvent.change(screen.getByLabelText("Load a saved team"), { target: { value: "Legacy" } });
  expect(await within(screen.getByLabelText("Slot 1, Pikachu")).findByText("electric")).toBeVisible();
  expect(screen.getByLabelText("Slot 3, empty")).toBeInTheDocument();
  expect(localStorage.getItem("pokemonTeams")).toBe(raw);
});
