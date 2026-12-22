import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { client, startGuest } from "../services/auth";

export function Account({ ranking, dirty, onSession }: { ranking: boolean; dirty: boolean; onSession?: (user: User | null) => void }) {
  const [user, setUser] = useState<User | null>(null);
  const [busy, setBusy] = useState(true);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!client) return;
    const { data } = client.auth.onAuthStateChange((_, session) => {
      setUser(session?.user ?? null);
      onSession?.(session?.user ?? null);
      setBusy(false);
    });
    return () => data.subscription.unsubscribe();
  }, [onSession]);

  useEffect(() => {
    if (!ranking || !client || user || busy) return;
    let active = true;
    setError("");
    startGuest().catch(() => {
      if (active) setError("Guest sign-in unavailable. Try again or sign in.");
    });
    return () => { active = false; };
  }, [ranking, user, busy, retry]);

  if (!client) return null;
  const signedIn = user && !user.is_anonymous;
  async function toggle() {
    if (!client) return;
    if (!signedIn && dirty && !window.confirm("Signing in leaves this page. Discard unsaved team changes?")) return;
    setBusy(true);
    setError("");
    try {
      const { error } = signedIn ? await client.auth.signOut({ scope: "local" }) :
        await client.auth.signInWithOAuth({
          provider: "google", options: { redirectTo: location.origin + location.pathname },
        });
      if (error) throw error;
    } catch {
      setError(signedIn ? "Couldn’t sign out. Try again." : "Couldn’t sign in. Try again.");
      setBusy(false);
    }
  }

  return <>
    <button type="button" disabled={busy} onClick={toggle} title={signedIn ? user.email : undefined}>
      {signedIn ? "Sign out" : "Sign in with Google"}
    </button>
    {error && <span role="alert">{error}
      {ranking && !user && <button type="button" onClick={() => setRetry(retry + 1)}>Retry</button>}
    </span>}
  </>;
}
