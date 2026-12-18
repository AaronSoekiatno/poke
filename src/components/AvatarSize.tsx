import { useEffect, useRef, useState } from "react";

interface Props {
  value: number;
  onChange: (size: number) => void;
}

export function AvatarSize({ value, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const control = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function dismiss(event: Event) {
      if (!control.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [open]);

  return (
    <div ref={control} onKeyDown={event => {
      if (event.key === "Escape" && open) {
        setOpen(false);
        trigger.current?.focus();
      }
    }}>
      <button type="button" className="avatar-toggle" ref={trigger} aria-label="Avatar size"
        title="Avatar size" aria-expanded={open} onClick={() => setOpen(!open)}>
        <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none"
          stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round">
          <circle cx="12" cy="7" r="4" />
          <path d="M4 21v-2a8 6 0 0 1 16 0v2Z" />
        </svg>
      </button>
      {open && (
        <div className="avatar-settings">
          <label htmlFor="avatar-size">Avatar size</label>
          <output htmlFor="avatar-size">{value}%</output>
          <input id="avatar-size" type="range" autoFocus min="50" max="100" step="1"
            value={value} aria-valuetext={value + "%"} onChange={event => onChange(event.target.valueAsNumber)} />
          <button type="button" onClick={() => onChange(90)}>Reset</button>
        </div>
      )}
    </div>
  );
}
