import React from "react";
import { beforeEach, expect, test, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import App from "./App";
import { teamLink } from "./services/teamLink";

vi.mock("./services/auth", () => ({ client: null }));

const saved = { name: "Kanto", team: Array(6).fill(null) };

function openTeamMenu() {
  fireEvent.click(within(document.querySelector(".save-menu h2")!).getByRole("button"));
}

test("a shared team with a matching name opens as a separate copy and can be cleared", async () => {
  const original = JSON.stringify([saved]);
  localStorage.setItem("pokemonTeams", original);
  const member = { id: 25, name: "pikachu", imageUrl: "/pikachu.png" };
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
    ok: true, json: async () => [{ ...member, generation: 1, types: ["electric"] }]
  }));
  history.replaceState(null, "", teamLink({
    name: saved.name, team: [member, null, null, null, null, null],
    formation: { name: "Leader", variant: 3 }, scene: 1, avatarSize: 85,
  }));
  try {
    render(<App />);
    expect(await screen.findByLabelText("Slot 1, Pikachu")).toBeVisible();
    expect(screen.getByText("Leader")).toBeVisible();
    expect(await screen.findByRole("button", { name: "Publish team" })).toBeVisible();
    expect(screen.queryByRole("switch", { name: "Shadows" })).toBeNull();
    expect(screen.getByLabelText("Team portrait").style.backgroundImage).toContain("stadium.svg");
    fireEvent.click(screen.getByRole("button", { name: "Save team" }));
    expect(screen.getByLabelText("Team name")).toHaveValue("");
    fireEvent.click(screen.getByLabelText("Cancel"));
    fireEvent.click(screen.getByRole("button", { name: "Build your own team" }));
    expect(screen.getAllByLabelText(/^Slot \d, empty$/)).toHaveLength(6);
    expect(localStorage.getItem("pokemonTeams")).toBe(original);
    expect(location.hash).toBe("");
  } finally {
    history.replaceState(null, "", "/");
  }
});

function chooseTeamAction(name: string) {
  openTeamMenu();
  fireEvent.click(screen.getByRole("button", { name }));
}

function load(value: string) {
  openTeamMenu();
  fireEvent.click(screen.getByRole("button", { name: value, current: false }));
}

beforeEach(() => {
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
});

test("locking keeps the portrait still and shareable until unlocked or another team is loaded", async () => {
  const member = { id: 25, name: "Pikachu", imageUrl: "/pikachu.png", position: { x: 15, y: 25 } };
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
    ok: true, json: async () => [{ ...member, generation: 1, types: ["electric"] }]
  }));
  const raw = JSON.stringify([{ ...saved, team: [member, null, null, null, null, null] }, { ...saved, name: "Blue" }]);
  localStorage.setItem("pokemonTeams", raw);
  render(<App />);
  load("Kanto");
  await screen.findByText("electric");
  fireEvent.click(screen.getByLabelText("Lock team"));
  const portrait = screen.getByLabelText("Team portrait");
  expect(screen.queryByLabelText("Move Pikachu")).toBeNull();
  expect(within(portrait).getByAltText("Pikachu").parentElement).toHaveStyle({ left: "15%", top: "25%" });
  expect(screen.getByLabelText("Change background")).toBeDisabled();
  expect(screen.getByLabelText("Customize trainer")).toBeDisabled();
  expect(screen.getByLabelText("Slot 1, Pikachu")).toBeDisabled();
  expect(screen.getByText("Remove")).toBeDisabled();
  expect(screen.getByText("Saved")).toBeDisabled();
  expect(screen.getByText("Share")).toBeEnabled();
  expect(localStorage.getItem("pokemonTeams")).toBe(raw);
  fireEvent.click(screen.getByLabelText("Unlock team"));
  expect(screen.getByLabelText("Move Pikachu")).toHaveStyle({ left: "15%", top: "25%" });
  expect(screen.getByLabelText("Change background")).toBeEnabled();
  fireEvent.click(screen.getByLabelText("Lock team"));
  load("Blue");
  expect(screen.getByLabelText("Slot 1, empty")).toBeEnabled();
});

