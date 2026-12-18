import { useState, type PointerEvent } from "react";

type ScreenPicker = new () => { open(): Promise<{ sRGBHex: string }> };

// The angle selects hue, distance from the center selects saturation.
function fromHex(hex: string) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const v = Math.max(r, g, b);
  const delta = v - Math.min(r, g, b);
  const sector = !delta ? 0 : v === r ? (g - b) / delta : v === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  return { h: (sector + 6) % 6, s: v ? delta / v : 0, v };
}

function toHex({ h, s, v }: ReturnType<typeof fromHex>) {
  return "#" + [5, 3, 1].map(offset => {
    const k = (offset + h) % 6;
    const channel = v * (1 - s * Math.max(0, Math.min(k, 4 - k, 1)));
    return Math.round(channel * 255).toString(16).padStart(2, "0");
  }).join("");
}

interface Props {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}

export function ColorWheel({ label, value, onChange }: Props) {
  const EyeDropper = (window as Window & { EyeDropper?: ScreenPicker }).EyeDropper;
  const [failed, setFailed] = useState(false);
  // Preserve hue and saturation through zero brightness.
  const [hsv, setHsv] = useState(() => fromHex(value));
  if (toHex(hsv) !== value.toLowerCase()) setHsv(fromHex(value));
  const angle = hsv.h * Math.PI / 3;

  function update(next: typeof hsv) {
    setHsv(next);
    onChange(toHex(next));
  }

  async function sample() {
    if (!EyeDropper) return;
    setFailed(false);
    try {
      const { sRGBHex } = await new EyeDropper().open();
      update(fromHex(sRGBHex));
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError")) setFailed(true);
    }
  }

  function pick(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const x = 2 * (event.clientX - box.left) / box.width - 1;
    const y = 2 * (event.clientY - box.top) / box.height - 1;
    update({
      h: (Math.atan2(x, -y) * 3 / Math.PI + 6) % 6,
      s: Math.min(1, Math.hypot(x, y)),
      v: hsv.v,
    });
  }

  return (
    <div className="trainer-colors">
      <div className="color-wheel" aria-hidden="true"
        onPointerDown={event => {
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          pick(event);
        }}
        onPointerMove={event => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) pick(event);
        }}>
        <i style={{ left: 50 + 50 * hsv.s * Math.sin(angle) + "%", top: 50 - 50 * hsv.s * Math.cos(angle) + "%",
          background: value }} />
      </div>
      <div>
        {EyeDropper && <button type="button" className="eyedropper" onClick={sample}
          aria-label={label + " eyedropper"}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m10 6 8 8m-6-6 5-5a2.8 2.8 0 0 1 4 4l-5 5M11 8l-8 8v3l-1 3 3-1h3l8-8" />
          </svg>
          Eyedropper
        </button>}
        {failed && <p role="alert">Couldn’t sample that color.</p>}
        <label>Brightness
          <input type="range" min={0} max={100} value={Math.round(hsv.v * 100)}
            onChange={event => update({ ...hsv, v: event.target.valueAsNumber / 100 })} />
        </label>
      </div>
    </div>
  );
}
