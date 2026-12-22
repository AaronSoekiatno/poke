import { useState, type FormEvent } from "react";
import { emailAuth } from "../services/auth";

export default function EmailForm({ publishing = false }: { publishing?: boolean }) {
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    setError("");
    setConfirm(false);
    try {
      const { data, error } = await emailAuth(String(fields.get("email")), String(fields.get("password")), register);
      if (error) {
        if (error.status === 429) setError("Too many attempts. Please wait before trying again.");
        else if (error.code === "email_not_confirmed") setError("Confirm your email before signing in.");
        else setError(register ? "Couldn’t create an account. Check your email and password or try signing in." :
          "Couldn’t sign in. Check your email and password.");
      } else if (register && !data.session) {
        form.reset();
        setConfirm(true);
        setRegister(false);
      }
    } catch {
      setError("Couldn’t connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return <form className="email-form" onSubmit={submit}>
    <h2 id={publishing ? "publish-login-title" : undefined}>{register ? "Create account" : publishing ? "Sign in to publish" : "Sign in to your profile"}</h2>
    <p>Publish your teams to track their rankings.</p>
    {confirm && <p role="status">Check your inbox for a confirmation link, then sign in here.</p>}
    <label>Email<input name="email" type="email" autoComplete="email" required /></label>
    <label>Password<input name="password" type="password" required minLength={register ? 8 : undefined}
      placeholder={register ? "At least 8 characters" : undefined}
      autoComplete={register ? "new-password" : "current-password"} /></label>
    {error && <p role="alert">{error}</p>}
    <button className="landing-button" disabled={busy}>{busy ? "Please wait…" : register ? "Create account" : "Sign in"}</button>
    <button type="button" className="rank-skip" disabled={busy} onClick={() => {
      setRegister(!register);
      setError("");
      setConfirm(false);
    }}>{register ? "Already have an account? Sign in" : "Create account"}</button>
  </form>;
}