test("saves the selected background per team and restores it after a reload", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
    ok: true, json: async () => [{ id: 25, name: "pikachu", generation: 1, types: ["electric"] }]
  }));
  const member = { id: 25, name: "Pikachu", imageUrl: "/pikachu.png", position: { x: 15, y: 25 } };
  const raw = JSON.stringify([{ name: "Kanto", team: [member, null, null, null, null, null] }, { ...saved, name: "Blue" }]);
  localStorage.setItem("pokemonTeams", raw);
  const view = render(<App />);
  load("Kanto");
  await screen.findByText("electric");
  const portrait = screen.getByRole("group", { name: "Team portrait" });
  const change = screen.getByRole("button", { name: "Change background" });
  expect(portrait.style.backgroundImage).toContain("field.svg");
  for (const file of ["stadium.svg", "sakura.svg", "field.svg"]) {
    fireEvent.click(change);
    expect(portrait.style.backgroundImage).toContain(file);
    expect(screen.getByLabelText("Move Pikachu")).toHaveAttribute("data-airborne", "false");
    expect(screen.getByLabelText("Move Pikachu")).toHaveStyle({ left: "15%", top: "25%" });
  }
  expect(localStorage.getItem("pokemonTeams")).toBe(raw);
  fireEvent.click(change);
  fireEvent.click(change);
  fireEvent.click(screen.getByRole("button", { name: "Save team" }));
  expect(JSON.parse(localStorage.getItem("pokemonTeams")!)[0].scene).toBe(2);
  expect(screen.getByRole("button", { name: "Saved" })).toBeDisabled();
  load("Blue");
  expect(portrait.style.backgroundImage).toContain("field.svg");
  view.unmount();
  render(<App />);
  load("Kanto");
  await screen.findByText("electric");
  expect(screen.getByLabelText("Team portrait").style.backgroundImage).toContain("sakura.svg");
  fireEvent.click(screen.getByLabelText("Change background"));
  fireEvent.click(screen.getByRole("button", { name: "Save team" }));
  load("Blue");
  load("Kanto");
  expect(screen.getByLabelText("Team portrait").style.backgroundImage).toContain("field.svg");
});

test("dismisses the save dropdown without saving", () => {
  render(<App />);
  const portrait = screen.getByRole("group", { name: "Team portrait" });

  const trigger = screen.getByRole("button", { name: "Untitled Team", expanded: false });
  fireEvent.click(trigger);
  fireEvent.click(screen.getByText("Rename Team"));
  const input = screen.getByLabelText("Team name");
  expect(input).toHaveFocus();
  fireEvent.change(input, { target: { value: "Draft" } });
  fireEvent.keyDown(input, { key: "Escape" });
  const restored = screen.getByRole("button", { name: "Untitled Team" });
  expect(restored).toHaveFocus();
  expect(screen.queryByLabelText("Team name")).toBeNull();
  fireEvent.click(restored);
  expect(screen.queryByText("Draft")).toBeNull();
  fireEvent.pointerDown(portrait);
  expect(restored).toHaveAttribute("aria-expanded", "false");
  expect(localStorage.getItem("pokemonTeams")).toBeNull();
});

