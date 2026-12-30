import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { client, emailAuth } from "../services/auth";

export function ForgotPassword({ close, publishing }: { close: () => void; publishing: boolean }) {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState(false);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client || busy) return;
    const email = String(new FormData(event.currentTarget).get("email")).trim();
    setError(false);
    setBusy(true);
    try {
      const response = await client.auth.resetPasswordForEmail(email, {
        redirectTo: location.origin + location.pathname,
      });
      if (response.error) throw response.error;
      setSent(true);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return <form className="email-form" onSubmit={send}>
    <h2 id={publishing ? "publish-login-title" : undefined}>Reset password</h2>
    {sent ? <p role="status">If that email has an account, open the link in this browser to reset your password.</p> :
      <>
        <label className="email-field">Email<input autoFocus name="email" type="email" required autoComplete="email" /></label>
        <button className="landing-button" disabled={busy}>Send reset link</button>
      </>}
    {error && <p role="alert">Couldn’t send a reset link. Please try again later.</p>}
    <button type="button" className="rank-skip" onClick={close} disabled={busy}>Back to sign in</button>
  </form>;
}

function clearDeviceData(owner: string) {
  for (const key of ["pokemonDraft.v1", "pokemonSharedDraft.v1", "trainerPresets"]) {
    localStorage.removeItem(key + "." + owner);
    localStorage.removeItem(key + "." + owner + ".backup");
  }
}

export function AccountSettings({ user, action, close, onDeleted }: {
  user: User; action: "password" | "delete" | "recovery"; close: () => void; onDeleted: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const recovery = action === "recovery";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client || busy) return;
    const fields = new FormData(event.currentTarget);
    if (action === "delete" && !window.confirm("Permanently delete your account and cloud teams? This cannot be undone.")) return;
    setError("");
    setBusy(true);
    try {
      if (action !== "delete" && fields.get("password") !== fields.get("repeat")) {
        setError("Passwords don’t match.");
        return;
      }
      if (!recovery) {
        const check = await emailAuth(user.email ?? "", String(fields.get("current")), false);
        if (check.error || check.data.user?.id !== user.id) {
          setError("Could not verify your password. Please try again.");
          return;
        }
      }
      if (action === "delete") {
        const { error } = await client.rpc("delete_my_account", { p_owner: user.id });
        if (error) throw error;
        try { clearDeviceData(user.id); } catch { /* Browser storage can be disabled. */ }
        const result = await client.auth.signOut({ scope: "local" });
        if (!result.error) onDeleted();
        else setError("Account deleted. Close this tab and clear site data to finish signing out.");
      } else {
        const password = String(fields.get("password"));
        const { error } = await client.auth.updateUser({ password });
        if (error) throw error;
        setSuccess(true);
      }
    } catch {
      setError(action === "delete" ? "Account deletion could not be confirmed. Please try signing in again." :
        "Couldn’t update your password. Try a different password or request a fresh reset link.");
    } finally {
      setBusy(false);
    }
  }

  return <dialog ref={dialog} className="account-dialog" aria-labelledby="account-title"
    onCancel={event => { event.preventDefault(); if (!busy) close(); }}>
    {success ? <div className="email-form">
      <h2 role="status" id="account-title">Password updated.</h2>
      <button type="button" className="landing-button" onClick={close}>Done</button>
    </div> : <form className="email-form" onSubmit={submit}>
      <h2 id="account-title">{action === "delete" ? "Delete account" : "Set a new password"}</h2>
      {action === "delete" && <p>This permanently removes your cloud saves and public teams. Anonymous results and copies shared by link remain.</p>}
      {!recovery && <label className="email-field">Current password
        <input type="password" required autoComplete="current-password" name="current" />
      </label>}
      {action !== "delete" && <>
        <label className="email-field">New password
          <input required minLength={8} type="password" autoComplete="new-password" name="password" />
        </label>
        <label className="email-field">Confirm new password
          <input required minLength={8} type="password" autoComplete="new-password" name="repeat" />
        </label>
      </>}
      {error && <p role="alert">{error}</p>}
      <button className={action === "delete" ? "landing-button danger" : "landing-button"} disabled={busy}>{action === "delete" ? "Delete permanently" : "Update password"}</button>
      <button type="button" className="rank-skip" disabled={busy} onClick={close}>Cancel</button>
    </form>}
  </dialog>;
}
