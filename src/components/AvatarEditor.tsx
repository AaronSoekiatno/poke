import { lazy, Suspense, useRef, useState } from "react";
import type { Props } from "./EditorDialog";

const EditorDialog = lazy(() => import("./EditorDialog"));

export function AvatarEditor(props: Props) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return <>
    <button type="button" className="avatar-toggle" ref={button} aria-label="Customize trainer"
      title="Customize trainer" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
      <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round">
        <circle cx="12" cy="7" r="4" />
        <path d="M4 21v-2a8 6 0 0 1 16 0v2Z" />
      </svg>
    </button>
    {open && <Suspense fallback={<span role="status">Opening editor…</span>}><EditorDialog {...props} close={() => {
      setOpen(false);
      button.current?.focus();
    }} /></Suspense>}
  </>;
}
