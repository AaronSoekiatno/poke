import EmailForm from "./EmailForm";
import { useLayoutEffect, useRef, useState } from "react";
import type { SharedTeam } from "../services/teamLink";
import { configured, publish } from "../services/ranking";

function PublishSignIn({ dismiss }: { dismiss: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  return <dialog ref={dialog} className="publish-login" aria-labelledby="publish-login-title"
    onCancel={dismiss} onClick={event => { if (event.target === event.currentTarget) dismiss(); }}>
    <EmailForm publishing />
    <button className="login-close" type="button" aria-label="Close sign-in" onClick={dismiss}>×</button>
  </dialog>;
}

export function Publish({ signedIn, snapshot, onPublished }: {
  signedIn: boolean; snapshot: SharedTeam; onPublished: () => void;
}) {
  const [open, setOpen] = useState(false);
  const login = configured && !signedIn;
  useLayoutEffect(() => {
    // Signing out from Profile must not open a dialog in the hidden builder.
    if (login) setOpen(false);
  }, [login]);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const complete = new Set(snapshot.team.flatMap(p => p ? [p.id] : [])).size === 6;
  async function submit() {
    if (!signedIn || !complete || !name.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      await publish({ ...snapshot, name: name.trim() });
      setOpen(false);
      onPublished();
    } catch (reason) {
      setError((reason as { code?: string }).code === "23505" ?
        "You already have a published team with this name." : "Couldn’t publish this team. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return <>
    <button className="landing-button" type="button" aria-expanded={open} disabled={busy}
      aria-haspopup={login ? "dialog" : undefined}
      onClick={() => {
        setName(snapshot.name);
        setError("");
        setOpen(!open);
      }}>Publish team</button>
    {open && (login ? <PublishSignIn dismiss={() => setOpen(false)} /> : <div className="publish-box">
      {!configured ? <p>Publishing is currently unavailable.</p> :
        !complete ? <p>Choose six different Pokémon to publish your team.</p> :
        <form onSubmit={event => { event.preventDefault(); void submit(); }}>
          <p>This portrait and name will be public. Later edits won’t change the published copy.</p>
          <input autoFocus aria-label="Public team name" placeholder="Team name" required maxLength={80} value={name}
            onChange={event => setName(event.target.value)} />
          <button className="save-action" disabled={busy || !name.trim()}>{busy ? "Publishing…" : "Publish now"}</button>
          {error && <p role="alert">{error}</p>}
        </form>}
    </div>)}
  </>;
}
