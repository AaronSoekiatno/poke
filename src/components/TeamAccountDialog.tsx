import { useContext, useLayoutEffect, useRef } from "react";
import { PendingTeam, type TeamIntent } from "../services/workspace";
import EmailForm from "./EmailForm";

export default function TeamAccountDialog({ action, snapshot, dismiss }: TeamIntent & { dismiss: () => void }) {
  const pending = useContext(PendingTeam);
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    pending.current = { action, snapshot };
    return () => { pending.current = null; };
  }, [action, snapshot, pending]);
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  return <dialog ref={dialog} className="team-login" aria-labelledby="team-login-title"
    onCancel={dismiss} onClick={event => { if (event.target === event.currentTarget) dismiss(); }}>
    <EmailForm action={action} />
    <button className="login-close" type="button" aria-label="Close sign-in" onClick={dismiss}>×</button>
  </dialog>;
}
