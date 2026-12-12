import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import App from "./App";

const saved = { name: "Kanto", team: Array(6).fill(null) };

beforeEach(() => {
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
});
afterEach(() => jest.restoreAllMocks());

test("restores saved teams under Strict Mode and ignores malformed entries", () => {
  const raw = JSON.stringify([null, saved]);
  localStorage.setItem("pokemonTeams", raw);
  render(<React.StrictMode><App /></React.StrictMode>);
  expect(screen.getByRole("option", { name: "Kanto" })).toBeInTheDocument();
  expect(localStorage.getItem("pokemonTeams")).toBe(raw);
});

test("retries a failed request and saves, reloads and deletes a team", async () => {
  const fetchMock = jest.fn()
    .mockResolvedValueOnce({ ok: false, status: 503 })
    .mockResolvedValueOnce({ ok: true, json: async () => ({
      results: [{ name: "pikachu", url: "https://pokeapi.co/api/v2/pokemon/25/" }]
    }) });
  const originalFetch = global.fetch;
  global.fetch = fetchMock;
  try {
    const { unmount } = render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Slot 3, empty" }));
    fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
    fireEvent.click(await screen.findByRole("button", { name: "Pikachu" }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Kanto" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Team" }));
    unmount();
    render(<App />);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "Kanto" } });
    expect(screen.getByRole("button", { name: "Slot 3, Pikachu" })).toBeInTheDocument();
    expect(screen.getByAltText("Pikachu").getAttribute("src")).toMatch(/\/25\.png$/);
    jest.spyOn(window, "confirm").mockReturnValue(true);
    fireEvent.click(screen.getByRole("button", { name: "Delete Kanto" }));
    expect(localStorage.getItem("pokemonTeams")).toBe("[]");
  } finally {
    global.fetch = originalFetch;
  }
});