test("renames a saved team without committing roster edits and guards unsaved changes", () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
    ok: true, json: async () => [{ id: 25, name: "pikachu", generation: 1, types: ["electric"] }]
  }));
  const pikachu = { id: 25, name: "Pikachu", imageUrl: "/pikachu.png", position: { x: 15, y: 25 } };
  const original = { name: "Blue", team: [pikachu, null, null, null, null, null] };
  localStorage.setItem("pokemonTeams", JSON.stringify([saved, original]));
  const stored = () => JSON.parse(localStorage.getItem("pokemonTeams")!);
  render(<App />);
  load("Blue");
  fireEvent.click(screen.getByRole("button", { name: "Remove" }));
  chooseTeamAction("Rename Team");
  const input = screen.getByLabelText("Team name") as HTMLInputElement;
  expect(input.value.slice(input.selectionStart!, input.selectionEnd!)).toBe("Blue");
  const rename = (value: string) => {
    fireEvent.change(input, { target: { value } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm rename" }));
  };
  rename("   ");
  expect(screen.getByLabelText("Team name")).toHaveAttribute("aria-invalid", "true");
  expect(screen.getByRole("alert")).toHaveTextContent("Enter a team name");
  rename(" kAnTo ");
  expect(screen.getByLabelText("Team name")).toHaveAttribute("aria-invalid", "true");
  expect(screen.getByRole("alert")).toHaveTextContent("already taken");
  expect(stored()).toEqual([saved, original]);
  rename(" Red ");
  expect(stored()).toMatchObject([saved, { ...original, name: "Red", revision: 1 }]);
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  chooseTeamAction("New Team");
  load("Kanto");
  chooseTeamAction("Delete Team");
  expect(confirm).toHaveBeenCalledTimes(3);
  expect(document.querySelector(".save-menu h2")!).toHaveTextContent("Red");
  expect(stored()).toHaveLength(2);
  chooseTeamAction("Save Team");
  expect(stored()).toMatchObject([saved, { ...saved, name: "Red", revision: 2 }]);
  chooseTeamAction("New Team");
  expect(document.querySelector(".save-menu h2")!).toHaveTextContent("Untitled Team");
  expect(confirm).toHaveBeenCalledTimes(3);
  confirm.mockRestore();
});

test("restores saved teams under Strict Mode and ignores malformed entries", () => {
  const raw = JSON.stringify([null, saved]);
  localStorage.setItem("pokemonTeams", raw);
  render(<React.StrictMode><App /></React.StrictMode>);
  openTeamMenu();
  expect(screen.getByRole("button", { name: "Kanto" })).toBeInTheDocument();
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
  expect(screen.queryByText("Gyarados")).toBeNull();
  expect(screen.queryByRole("status")).toBeNull();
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
  chooseTeamAction("Save Team");
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Kanto" } });
  fireEvent.click(screen.getByRole("button", { name: "Save Team" }));
  expect(screen.getByRole("button", { name: "Kanto", expanded: false })).toHaveFocus();
  unmount();
  render(<App />);
  load("Kanto");
  expect(screen.getByRole("button", { name: "Slot 3, Pikachu" })).toBeInTheDocument();
  const portrait = screen.getByRole("group", { name: "Team portrait" });
  expect(portrait).toHaveTextContent(/^$/);
  expect(portrait.querySelector("img")).toHaveAttribute("src", expect.stringMatching(/\/130\.png$/));
  expect(await within(screen.getByLabelText("Slot 1, Gyarados")).findByText("flying")).toBeVisible();
  vi.spyOn(window, "confirm").mockReturnValue(true);
  chooseTeamAction("Delete Team");
  expect(localStorage.getItem("pokemonTeams")).toBe("[]");
  expect(screen.getAllByLabelText(/^Slot \d, empty$/)).toHaveLength(6);
  expect(screen.getByText("Untitled Team")).toBeVisible();
  expect(screen.queryByLabelText(/^Move /)).toBeNull();
  expect(screen.queryByRole("button", { name: "Share" })).toBeNull();
});

