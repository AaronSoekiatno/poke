import { expect, test, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { PokemonPickerModal } from "./PokemonPickerModal";

test("windows the catalog, resets scroll on search and selects the full artwork", () => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
  const list = Array.from({ length: 1025 }, (_, index) => ({
    id: index + 1, name: `Entry ${index + 1}`, imageUrl: `/original/${index + 1}.png`,
    generation: 1, types: ["grass"], heightDm: 5,
  }));
  const onPick = vi.fn();
  const { container } = render(<PokemonPickerModal list={list} failed={false}
    onRetry={vi.fn()} onClose={vi.fn()} onPick={onPick} blockedIds={new Set([1024])} />);
  const grid = container.querySelector<HTMLElement>(".pokemon-choices")!;
  expect(within(grid).getAllByRole("button").length).toBeLessThan(10);
  expect(screen.getByText("Entry 1")).toBeVisible();
  expect(grid.querySelector("img")).toBeNull();
  expect(screen.queryByText("Entry 1025")).toBeNull();

  const rowHeight = parseFloat((grid.firstElementChild as HTMLElement).style.height) / Math.ceil(list.length / 2);
  fireEvent.scroll(grid, { target: { scrollTop: 511 * rowHeight } });
  expect(screen.queryByText("Entry 1")).toBeNull();
  expect(screen.getByLabelText("Entry 1024 grass")).toBeDisabled();
  expect(screen.getByText("Entry 1025")).toBeVisible();

  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "#26" } });
  const match = screen.getByLabelText("Entry 26 grass");
  const art = match.querySelector<HTMLElement>(".choice-art")!;
  expect(art.style.backgroundImage).toContain("/thumbnails/v1/1.webp");
  expect(art.style.backgroundPosition).toBe("0% 0%");
  fireEvent.click(match);
  expect(onPick).toHaveBeenCalledWith(list[25]);
});
