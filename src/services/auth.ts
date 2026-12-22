import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const client = url && key?.startsWith("sb_publishable_")
  ? createClient(url, key, { auth: { detectSessionInUrl: false } }) : null;

let pending: Promise<void> | undefined;

export function startGuest() {
  // Serialize initialization across StrictMode effects and quick tab changes.
  return pending ??= ensureSession().finally(() => { pending = undefined; });
}

async function ensureSession() {
  if (!client) return;
  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  if (!data.session) {
    const result = await client.auth.signInAnonymously();
    if (result.error) throw result.error;
  }
}
