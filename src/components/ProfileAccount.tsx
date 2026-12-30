import type { User } from "@supabase/supabase-js";

export default function ProfileAccount({ user }: { user: User }) {
  const name = typeof user.user_metadata?.full_name === "string" && user.user_metadata.full_name.trim();
  const displayName = name && !name.includes("@") ? name : null;

  return <div className="profile-account">
    {displayName && <p>Trainer profile</p>}
    <h1>{displayName || "My profile"}</h1>
  </div>;
}
