import { useEffect, useId, useRef, useState } from "react";

export function FilterDropdown<Value extends string>({ label, options, value, onChange }: {
  label: string;
  options: { value: Value; label: string }[];
  value: Value;
  onChange: (value: Value) => void;
}) {
  const id = useId();
  const menu = useRef<HTMLDivElement>(null);
  const selected = options.findIndex(option => option.value === value);
  const [active, setActive] = useState<number | null>(null);
  const expanded = active !== null;

  useEffect(() => {
    if (active !== null) menu.current?.children[active]?.scrollIntoView?.({ block: "nearest" });
  }, [active]);

  function choose(index: number) {
    onChange(options[index].value);
    setActive(null);
  }

  function handleKey(event: React.KeyboardEvent) {
    const index = active ?? selected;
    switch (event.key) {
      case "ArrowDown": setActive(Math.min(index + 1, options.length - 1)); break;
      case "ArrowUp": setActive(Math.max(index - 1, 0)); break;
      case "Home": setActive(0); break;
      case "End": setActive(options.length - 1); break;
      case "Escape":
        if (!expanded) return;
        setActive(null);
        break;
      case "Enter":
      case " ":
        if (active === null) setActive(selected);
        else choose(active);
        break;
      default: return;
    }
    event.preventDefault();
  }

  return (
    <div className="filter-dropdown">
      <button type="button" role="combobox" aria-label={label} aria-expanded={expanded}
        aria-controls={id} aria-activedescendant={expanded ? `${id}-${active}` : undefined}
        onClick={() => setActive(expanded ? null : selected)}
        onBlur={() => setActive(null)} onKeyDown={handleKey}>
        {options[selected].label}
      </button>
      {expanded && (
        <div ref={menu} id={id} role="listbox" aria-label={label}
          onMouseDown={event => event.preventDefault()}>
          {options.map((option, index) => (
            <div key={option.value} id={`${id}-${index}`} role="option"
              aria-selected={index === selected} className={index === active ? "active" : ""}
              onClick={() => choose(index)}>
              {option.label}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
