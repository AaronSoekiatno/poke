import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { Account } from "./Account";

const auth = vi.hoisted(() => ({
  onAuthStateChange: vi.fn((cb) => {
    cb("INITIAL_SESSION", null);
    return { data: { subscription: { unsubscribe: vi.fn() } } };
  }),
  getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
  signInAnonymously: vi.fn().mockResolvedValue({ error: null }),
  signInWithOAuth: vi.fn().mockResolvedValue({ error: null }),
  signOut: vi.fn().mockResolvedValue({ error: null }),
}));
vi.hoisted(() => {
  vi.stubEnv("VITE_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_example");
});
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ auth }) }));

test("only starts guest auth on Rank and checks before leaving a dirty builder", async () => {
  const view = render(<Account ranking={false} dirty />);
  expect(auth.getSession).not.toHaveBeenCalled();
  view.rerender(<Account ranking dirty />);
  await waitFor(() => expect(auth.signInAnonymously).toHaveBeenCalledOnce());
  const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
  fireEvent.click(screen.getByText("Sign in with Google"));
  expect(confirm).toHaveBeenCalledOnce();
  expect(auth.signInWithOAuth).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Sign in with Google"));
  expect(auth.signInWithOAuth).toHaveBeenCalledWith(expect.objectContaining({ provider: "google" }));
});
