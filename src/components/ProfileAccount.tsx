import { useState } from "react";
import type { User } from "@supabase/supabase-js";
import { AccountSettings } from "./AccountSettings";
import { client } from "../services/auth";

export default function ProfileAccount({ user, recovery, finishRecovery }: { user: User; recovery: boolean; finishRecovery: () => void }) {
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
