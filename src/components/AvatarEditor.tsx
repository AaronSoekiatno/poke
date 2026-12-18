import { useLayoutEffect, useRef, useState } from "react";
import { hairstyles, shirts, shoeThemes, starter, type Trainer } from "../services/trainer";
import { TrainerSprite } from "./TrainerSprite";
import { TrainerPresets } from "./TrainerPresets";
import { FilterDropdown } from "./FilterDropdown";
import { ColorWheel } from "./ColorWheel";
import "../styles/avatar.css";

interface Props {
  size: number;
  trainer?: Trainer;
  onApply: (size: number, trainer?: Trainer) => void;
}

const colors = { cap: "Hat", hair: "Hair", skin: "Skin", top: "Shirt", trim: "Trim", pants: "Pants", shoes: "Shoes", sole: "Soles" };
const groups = {
  Head: ["cap", "hair", "skin"],
  Fit: ["top", "trim", "pants"],
  Shoes: ["shoes", "sole"],
} as const;
type Part = keyof typeof colors;
type Group = keyof typeof groups;

function TrainerChoice<T extends string>({ label, options, value, onChange }: {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (choice: T) => void;
}) {
  return (
    <div>
      <span>{label}</span>
      <FilterDropdown label={label} value={value} onChange={onChange}
        options={options.map(choice => ({ value: choice, label: choice }))} />
    </div>
  );
}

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
    {open && <EditorDialog {...props} close={() => {
      setOpen(false);
      button.current?.focus();
    }} />}
  </>;
}

function EditorDialog({ size, trainer, onApply, close }: Props & { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [presetsOpen, setPresetsOpen] = useState(!trainer);
  const [shadow, setShadow] = useState(!trainer);
  const [draft, setDraft] = useState(trainer ?? starter);
  const [scale, setScale] = useState(size);
  const [group, setGroup] = useState<Group>("Head");
  const [part, setPart] = useState<Part>(draft.hat ? "cap" : "hair");

  useLayoutEffect(() => { dialog.current?.showModal(); }, []);

  function customize() {
    setPresetsOpen(false);
    setShadow(false);
  }

  function dismiss() {
    dialog.current?.close();
    close();
  }

  return (
    <dialog ref={dialog} className="avatar-editor" aria-labelledby="avatar-title"
      onCancel={event => { event.preventDefault(); dismiss(); }}>
      <header>
        <h2 id="avatar-title">Customize trainer</h2>
        <button type="button" aria-label="Close" onClick={dismiss}>×</button>
      </header>
      <div className="avatar-body">
        <div className="avatar-preview">
          <div className="trainer-stage">
            <div style={{ height: scale + "%" }}>
              <TrainerSprite trainer={shadow ? undefined : draft} />
            </div>
          </div>
          <div className="trainer-size">
            <label htmlFor="avatar-size">Avatar size</label>
            <output htmlFor="avatar-size">{scale}%</output>
            <input id="avatar-size" type="range" min="50" max="100" step="1" value={scale}
              aria-valuetext={scale + "%"} onChange={event => setScale(event.target.valueAsNumber)} />
            <button type="button" onClick={() => setScale(90)}>Reset</button>
          </div>
        </div>
        <div className="trainer-options">
          <div className="trainer-modes" role="group" aria-label="Trainer style">
            <button aria-pressed={presetsOpen} onClick={() => setPresetsOpen(true)}>Presets</button>
            <button aria-pressed={!presetsOpen} onClick={customize}>Custom</button>
          </div>
          {presetsOpen ? (
            <TrainerPresets trainer={shadow ? undefined : draft} size={scale} onCustomize={customize}
              onSelect={preset => {
                setShadow(!preset);
                if (preset) {
                  setDraft(preset.trainer);
                  setScale(preset.size);
                  setGroup("Head");
                  setPart(preset.trainer.hat ? "cap" : "hair");
                }
              }} />
          ) : <>
            <div className="trainer-tabs" role="group" aria-label="Customize">
              {(Object.keys(groups) as Group[]).map(tab => (
                <button key={tab} aria-pressed={tab === group} onClick={() => {
                  setGroup(tab);
                  setPart(tab === "Head" && !draft.hat ? "hair" : groups[tab][0]);
                }}>{tab}</button>
              ))}
            </div>
            {group === "Head" && <div className="trainer-choices">
              <TrainerChoice label="Hairstyle" options={hairstyles} value={draft.hairstyle} onChange={hairstyle => {
                setDraft({ ...draft, hairstyle });
                setPart("hair");
              }} />
              <TrainerChoice label="Hat" options={["Cap", "None"]} value={draft.hat ? "Cap" : "None"} onChange={choice => {
                const hat = choice === "Cap";
                setDraft({ ...draft, hat });
                setPart(hat ? "cap" : "hair");
              }} />
            </div>}
            {group === "Fit" && <div className="trainer-choices">
              <TrainerChoice label="Shirt type" options={shirts} value={draft.shirt}
                onChange={shirt => setDraft({ ...draft, shirt })} />
            </div>}
            {group === "Shoes" && <fieldset className="shoe-themes">
              <legend>Shoe themes</legend>
              {shoeThemes.map(({ name, shoes, sole }) =>
                <button key={name} aria-label={name} title={name} aria-pressed={draft.shoes === shoes && draft.sole === sole}
                  style={{ background: `linear-gradient(150deg, ${shoes} 58%, ${sole} 58%)` }}
                  onClick={() => setDraft({ ...draft, shoes, sole })} />
              )}
            </fieldset>}
            <div className="trainer-swatches" role="group" aria-label="Choose a color to edit">
              {groups[group].map(key => key === "cap" && !draft.hat ? null :
                <button key={key} aria-pressed={part === key} onClick={() => setPart(key)}>
                  <i style={{ background: draft[key] }} />{colors[key]}
                </button>)}
            </div>
            <ColorWheel key={part}
              label={colors[part]} value={draft[part]} onChange={value => setDraft({ ...draft, [part]: value })} />
          </>}
        </div>
      </div>
      <footer>
        {!presetsOpen && <button className="save-preset" onClick={() => setPresetsOpen(true)}>Save preset</button>}
        <button onClick={dismiss}>Cancel</button>
        <button className="landing-button" onClick={() => {
          onApply(scale, shadow ? undefined : draft);
          dismiss();
        }}>Apply</button>
      </footer>
    </dialog>
  );
}