test("deletion selects the next saved team or the previous one at the end", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
    ok: true, json: async () => [{ id: 25, name: "pikachu", generation: 1, types: ["electric"] }]
  }));
  const member = { id: 25, name: "Pikachu", imageUrl: "/pikachu.png" };
  const last = {
    name: "Gold", team: [member, null, null, null, null, null],
    formation: { name: "Leader", variant: 0 }, avatarSize: 80,
  };
  const raw = JSON.stringify([saved, { ...saved, name: "Blue" }, last]);
  localStorage.setItem("pokemonTeams", raw);
  const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValue(true);
  render(<App />);
  load("Blue");
  fireEvent.click(screen.getByRole("button", { name: "Customize trainer" }));
  fireEvent.change(await screen.findByRole("slider"), { target: { value: "75" } });
  fireEvent.click(screen.getByRole("button", { name: "Apply" }));
  chooseTeamAction("Delete Team");
  expect(screen.getByText("Blue")).toBeVisible();
  expect(localStorage.getItem("pokemonTeams")).toBe(raw);
  chooseTeamAction("Delete Team");
  expect(screen.getByText("Gold")).toBeVisible();
  expect(await screen.findByText("electric")).toBeVisible();
  expect(screen.getByLabelText("Slot 1, Pikachu")).toBeVisible();
  expect(screen.getByText("Leader")).toBeVisible();
  expect(parseFloat(screen.getByLabelText("Team portrait").style.getPropertyValue("--avatar-width"))).toBeCloseTo(11.2);
  chooseTeamAction("Delete Team");
  expect(screen.getByText("Kanto")).toBeVisible();
  expect(screen.getAllByLabelText(/^Slot \d, empty$/)).toHaveLength(6);
  expect(JSON.parse(localStorage.getItem("pokemonTeams")!)).toEqual([saved]);
  expect(confirm).toHaveBeenCalledTimes(3);
  confirm.mockRestore();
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
  expect(within(portrait).getByRole("button", { name: "Pick your first Pokémon" })).toBeVisible();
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
  expect(within(portrait).getByRole("button", { name: "Pick your first Pokémon" })).toBeVisible();
  expect(slots.getByLabelText("Slot 3, empty")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Remove" })).toBeDisabled();
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test("starts a team from the portrait and offers sharing and saving after picking", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
    ok: true, json: async () => [{ id: 25, name: "pikachu", generation: 1, types: ["electric"] }]
  }));
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Pick your first Pokémon" }));
  fireEvent.click(await screen.findByRole("button", { name: /Pikachu electric/i }));
  expect(screen.getByRole("button", { name: "Slot 1, Pikachu" })).toBeVisible();
  expect(screen.queryByRole("button", { name: "Download portrait" })).toBeNull();
  expect(screen.getByRole("button", { name: "Share" })).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "Save team" }));
  fireEvent.change(screen.getByLabelText("Team name"), { target: { value: "First team" } });
  fireEvent.click(screen.getByRole("button", { name: "Save Team" }));
  expect(screen.getByRole("button", { name: "Saved" })).toBeDisabled();
  expect(JSON.parse(localStorage.getItem("pokemonTeams")!)[0].name).toBe("First team");
  openTeamMenu();
  expect(screen.getByRole("button", { name: "First team", current: true })).toBeVisible();
});

test("loading a legacy team restores types and clears repeated members without rewriting the save", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
    ok: true, json: async () => [{ id: 25, name: "pikachu", generation: 1, types: ["electric"] }]
  }));
  const pikachu = { id: 25, name: "Pikachu", imageUrl: "/pikachu.png" };
  const raw = JSON.stringify([{ name: "Legacy", team: [pikachu, null, pikachu, null, null, null] }]);
  localStorage.setItem("pokemonTeams", raw);
  render(<App />);
  load("Legacy");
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
  chooseTeamAction("Save Team");
  expect(JSON.parse(localStorage.getItem("pokemonTeams")!)).toHaveLength(1);
  unmount();
  render(<App />);
  load("Original");
  expect(screen.getByLabelText("Move Pikachu")).toHaveStyle({ left: "99%", top: "0%" });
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
  load("Scale");
  await screen.findByText("electric");
  expect(screen.getByLabelText("Move pikachu")).toHaveStyle({ width: "5.2%" });
  expect(screen.getByLabelText("Move snorlax")).toHaveStyle({ width: "27.3%" });
  expect(screen.getByLabelText("Move wailord")).toHaveStyle({ width: "34%" });
});

