import EmailForm from "./EmailForm";
import { PublishIntent } from "../services/workspace";
import { useContext, useLayoutEffect, useRef, useState } from "react";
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

export function Publish({ signedIn, snapshot, onPublished, resume = false }: {
  resume?: boolean;
  signedIn: boolean; snapshot: SharedTeam; onPublished: () => void;
}) {
  const [open, setOpen] = useState(resume);
  const intent = useContext(PublishIntent);
  const login = configured && !signedIn;
  useLayoutEffect(() => {
    // Signing out from Profile must not open a dialog in the hidden builder.
    if (login) setOpen(false);
  }, [login]);
  useLayoutEffect(() => {
    if (!open || !login) return;
    intent.current = snapshot;
    return () => { intent.current = null; };
  }, [open, login, intent, snapshot]);
  const [name, setName] = useState(resume ? snapshot.name : "");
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
      const messages: Record<string, string> = {
        "23505": "You already have a published team with this name.",
        PT422: "Use a name without links, email addresses or invisible characters.",
        PT409: "You have 12 published teams. Unpublish one first.",
        PT429: "Daily publishing limit reached. Try again tomorrow.",
        PT403: "Publishing is suspended for this account.",
      };
      setError(messages[(reason as { code?: string })?.code ?? ""] ?? "Couldn’t publish this team. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return <>
    <button className="landing-button" type="button" aria-expanded={open} disabled={busy || !configured}
      aria-haspopup={login ? "dialog" : undefined}
      onClick={() => {
        setName(snapshot.name);
        setError("");
        setOpen(!open);
      }}>Publish team</button>
    {open && (login ? <PublishSignIn dismiss={() => setOpen(false)} /> : <div className="publish-box">
      {!complete ? <p>Choose six different Pokémon to publish your team.</p> :
        <form onSubmit={event => { event.preventDefault(); void submit(); }}>
          <p>This portrait and name will be public. Later edits won’t change the published copy.</p>
          <input autoFocus aria-label="Public team name" placeholder="Team name" required maxLength={80} value={name}
            onChange={event => { setName(event.target.value); setError(""); }} />
          <button className="save-action" disabled={busy || !name.trim()}>Publish now</button>
          {error && <p role="alert">{error}</p>}
        </form>}
    </div>)}
  </>;
}
