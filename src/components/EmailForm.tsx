import { useId, useState, type FormEvent } from "react";
import { ForgotPassword } from "./AccountSettings";
import { emailAuth } from "../services/auth";
import type { TeamAction } from "../services/workspace";

const reasons = {
  save: "Save this team privately and open it on any device.",
  publish: "Publish this team to see how it ranks.",
  share: "You’ve used your free share. Sign in to share more teams.",
};

type Issues = { email?: string; password?: string; form?: string; credentials?: boolean };

function fieldError(input: HTMLInputElement, register: boolean) {
  if (input.name === "email") {
    if (!input.value.trim()) return "Enter your email address.";
    if (input.validity.typeMismatch) return "Enter a valid email address.";
  } else {
    if (!input.value) return "Enter a password.";
    if (register && input.value.length < 8) return "Use at least 8 characters.";
  }
}

export default function EmailForm({ action }: { action?: TeamAction }) {
  const id = useId();
  const [forgot, setForgot] = useState(false);
  const publishing = action === "publish";
  const [register, setRegister] = useState(publishing);
  const [busy, setBusy] = useState(false);
  const [issues, setIssues] = useState<Issues>({});
  const [confirmEmail, setConfirmEmail] = useState("");

  function edit(input: HTMLInputElement) {
    if (input.name === "email") setConfirmEmail("");
    const field = input.name === "email" ? "email" : "password";
    const error = issues[field] && fieldError(input, register);
    setIssues({ email: issues.email, password: issues.password, [field]: error });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = event.currentTarget.elements;
    const email = fields.namedItem("email") as HTMLInputElement;
    const password = fields.namedItem("password") as HTMLInputElement;
    const invalid = { email: fieldError(email, register), password: fieldError(password, register) };
    setIssues(invalid);
    if (invalid.email || invalid.password) {
      (invalid.email ? email : password).focus();
      return;
    }
    setBusy(true);
    setConfirmEmail("");
    try {
      const { data, error } = await emailAuth(email.value, password.value, register);
      if (error) {
        if (error.status === 429) setIssues({ form: "Too many attempts. Wait a moment and try again." });
        else if (error.code === "email_not_confirmed") {
          setIssues({ form: "Confirm your email before signing in. Check your inbox or spam folder for the link." });
        } else if (error.code === "invalid_credentials") {
          setIssues({ credentials: true, form: "Incorrect email or password. Check both and try again." });
        } else if (error.code === "weak_password") {
          setIssues({ password: "Choose a stronger password with more characters." });
          password.focus();
        } else if (error.code === "email_address_invalid") {
          setIssues({ email: "Check your email address or try another one." });
          email.focus();
        } else if (error.status === 0 || (error.status !== undefined && error.status >= 500)) {
          setIssues({ form: "Couldn’t connect. Please try again." });
        } else {
          setIssues({ form: register ? "Couldn’t create your account. Check your details or try signing in." :
            "Couldn’t sign in. Check your details and try again." });
        }
      } else if (register && !data.session) {
        password.value = "";
        setConfirmEmail(email.value.trim());
        setRegister(false);
      }
    } catch {
      setIssues({ form: "Couldn’t connect. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  const titleId = publishing ? "team-login-title" : undefined;
  if (forgot) return <ForgotPassword titleId={titleId} close={() => setForgot(false)} />;
  const forgotPassword = !register && (
    <button type="button" className="rank-skip" disabled={busy} onClick={() => setForgot(true)}>Forgot password?</button>
  );
  return <form className="email-form" onSubmit={submit} noValidate>
    <h2 id={titleId}>{register ? "Create account" : action ? `Sign in to ${action}` : "Sign in to your profile"}</h2>
    {confirmEmail ? <p className="email-confirm" aria-live="polite">Check your inbox at <strong>{confirmEmail}</strong>.
      Open the confirmation link, then sign in here. Check your spam folder if you don’t see it.</p>
      : <p>{action ? reasons[action] : "Publish your teams to track their rankings."}</p>}
    <div className="email-field">
      <label htmlFor={id + "-email"}>Email</label>
      <input id={id + "-email"} name="email" type="email" autoComplete="email" required readOnly={busy}
        onChange={event => edit(event.currentTarget)} aria-invalid={!!issues.email || issues.credentials}
        aria-describedby={issues.email ? id + "-email-error" : issues.credentials ? id + "-error" : undefined} />
      {issues.email && <p role="alert" id={id + "-email-error"}>{issues.email}</p>}
    </div>
    <div className="email-field">
      <label htmlFor={id + "-password"}>Password</label>
      <input id={id + "-password"} name="password" type="password" required readOnly={busy}
        minLength={register ? 8 : undefined} placeholder={register ? "At least 8 characters" : undefined}
        autoComplete={register ? "new-password" : "current-password"}
        onChange={event => edit(event.currentTarget)} aria-invalid={!!issues.password || issues.credentials}
        aria-describedby={issues.password ? id + "-password-error" : issues.credentials ? id + "-error" : undefined} />
      {issues.password && <p role="alert" id={id + "-password-error"}>{issues.password}</p>}
    </div>
    {publishing && forgotPassword}
    {issues.form && <p role="alert" id={id + "-error"}>{issues.form}</p>}
    <button className="landing-button" disabled={busy}>{register ? "Create account" : "Sign in"}</button>
    {!publishing && forgotPassword}
    <button type="button" className="rank-skip" disabled={busy} onClick={() => {
      setRegister(!register);
      setIssues({});
      setConfirmEmail("");
    }}>{register ? "Already have an account? Sign in" : "Create account"}</button>
  </form>;
}