test("keeps loaded, dragged and keyboard-moved teammates clear of the trainer", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
    ok: true, json: async () => [{ id: 25, name: "pikachu", heightDm: 4, generation: 1, types: ["electric"] }]
  }));
  vi.stubGlobal("ResizeObserver", class {
    constructor(private notify: (entries: { contentRect: { width: number; height: number } }[]) => void) {}
    observe() { this.notify([{ contentRect: { width: 600, height: 350 } }]); }
    disconnect() {}
  });
  const member = { id: 25, name: "Pikachu", imageUrl: "/pikachu.png", position: { x: 49, y: 50 } };
  const raw = JSON.stringify([{ name: "Overlap", avatarSize: 150, team: [member, null, null, null, null, null] }]);
  localStorage.setItem("pokemonTeams", raw);
  try {
    render(<App />);
    load("Overlap");
    await screen.findByText("electric");
    const sprite = screen.getByLabelText("Move Pikachu");
    const left = () => parseFloat(sprite.style.left) / 100 * (600 - 31.2);
    expect(left() + 31.2).toBeCloseTo(268.5);
    fireEvent.keyDown(sprite, { key: "ArrowRight" });
    expect(left() + 31.2).toBeCloseTo(268.5);
    sprite.setPointerCapture = vi.fn();
    Object.defineProperties(sprite.parentElement!, { clientWidth: { value: 600 }, clientHeight: { value: 350 } });
    Object.defineProperties(sprite, { offsetWidth: { value: 31 }, offsetHeight: { value: 31 } });
    fireEvent.pointerDown(sprite, { pointerId: 1, button: 0, clientX: 250, clientY: 175 });
    fireEvent.pointerMove(sprite, { pointerId: 1, clientX: 280, clientY: 175 });
    expect(left() + 31.2).toBeCloseTo(268.5);
    fireEvent.pointerMove(sprite, { pointerId: 1, clientX: 315, clientY: 175 });
    expect(left()).toBeCloseTo(331.5);
    expect(localStorage.getItem("pokemonTeams")).toBe(raw);
  } finally {
    vi.unstubAllGlobals();
  }
});

test("cycles formations, shuffles within Smart and preserves the layout when nudging a member", async () => {
  const entries = [
    { id: 6, name: "charizard", heightDm: 17, generation: 1, types: ["fire", "flying"] },
    { id: 25, name: "pikachu", heightDm: 4, generation: 1, types: ["electric"] },
  ];
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => entries }));
  const team = entries.map(({ id, name }) => ({ id, name, imageUrl: "/mark.svg" }));
  localStorage.setItem("pokemonTeams", JSON.stringify([{ name: "Demo", team: [...team, null, null, null, null] }]));
  const { unmount } = render(<App />);
  load("Demo");
  await screen.findByText("flying");
  const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  const flyer = () => screen.getByLabelText("Move charizard");
  const ground = () => screen.getByLabelText("Move pikachu");
  click("Next formation");
  expect(flyer()).toHaveAttribute("data-airborne", "true");
  expect(flyer()).toHaveStyle({ left: "50%" });
  expect(parseFloat(flyer().style.top)).toBeLessThan(parseFloat(ground().style.top));
  click("Previous formation");
  expect(screen.getByText("Tournament")).toBeVisible();
  click("Next formation");
  const initial = ground().style.left;
  click("Shuffle formation");
  expect(ground().style.left).not.toBe(initial);
  expect(screen.getByText("Smart")).toBeVisible();
  const shuffled = flyer().style.left;
  chooseTeamAction("Save Team");
  unmount();
  render(<App />);
  load("Demo");
  await screen.findByText("flying");
  expect(flyer().style.left).toBe(shuffled);
  fireEvent.keyDown(ground(), { key: "ArrowLeft" });
  expect(screen.getByText("Custom")).toBeVisible();
  expect(flyer().style.left).toBe(shuffled);
  expect(flyer()).toHaveAttribute("data-airborne", "true");
  click("Squad 2 formation");
  expect(screen.getByText("Squad 2")).toBeVisible();
  expect(flyer()).toHaveAttribute("data-airborne", "false");
});

