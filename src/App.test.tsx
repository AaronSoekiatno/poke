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
  expect(screen.getByRole("group", { name: "Team portrait" })).toHaveTextContent(/^$/);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Kanto" } });
  fireEvent.click(screen.getByRole("button", { name: "Save Team" }));
  unmount();
  render(<App />);
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "Kanto" } });
  expect(screen.getByRole("button", { name: "Slot 3, Pikachu" })).toBeInTheDocument();
  const portrait = screen.getByRole("group", { name: "Team portrait" });
  expect(portrait).toHaveTextContent(/^$/);
  expect(portrait.querySelector("img")).toHaveAttribute("src", expect.stringMatching(/\/130\.png$/));
  expect(await within(screen.getByLabelText("Slot 1, Gyarados")).findByText("flying")).toBeVisible();
  vi.spyOn(window, "confirm").mockReturnValue(true);
  fireEvent.click(screen.getByRole("button", { name: "Delete Kanto" }));
  expect(localStorage.getItem("pokemonTeams")).toBe("[]");
});

test("navigates the six device slots and mirrors edits in the portrait", async () => {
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
  expect(within(portrait).getByLabelText("Move Bulbasaur")).toBeVisible();
  expect(slots.getByLabelText("Slot 3, Bulbasaur")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Replace" }));
  fireEvent.click(screen.getByRole("button", { name: /Pikachu electric/i }));
  expect(within(portrait).getByLabelText("Move Pikachu")).toBeVisible();
  expect(slots.getByLabelText("Slot 3, Pikachu")).toHaveTextContent(/^Pikachuelectric$/);
  fireEvent.click(screen.getByRole("button", { name: "Remove" }));
  expect(portrait).toBeEmptyDOMElement();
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

test("drags within the portrait, nudges with keys and restores saved positions", () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
    ok: true, json: async () => [{ id: 25, name: "pikachu", generation: 1, types: ["electric"] }]
  }));
  const pikachu = { id: 25, name: "Pikachu", imageUrl: "/pikachu.png" };
  localStorage.setItem("pokemonTeams", JSON.stringify([
    { name: "Original", team: [pikachu, null, null, null, null, null] }
  ]));
  const { unmount } = render(<App />);
  const load = (value: string) => fireEvent.change(screen.getByLabelText("Load a saved team"), { target: { value } });
  load("Original");
  const sprite = screen.getByLabelText("Move Pikachu");
  sprite.setPointerCapture = vi.fn();
  Object.defineProperties(sprite.parentElement!, { clientWidth: { value: 600 }, clientHeight: { value: 350 } });
  Object.defineProperties(sprite, { offsetWidth: { value: 100 }, offsetHeight: { value: 100 } });
  fireEvent.pointerDown(sprite, { pointerId: 1, button: 0, clientX: 30, clientY: 200 });
  fireEvent.pointerMove(sprite, { pointerId: 1, clientX: 280, clientY: 100 });
  expect(sprite).toHaveStyle({ left: "50%", top: "28%" });
  fireEvent.pointerMove(sprite, { pointerId: 1, clientX: 900, clientY: 0 });
  expect(sprite).toHaveStyle({ left: "100%", top: "0%" });
  fireEvent.lostPointerCapture(sprite, { pointerId: 1 });
  fireEvent.keyDown(sprite, { key: "ArrowLeft" });
  fireEvent.change(screen.getByLabelText("Team name"), { target: { value: "Moved" } });
  fireEvent.click(screen.getByRole("button", { name: "Save Team" }));
  unmount();
  render(<App />);
  load("Moved");
  expect(screen.getByLabelText("Move Pikachu")).toHaveStyle({ left: "99%", top: "0%" });
  load("Original");
  expect(screen.getByLabelText("Move Pikachu")).toHaveStyle({ left: "0%", top: "68%" });
});

test("sizes saved teammates using catalog heights, including legacy saves", async () => {
  const entries = [
    { id: 25, name: "pikachu", heightDm: 4, generation: 1, types: ["electric"] },
    { id: 143, name: "snorlax", heightDm: 21, generation: 1, types: ["normal"] },
    { id: 321, name: "wailord", heightDm: 145, generation: 3, types: ["water"] }
  ];
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => entries }));
  const members = entries.map(({ id, name }) => ({ id, name, imageUrl: "/" + id + ".png" }));
  localStorage.setItem("pokemonTeams", JSON.stringify([
    { name: "Scale", team: [...members, null, null, null] }
  ]));
  render(<App />);
  fireEvent.change(screen.getByLabelText("Load a saved team"), { target: { value: "Scale" } });
  await screen.findByText("electric");
  expect(screen.getByLabelText("Move pikachu")).toHaveStyle({ width: "5.2%" });
  expect(screen.getByLabelText("Move snorlax")).toHaveStyle({ width: "27.3%" });
  expect(screen.getByLabelText("Move wailord")).toHaveStyle({ width: "34%" });
});
