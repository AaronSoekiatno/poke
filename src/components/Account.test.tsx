import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import App from "../App";
import EmailForm from "./EmailForm";
import catalog from "../../public/pokemon.json";

// jsdom does not implement native dialog methods. Chromium covers focus and Escape.
HTMLDialogElement.prototype.showModal = function () { this.open = true; };
HTMLDialogElement.prototype.close = function () { this.open = false; };

const auth = vi.hoisted(() => ({
  onAuthStateChange: vi.fn((cb) => {
    cb("INITIAL_SESSION", null);
    return { data: { subscription: { unsubscribe: vi.fn() } } };
  }),
  getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
  signInAnonymously: vi.fn().mockResolvedValue({ error: null }),
  resetPasswordForEmail: vi.fn(),
  updateUser: vi.fn(),
  signUp: vi.fn(),
  signInWithPassword: vi.fn(),
  signOut: vi.fn().mockResolvedValue({ error: null }),
}));
vi.hoisted(() => {
  vi.stubEnv("VITE_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_example");
});
const rpc = vi.hoisted(() => vi.fn(async (method: string, _args?: unknown) => ({ data: method === "daily_vote_count" ? 0 : [] })));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({
  auth, rpc,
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
  expect(screen.getByLabelText("Email")).toHaveValue("trainer@example.com");
  expect(screen.getByLabelText("Password")).toHaveValue("");
  expect(screen.queryByRole("status")).toBeNull();
  expect(auth.signUp).toHaveBeenCalledWith(expect.objectContaining({ email: "trainer@example.com" }));
  fill();
  fireEvent.click(screen.getByText("Sign in"));
  await waitFor(() => expect(screen.getByText("Sign in")).toBeEnabled());
  expect(screen.getByRole("alert")).toHaveTextContent("Confirm your email");
  expect(screen.getByLabelText("Email")).toHaveValue("trainer@example.com");
  expect(screen.getByLabelText("Password")).toHaveValue("test-password");
  expect(screen.queryByText("My published teams")).toBeNull();
  fireEvent.click(screen.getByText("Sign in"));
  expect(await screen.findByText("My published teams")).toBeVisible();
  const nav = within(screen.getByRole("navigation"));
  expect(nav.getAllByRole("button").map(button => button.textContent)).toEqual(["Rank", "Customize", "Profile", "Settings"]);
  expect(nav.getByText("Profile")).toHaveAttribute("aria-current", "page");
  expect(await screen.findByRole("heading", { name: "My profile" })).toBeVisible();
  expect(screen.queryByText(/trainer@example.com/)).toBeNull();
  expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: "trainer@example.com", password: "test-password" });
});

test("publishing sign-up focuses invalid fields and clears each error independently", () => {
  auth.signUp.mockClear();
  render(<EmailForm action="publish" />);
  const email = screen.getByLabelText("Email");
  const password = screen.getByLabelText("Password");
  const submit = screen.getByRole("button", { name: "Create account" });
  fireEvent.change(email, { target: { value: "trainer" } });
  fireEvent.change(password, { target: { value: "short" } });
  fireEvent.click(submit);
  expect(email).toHaveFocus();
  expect(email).toHaveAccessibleDescription("Enter a valid email address.");
  expect(password).toHaveAccessibleDescription("Use at least 8 characters.");
  fireEvent.change(email, { target: { value: "trainer@example.com" } });
  expect(email).not.toHaveAttribute("aria-invalid", "true");
  expect(password).toHaveAttribute("aria-invalid", "true");
  fireEvent.click(submit);
  expect(password).toHaveFocus();
  expect(auth.signUp).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText(/Already have an account/));
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByText("Sign in to publish")).toBeVisible();
});

test("sign-in keeps both entries and separates credential errors from service failures", async () => {
  auth.signInWithPassword.mockResolvedValueOnce({ error: { code: "invalid_credentials" } })
    .mockResolvedValueOnce({ error: { status: 429 } })
    .mockRejectedValueOnce(new Error("offline"));
  render(<EmailForm />);
  const email = screen.getByLabelText("Email");
  const password = screen.getByLabelText("Password");
  const submit = screen.getByText("Sign in");
  fireEvent.change(email, { target: { value: "trainer@example.com" } });
  fireEvent.change(password, { target: { value: "short" } });
  fireEvent.click(submit);
  expect(await screen.findByRole("alert")).toHaveTextContent("Incorrect email or password");
  expect(email).toHaveAttribute("aria-invalid", "true");
  expect(password).toHaveValue("short");
  fireEvent.change(password, { target: { value: "revised" } });
  expect(screen.queryByRole("alert")).toBeNull();
  fireEvent.click(submit);
  expect(await screen.findByText(/Too many attempts/)).toBeVisible();
  expect(email).not.toHaveAttribute("aria-invalid", "true");
  fireEvent.click(submit);
  expect(await screen.findByText(/connect/)).toBeVisible();
  expect(email).toHaveValue("trainer@example.com");
  expect(password).toHaveValue("revised");
  expect(submit).toBeEnabled();
});

