import { captchaToken } from "./captcha";
import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const client = url && key?.startsWith("sb_publishable_")
  ? createClient(url, key, { auth: { flowType: "pkce" } }) : null;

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
    const result = await client.auth.signInAnonymously({ options: { captchaToken: await captchaToken() } });
    if (result.error) throw result.error;
  }
}

export async function emailAuth(email: string, password: string, register: boolean) {
  if (!client) throw new Error("Accounts unavailable");
  // Finish any guest sign-in before replacing the session.
  await pending?.catch(() => {});
  const token = await captchaToken();
  const credentials = { email: email.trim(), password };
  return register
    ? client.auth.signUp({ ...credentials, options: { captchaToken: token, emailRedirectTo: location.origin + location.pathname } })
    : client.auth.signInWithPassword(token ? { ...credentials, options: { captchaToken: token } } : credentials);
}