test("resizes the avatar, saves it per team and resets without changing the formation", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
    ok: true, json: async () => [{ id: 25, name: "pikachu", generation: 1, types: ["electric"] }]
  }));
  const member = { id: 25, name: "Pikachu", imageUrl: "/pikachu.png" };
  localStorage.setItem("pokemonTeams", JSON.stringify([
    { name: "Demo", team: [member, null, null, null, null, null] }, saved
  ]));
  render(<App />);
  load("Demo");
  fireEvent.click(screen.getByLabelText("Leader formation"));
  const toggle = screen.getByRole("button", { name: "Customize trainer" });
  const slider = () => screen.getByRole("slider", { name: "Avatar size" });
  const width = () => parseFloat(screen.getByLabelText("Team portrait").style.getPropertyValue("--avatar-width"));
  fireEvent.click(toggle);
  expect(await screen.findByRole("slider", { name: "Avatar size" })).toHaveValue("90");
  expect(slider()).toHaveAttribute("max", "100");
  expect(slider()).toHaveAttribute("step", "1");
  fireEvent.change(slider(), { target: { value: "91" } });
  expect(width()).toBeCloseTo(12.6);
  fireEvent.click(screen.getByRole("button", { name: "Apply" }));
  expect(width()).toBeCloseTo(12.74);
  expect(screen.getByText("Leader")).toBeVisible();
  expect(toggle).toHaveFocus();
  expect(screen.queryByRole("slider")).toBeNull();
  chooseTeamAction("Save Team");
  load("Kanto");
  expect(width()).toBeCloseTo(12.6);
  load("Demo");
  expect(width()).toBeCloseTo(12.74);
  fireEvent.click(toggle);
  fireEvent.change(slider(), { target: { value: "50" } });
  expect(slider()).toHaveValue("50");
  fireEvent.click(screen.getByRole("button", { name: "Reset" }));
  expect(slider()).toHaveValue("90");
  fireEvent.click(screen.getByRole("button", { name: "Apply" }));
  expect(width()).toBeCloseTo(12.6);
  expect(screen.queryByRole("slider")).toBeNull();
});

