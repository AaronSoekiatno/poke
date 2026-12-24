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
  signUp: vi.fn(),
  signInWithPassword: vi.fn(),
  signOut: vi.fn().mockResolvedValue({ error: null }),
}));
vi.hoisted(() => {
  vi.stubEnv("VITE_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_example");
});
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({
  auth, rpc: async (method: string) => ({ data: method === "daily_vote_count" ? 0 : null }),
}) }));

test("guests see Profile and can retry a failed voting session", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => catalog }));
  auth.signInAnonymously.mockRejectedValueOnce(new Error("offline")).mockImplementationOnce(async () => {
    const [notify] = auth.onAuthStateChange.mock.lastCall!;
    notify("SIGNED_IN", { user: { id: "guest", is_anonymous: true } });
    return { error: null };
  });
  render(<App />);
  const nav = within(screen.getByRole("navigation", { name: "Main navigation" }));
  const tabs = () => nav.getAllByRole("button").map(button => button.textContent);
  expect(tabs()).toEqual(["Rank", "Customize", "Profile"]);
  expect(nav.getByText("Rank")).toHaveAttribute("aria-current", "page");
  fireEvent.click(await nav.findByText("Retry"));
  expect(await screen.findByText("Try again")).toBeVisible();
  expect(auth.signInAnonymously).toHaveBeenCalledTimes(2);
  expect(tabs()).toEqual(["Rank", "Customize", "Profile"]);
});

test("email registration waits for confirmation and password sign-in opens Profile", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => catalog }));
  auth.signUp.mockResolvedValueOnce({ data: { session: null }, error: null });
  auth.signInWithPassword.mockResolvedValueOnce({ error: { code: "email_not_confirmed" } })
    .mockImplementationOnce(async () => {
      const [notify] = auth.onAuthStateChange.mock.lastCall!;
      notify("SIGNED_IN", { user: { id: "trainer", email: "trainer@example.com", is_anonymous: false } });
      return { data: { session: {} }, error: null };
    });
  render(<App />);
  fireEvent.click(screen.getByText("Profile"));
  expect(screen.queryByText(/Loading profile/)).toBeNull();
  fireEvent.click(await screen.findByText("Create account"));
  function fill() {
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "trainer@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "test-password" } });
  }
  fill();
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
  expect(await screen.findByText("Sign in")).toBeEnabled();
  expect(screen.getByText(/Check your inbox/)).toBeVisible();
  expect(screen.queryByRole("status")).toBeNull();
  expect(auth.signUp).toHaveBeenCalledWith(expect.objectContaining({ email: "trainer@example.com" }));
  fill();
  fireEvent.click(screen.getByText("Sign in"));
  await waitFor(() => expect(screen.getByText("Sign in")).toBeEnabled());
  expect(screen.getByRole("alert")).toHaveTextContent("Confirm your email");
  expect(screen.getByLabelText("Email")).toHaveValue("trainer@example.com");
  expect(screen.queryByText("My published teams")).toBeNull();
  fireEvent.click(screen.getByText("Sign in"));
  expect(await screen.findByText("My published teams")).toBeVisible();
  expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: "trainer@example.com", password: "test-password" });
});

test("an existing registered session can sign out from Profile and see the email form", async () => {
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
  expect(await screen.findByLabelText("Email")).toBeVisible();
  expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
});
