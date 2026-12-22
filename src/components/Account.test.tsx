import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import App from "../App";
import catalog from "../../public/pokemon.json";

const auth = vi.hoisted(() => ({
  onAuthStateChange: vi.fn((cb) => {
    cb("INITIAL_SESSION", null);
    return { data: { subscription: { unsubscribe: vi.fn() } } };
  }),
  getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
  signInAnonymously: vi.fn().mockResolvedValue({ error: null }),
  signOut: vi.fn().mockResolvedValue({ error: null }),
}));
vi.hoisted(() => {
  vi.stubEnv("VITE_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_example");
});
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({
  auth, rpc: async (method: string) => ({ data: method === "daily_vote_count" ? 0 : null }),
}) }));

test("guests only see Customize and Rank and can retry a failed voting session", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => catalog }));
  auth.signInAnonymously.mockRejectedValueOnce(new Error("offline")).mockImplementationOnce(async () => {
    const [notify] = auth.onAuthStateChange.mock.lastCall!;
    notify("SIGNED_IN", { user: { id: "guest", is_anonymous: true } });
    return { error: null };
  });
  render(<App />);
  const nav = within(screen.getByRole("navigation", { name: "Main navigation" }));
  const tabs = () => nav.getAllByRole("button").map(button => button.textContent);
  expect(tabs()).toEqual(["Customize", "Rank"]);
  expect(auth.getSession).not.toHaveBeenCalled();
  fireEvent.click(nav.getByText("Rank"));
  fireEvent.click(await nav.findByText("Retry"));
  expect(await screen.findByText(/No more matchups/)).toBeVisible();
  expect(auth.signInAnonymously).toHaveBeenCalledTimes(2);
  expect(tabs()).toEqual(["Customize", "Rank"]);
});

test("an existing registered session can sign out from Profile and return to Customize", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => catalog }));
  auth.onAuthStateChange.mockImplementationOnce(notify => {
    notify("INITIAL_SESSION", { user: { id: "trainer", is_anonymous: false } });
    auth.signOut.mockImplementationOnce(async () => {
      notify("SIGNED_OUT", null);
      return { error: null };
    });
    return { data: { subscription: { unsubscribe: vi.fn() } } };
  });
  render(<App />);
  fireEvent.click(screen.getByText("Profile"));
  expect(await screen.findByText("My published teams")).toBeVisible();
  fireEvent.click(screen.getByText("Sign out"));
  await waitFor(() => expect(screen.getByText("Customize")).toHaveAttribute("aria-current", "page"));
  expect(screen.queryByText("Profile")).toBeNull();
  expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
});
