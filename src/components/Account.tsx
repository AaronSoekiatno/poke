import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { AccountSettings } from "./AccountSettings";
import { client, startGuest } from "../services/auth";

export function SessionStatus({ ranking, user, onSession }: {
  ranking: boolean; user: User | null; onSession: (user: User | null, recovery?: boolean) => void;
}) {
  const [busy, setBusy] = useState(true);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!client) return;
    const { data } = client.auth.onAuthStateChange((event, session) => {
      onSession(session?.user ?? null, event === "PASSWORD_RECOVERY");
      setError("");
      setBusy(false);
    });
    return () => data.subscription.unsubscribe();
  }, [onSession]);

  useEffect(() => {
    if (!ranking || !client || user || busy) return;
    let active = true;
    setError("");
    startGuest().catch(() => {
      if (active) setError("Couldn’t start a voting session.");
    });
    return () => { active = false; };
  }, [ranking, user, busy, retry]);

  if (!client) return null;
  if (!user || user.is_anonymous) {
    return ranking && !user && error ? <span role="alert">{error}
      <button type="button" onClick={() => setRetry(retry + 1)}>Retry</button>
    </span> : null;
  }

  return null;
}

export function ProfileAccount({ user, recovery, finishRecovery }: { user: User; recovery: boolean; finishRecovery: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const name = typeof user.user_metadata?.full_name === "string" && user.user_metadata.full_name.trim();
  const displayName = name && !name.includes("@") ? name : null;

  async function signOut() {
    if (!client) return;
    setBusy(true);
    setError("");
    try {
      const { error } = await client.auth.signOut({ scope: "local" });
      if (error) throw error;
    } catch {
      setError("Couldn’t sign out. Try again.");
      setBusy(false);
    }
  }

  return <>
    <div className="profile-account">
      <div>
        {displayName && <p>Trainer profile</p>}
        <h1>{displayName || "My profile"}</h1>
      </div>
      <button type="button" disabled={busy} onClick={signOut}>Sign out</button>
      {error && <span role="alert">{error}</span>}
    </div>
    <AccountSettings user={user} recovery={recovery} finishRecovery={finishRecovery} />
  </>;
}
