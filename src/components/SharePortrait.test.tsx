import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { SharePortrait } from "./SharePortrait";

const file = new File(["portrait"], "team.png", { type: "image/png" });
const renderFile = async () => file;

beforeEach(() => {
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
});

test("canceling native share or failing to copy keeps the free share available", async () => {
  const share = vi.fn().mockRejectedValueOnce(new DOMException("Canceled", "AbortError")).mockResolvedValue(undefined);
  const write = vi.fn().mockRejectedValueOnce(new Error("denied"));
  vi.stubGlobal("navigator", { share, canShare: () => true, clipboard: { write } });
  vi.stubGlobal("ClipboardItem", class {});
  const onLimit = vi.fn();
  const view = render(<SharePortrait renderFile={renderFile} onLimit={onLimit} />);
  fireEvent.click(screen.getByText("Share"));
  const dialog = within(screen.getByRole("dialog"));
  const send = await dialog.findByText("Share");
  await act(async () => { fireEvent.click(send); });
  fireEvent.click(dialog.getByText("Copy"));
  expect(await dialog.findByRole("status")).toHaveTextContent(/couldn’t copy/i);
  await act(async () => { fireEvent.click(send); });
  expect(share).toHaveBeenCalledTimes(2);
  expect(share).toHaveBeenCalledWith({ files: [file] });
  expect(onLimit).not.toHaveBeenCalled();
  fireEvent.click(dialog.getByText("Copy"));
  expect(onLimit).toHaveBeenCalledOnce();
  expect(write).toHaveBeenCalledOnce();
  view.unmount();

  render(<SharePortrait renderFile={renderFile} onLimit={onLimit} />);
  fireEvent.click(screen.getByText("Share"));
  expect(onLimit).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("a guest copy uses the free share while account holders can keep sharing", async () => {
  const write = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { write } });
  vi.stubGlobal("ClipboardItem", class {});
  const onLimit = vi.fn();
  const view = render(<SharePortrait renderFile={renderFile} onLimit={onLimit} />);
  fireEvent.click(screen.getByText("Share"));
  fireEvent.click(await screen.findByText("Copy"));
  await screen.findByText("Graphic copied.");
  fireEvent.click(screen.getByText("Copy"));
  expect(onLimit).toHaveBeenCalledOnce();
  expect(write).toHaveBeenCalledOnce();
  view.unmount();

  render(<SharePortrait renderFile={renderFile} resume />);
  const copy = await screen.findByText("Copy");
  await act(async () => { fireEvent.click(copy); });
  await act(async () => { fireEvent.click(copy); });
  expect(write).toHaveBeenCalledTimes(3);
});