test("an existing registered session can sign out from Profile and see the email form", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => catalog }));
  auth.onAuthStateChange.mockImplementationOnce(notify => {
    notify("INITIAL_SESSION", { user: { id: "trainer", is_anonymous: false,
      email: "trainer@example.com", user_metadata: { full_name: "Avery" } } });
    auth.signOut.mockRejectedValueOnce(new Error("offline")).mockImplementationOnce(async () => {
      notify("SIGNED_OUT", null);
      return { error: null };
    });
    return { data: { subscription: { unsubscribe: vi.fn() } } };
  });
  render(<App />);
  expect(screen.queryByText("Sign out")).toBeNull();
  fireEvent.click(screen.getByText("Profile"));
  expect(await screen.findByText("My published teams")).toBeVisible();
  fireEvent.click(screen.getByText("Settings"));
  const signOut = await within(screen.getByRole("navigation")).findByRole("button", { name: "Sign out" });
  expect(screen.getByRole("heading", { name: "Avery" })).toBeVisible();
  expect(screen.queryByText(/trainer@example.com/)).toBeNull();
  fireEvent.click(signOut);
  expect(await screen.findByText(/sign out. Try again/)).toBeVisible();
  expect(signOut).toBeEnabled();
  fireEvent.click(signOut);
  expect(await screen.findByLabelText("Email")).toBeVisible();
  expect(screen.queryByText("Sign out")).toBeNull();
  expect(screen.getByText("Profile")).toHaveAttribute("aria-current", "page");
  expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
});

test("password recovery sends an email and handles a recovery session on Profile", async () => {
  auth.resetPasswordForEmail.mockResolvedValueOnce({ error: null });
  const form = render(<EmailForm />);
  expect(screen.getByRole("button", { name: "Sign in" }).nextElementSibling).toBe(screen.getByText("Forgot password?"));
  fireEvent.click(screen.getByText("Forgot password?"));
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "trainer@example.com" } });
  fireEvent.click(screen.getByText("Send reset link"));
  expect(await screen.findByRole("status")).toHaveTextContent("open the link in this browser");
  expect(auth.resetPasswordForEmail).toHaveBeenCalledWith("trainer@example.com", expect.objectContaining({
    redirectTo: location.origin + location.pathname,
  }));
  form.unmount();
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => catalog }));
  auth.onAuthStateChange.mockImplementationOnce(notify => {
    notify("PASSWORD_RECOVERY", { user: { id: "trainer" } });
    return { data: { subscription: { unsubscribe: vi.fn() } } };
  });
  auth.updateUser.mockResolvedValueOnce({ error: null });
  render(<App />);
  fireEvent.change(await screen.findByLabelText("New password"), { target: { value: "test-new-password" } });
  fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "test-new-password" } });
  fireEvent.click(screen.getByText("Update password"));
  expect(await screen.findByText("Password updated.")).toBeVisible();
  expect(auth.updateUser).toHaveBeenCalledWith({ password: "test-new-password" });
});

test("Settings verifies the current password before applying a password change", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => catalog }));
  const user = { id: "member", email: "member@example.com" };
  auth.onAuthStateChange.mockImplementationOnce(notify => {
    notify("INITIAL_SESSION", { user });
    return { data: { subscription: { unsubscribe: vi.fn() } } };
  });
  auth.signInWithPassword.mockResolvedValueOnce({ data: { user } });
  auth.updateUser.mockClear().mockResolvedValueOnce({ error: null });
  render(<App />);
  fireEvent.click(screen.getByText("Settings"));
  fireEvent.click(screen.getByText("Change password"));
  fireEvent.change(await screen.findByLabelText("Current password"), { target: { value: "current-pass" } });
  fireEvent.change(screen.getByLabelText("New password"), { target: { value: "updated-pass" } });
  fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "updated-pass" } });
  fireEvent.click(screen.getByText("Update password"));
  expect(await screen.findByText("Password updated.")).toBeVisible();
  expect(auth.signInWithPassword).toHaveBeenLastCalledWith({ email: user.email, password: "current-pass" });
  expect(auth.updateUser).toHaveBeenCalledWith({ password: "updated-pass" });
  fireEvent.click(screen.getByText("Done"));
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("account deletion requires confirmation and successful password verification", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => catalog }));
  const user = { id: "owner", email: "owner@example.com" };
  auth.onAuthStateChange.mockImplementationOnce(notify => {
    notify("INITIAL_SESSION", { user });
    return { data: { subscription: { unsubscribe: vi.fn() } } };
  });
  auth.signInWithPassword.mockResolvedValueOnce({ error: {} }).mockResolvedValueOnce({ data: { user } });
  const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValue(true);
  render(<App />);
  fireEvent.click(screen.getByText("Profile"));
  fireEvent.click(screen.getByText("Settings"));
  fireEvent.click(screen.getByText("Delete account"));
  await screen.findByLabelText("Current password");
  fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "password" } });
  const submit = screen.getByText("Delete permanently");
  fireEvent.click(submit);
  expect(confirm).toHaveBeenCalledOnce();
  fireEvent.click(submit);
  expect(await screen.findByText(/Could not verify/)).toBeVisible();
  expect(rpc).not.toHaveBeenCalledWith("delete_my_account", expect.anything());
  fireEvent.click(submit);
  await waitFor(() => expect(rpc).toHaveBeenCalledWith("delete_my_account", { p_owner: user.id }));
});
