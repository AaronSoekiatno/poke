import { useState } from "react";
import type { SharedTeam } from "../services/teamLink";
import { configured, publish } from "../services/ranking";

export function Publish({ snapshot, signedIn, onPublished }: {
  snapshot: SharedTeam; signedIn: boolean; onPublished: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const complete = new Set(snapshot.team.flatMap(p => p ? [p.id] : [])).size === 6;
  async function submit() {
    if (!complete || !signedIn || !name.trim() || busy) return;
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
      onClick={() => { setName(snapshot.name); setOpen(!open); setError(""); }}>Publish team</button>
    {open && <div className="publish-box">
      {!configured ? <p>Publishing is unavailable in demo mode.</p> :
        !complete ? <p>Choose six different Pokémon to publish your team.</p> :
        !signedIn ? <p>Sign in with Google to publish. Save your team before leaving this page.</p> :
        <form onSubmit={event => { event.preventDefault(); void submit(); }}>
          <p>This portrait and name will be public. Later edits won’t change the published copy.</p>
          <input aria-label="Public team name" placeholder="Team name" required maxLength={80} value={name}
            onChange={event => setName(event.target.value)} />
          <button className="save-action" disabled={busy || !name.trim()}>{busy ? "Publishing…" : "Publish now"}</button>
          {error && <p role="alert">{error}</p>}
        </form>}
    </div>}
  </>;
}