test("custom trainer edits are staged, saved per team and reversible", async ({ onTestFinished }) => {
  const sample = vi.fn().mockResolvedValueOnce({ sRGBHex: "#42ac91" }).mockResolvedValueOnce({ sRGBHex: "#1374dd" });
  vi.stubGlobal("EyeDropper", class { open = sample; });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  localStorage.setItem("pokemonTeams", JSON.stringify([saved, { ...saved, name: "Blue" }]));
  render(<App />);
  load("Kanto");
  const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  const portrait = within(screen.getByLabelText("Team portrait"));
  expect(portrait.getByLabelText("Shadow trainer")).toBeInTheDocument();
  click("Customize trainer");
  await screen.findByRole("slider", { name: "Avatar size" });
  click("Custom");
  expect(document.querySelector('input[type="color"]')).toBeNull();
  fireEvent.change(screen.getByLabelText("Brightness"), { target: { value: "0" } });
  expect(screen.getByLabelText("Custom trainer").querySelector('path[fill="#000000"]')).toBeInTheDocument();
  click("Cancel");
  expect(portrait.getByLabelText("Shadow trainer")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Kanto" })).not.toHaveAttribute("aria-description");
  click("Customize trainer");
  await screen.findByRole("slider", { name: "Avatar size" });
  click("Custom");
  click("Hat eyedropper");
  await vi.waitFor(() => expect(screen.getByLabelText("Brightness")).toHaveValue("67"));
  fireEvent.click(screen.getByRole("combobox", { name: "Hairstyle" }));
  fireEvent.click(screen.getByRole("option", { name: "Curls" }));
  click("Fit");
  fireEvent.click(screen.getByRole("combobox", { name: "Shirt type" }));
  fireEvent.click(screen.getByRole("option", { name: "Hoodie" }));
  click("Pants");
  click("Pants eyedropper");
  await vi.waitFor(() => expect(screen.getByLabelText("Brightness")).toHaveValue("87"));
  click("Shoes");
  click("Grape");
  click("Apply");
  expect(screen.getByRole("button", { name: "Kanto" })).toHaveAttribute("aria-description", "Unsaved changes");
  chooseTeamAction("Save Team");
  load("Blue");
  expect(portrait.getByLabelText("Shadow trainer")).toBeInTheDocument();
  load("Kanto");
  const sprite = portrait.getByLabelText("Custom trainer");
  for (const color of ["#42ac91", "#1374dd", "#763dcf"]) {
    expect(sprite.querySelector(`path[fill="${color}"]`)).toBeInTheDocument();
  }
  click("Customize trainer");
  await screen.findByRole("slider", { name: "Avatar size" });
  expect(screen.getByRole("combobox", { name: "Hairstyle" })).toHaveTextContent("Curls");
  click("Fit");
  expect(screen.getByRole("combobox", { name: "Shirt type" })).toHaveTextContent("Hoodie");
  click("Presets");
  click("Shadow");
  click("Apply");
  expect(portrait.getByLabelText("Shadow trainer")).toBeInTheDocument();
});

test("named trainer presets survive a reload and can be applied to another team", async () => {
  localStorage.setItem("pokemonTeams", JSON.stringify([saved, { ...saved, name: "Blue" }]));
  const { unmount } = render(<App />);
  const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  load("Kanto");
  click("Customize trainer");
  await screen.findByRole("slider", { name: "Avatar size" });
  expect(screen.getByRole("button", { name: "Shadow" })).toHaveAttribute("aria-pressed", "true");
  click("Custom");
  const hat = screen.getByRole("combobox", { name: "Hat" });
  fireEvent.keyDown(hat, { key: "ArrowDown" });
  fireEvent.keyDown(hat, { key: "Enter" });
  expect(hat).toHaveTextContent("None");
  fireEvent.change(screen.getByRole("slider", { name: "Avatar size" }), { target: { value: "78" } });
  click("Save preset");
  const input = screen.getByLabelText("Save current trainer");
  fireEvent.change(input, { target: { value: "Sunny" } });
  click("Save");
  expect(screen.getByRole("button", { name: "Sunny" })).toHaveAttribute("aria-pressed", "true");
  fireEvent.change(input, { target: { value: " sunny " } });
  click("Save");
  expect(screen.getByRole("alert")).toHaveTextContent("different preset name");
  expect(screen.getAllByRole("button", { name: /^sunny$/i })).toHaveLength(1);
  click("Cancel");
  expect(within(screen.getByLabelText("Team portrait")).getByLabelText("Shadow trainer")).toBeInTheDocument();
  unmount();
  render(<App />);
  load("Blue");
  click("Customize trainer");
  await screen.findByRole("slider", { name: "Avatar size" });
  click("Sunny");
  expect(screen.getByRole("slider", { name: "Avatar size" })).toHaveValue("78");
  click("Custom");
  expect(screen.getByRole("combobox", { name: "Hat" })).toHaveTextContent("None");
  click("Apply");
  expect(screen.getByLabelText("Custom trainer")).toBeInTheDocument();
  click("Customize trainer");
  await screen.findByRole("slider", { name: "Avatar size" });
  click("Presets");
  const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
  click("Delete preset Sunny");
  expect(screen.getByRole("button", { name: "Sunny" })).toBeVisible();
  click("Delete preset Sunny");
  expect(screen.queryByRole("button", { name: "Sunny" })).toBeNull();
  expect(localStorage.getItem("trainerPresets")).toBe("[]");
  confirm.mockRestore();
  click("Cancel");
  expect(screen.getByLabelText("Custom trainer")).toBeInTheDocument();
});
