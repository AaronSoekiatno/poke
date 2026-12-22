import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { client, startGuest } from "../services/auth";

export function Account({ ranking, user, onSession }: {
  ranking: boolean; user: User | null; onSession: (user: User | null) => void;
}) {
  const [busy, setBusy] = useState(true);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!client) return;
    const { data } = client.auth.onAuthStateChange((_, session) => {
      onSession(session?.user ?? null);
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
    <button type="button" disabled={busy} onClick={signOut} title={user.email}>Sign out</button>
    {error && <span role="alert">{error}</span>}
  </>;
}
