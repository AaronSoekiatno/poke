import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { User } from "@supabase/supabase-js";
import { client } from "../services/auth";

const AccountSettings = lazy(() => import("./AccountSettings").then(module => ({ default: module.AccountSettings })));

export function SettingsMenu({ user, recovery, finishRecovery, onSignedOut }: {
  user: User; recovery: boolean; finishRecovery: () => void; onSignedOut: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [action, setAction] = useState<"password" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open) return;
    function dismiss(event: Event) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        if (root.current?.contains(document.activeElement)) trigger.current?.focus();
      }
    }
    document.addEventListener("keydown", escape);
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("keydown", escape);
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [open]);

  function select(next: typeof action) {
    setOpen(false);
    trigger.current?.focus();
    setAction(next);
  }

  async function signOut() {
    if (!client || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const { error } = await client.auth.signOut({ scope: "local" });
      if (error) throw error;
      onSignedOut();
    } catch {
      setFailed(true);
      setBusy(false);
      setOpen(true);
    }
  }

  const mode = recovery ? "recovery" : action;
  return <div className="settings" ref={root}
    onPointerEnter={event => {
      if (event.pointerType === "mouse" && !mode) setOpen(true);
    }}
    onPointerLeave={event => {
      if (event.pointerType === "mouse" && !root.current?.querySelector(".settings-actions :focus-visible")) setOpen(false);
    }}>
    <button type="button" ref={trigger} aria-expanded={open} aria-controls={open ? "settings-actions" : undefined}
      onClick={event => setOpen((event.nativeEvent as PointerEvent).pointerType === "mouse" || !open)}>Settings</button>
    {open && <div className="settings-actions" id="settings-actions">
      <button type="button" disabled={busy} aria-haspopup="dialog" onClick={() => select("password")}>Change password</button>
      <button type="button" disabled={busy} onClick={signOut}>Sign out</button>
      {failed && <p role="alert">Couldn’t sign out. Try again.</p>}
      <button type="button" disabled={busy} className="danger" aria-haspopup="dialog"
        onClick={() => select("delete")}>Delete account</button>
    </div>}
    {mode && createPortal(<Suspense fallback={<span role="status">Opening settings…</span>}>
      <AccountSettings user={user} action={mode} onDeleted={onSignedOut} close={() => {
        if (recovery) finishRecovery();
        select(null);
      }} />
    </Suspense>, document.body)}
  </div>;
}
