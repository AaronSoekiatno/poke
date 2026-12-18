import { useLayoutEffect, useRef, useState } from "react";
import type { DexEntry, Position, Team } from "../types";
import { TeamMenu, type MenuControls, type TeamMenuProps } from "./TeamMenu";
import { exportPortrait } from "../services/exportPortrait";
import { arrange, type Formation } from "../services/formations";
import { FormationCarousel } from "./FormationCarousel";
import { AvatarSize } from "./AvatarSize";

interface Props extends MenuControls {
  team: Team;
  catalog: DexEntry[] | null;
  onMove: (team: Team) => void;
  formation: Formation | null;
  avatarSize: number;
  onResize: (size: number) => void;
  onFormation: (next: Formation) => void;
  menu: TeamMenuProps;
  onStart: () => void;
}

function clamp(value: number) {
  return Math.max(0, Math.min(100, value));
}

function portraitPosition(slot: number, saved?: Position) {
  if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
    return { x: clamp(saved.x), y: clamp(saved.y) };
  }
  return { x: (slot < 3 ? slot : slot + 1) * 100 / 6, y: 68 };
}

interface FieldSize { width: number; height: number }

function avoidTrainer(position: Position, percent: number, field: FieldSize, avatarWidth: number): Position {
  const { width, height } = field;
  const size = Math.max(28, width * percent / 100);
  const dx = width - size;
  const dy = height - size;
  if (dx <= 0 || dy <= 0) return position;

  // trainer.svg is 56 x 96, centered at 74% of the field height (feet).
  // Its visible pixels span x=9..47 and y=3..91. Leave a small gap.
  const unit = width * avatarWidth / 56;
  const left = width / 2 - 19 * unit - size - 3;
  const right = width / 2 + 19 * unit + 3;
  const above = height * 0.74 - 93 * unit - size - 3;
  const below = height * 0.74 - 5 * unit + 3;
  const x = position.x * dx / 100;
  const y = position.y * dy / 100;
  if (x <= left || x >= right || y <= above || y >= below) return position;

  // Compare distances in pixels and skip sides without room for the sprite.
  const choices = [
    { x: left, y }, { x: right, y }, { x, y: above }, { x, y: below },
  ];
  let nearest = position;
  let distance = Infinity;
  for (const point of choices) {
    if (point.x < 0 || point.x > dx || point.y < 0 || point.y > dy) continue;
    const gap = Math.hypot(point.x - x, point.y - y);
    if (gap < distance) {
      nearest = { x: point.x * 100 / dx, y: point.y * 100 / dy };
      distance = gap;
    }
  }
  return nearest;
}

const directions: Record<string, number[]> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
};

const backgrounds = [
  { file: "field.svg", name: "Meadow" },
  { file: "stadium.svg", name: "Tournament stadium" },
  { file: "sakura.svg", name: "Sakura grove" },
];

export function TeamPanel({ menuState, setMenuState, team, catalog, onMove, menu, onStart, formation, onFormation, avatarSize, onResize }: Props) {
  const avatarWidth = 0.14 * avatarSize / 100;
  const [shadows, setShadows] = useState(true);
  const [scene, setScene] = useState(0);
  const background = backgrounds[scene];
  const portrait = useRef<HTMLDivElement>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);
  const hasMembers = team.some(Boolean);

  async function download() {
    if (!portrait.current || exporting) return;
    setExporting(true);
    setExportError(false);
    try {
      await exportPortrait(portrait.current, background.file, shadows, menu.selectedName, avatarWidth);
    } catch {
      setExportError(true);
    } finally {
      setExporting(false);
    }
  }
  const [fieldSize, setFieldSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const field = portrait.current!;
    setFieldSize({ width: field.clientWidth, height: field.clientHeight });
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setFieldSize({ width, height });
    });
    observer.observe(field);
    return () => observer.disconnect();
  }, []);
  const drag = useRef<{ id: number; start: Position; origin: Position } | null>(null);
  const layout = arrange(team, catalog, formation, fieldSize, avatarWidth);

  return (
    <div className="roster">
      <div className="team-heading">
        <TeamMenu {...menu} menuState={menuState} setMenuState={setMenuState} />
        <div className="team-status">
          <div className="progress">
            {team.map((member, i) => <i key={i} aria-hidden="true" className={member ? "ball filled" : "ball"} />)}
            <span>{team.filter(Boolean).length} / {team.length}</span>
          </div>
        </div>
      </div>
      <div ref={portrait} className="portrait" data-preset={!!formation} data-shadows={shadows} role="group" aria-label="Team portrait"
        style={{ backgroundImage: `url("${import.meta.env.BASE_URL}${background.file}")`,
          ["--avatar-width" as string]: avatarWidth * 100 + "%" }}>
        {!hasMembers && (
          <button type="button" className="landing-button portrait-start" onClick={onStart}>
            <span aria-hidden="true">+</span> Pick your first Pokémon
          </button>
        )}
        {team.map((pokemon, idx) => {
          if (!pokemon) return null;
          const { width, position, airborne } = layout[idx]!;
          const { x, y } = avoidTrainer(portraitPosition(idx, position), width, fieldSize, avatarWidth);
          const move = (next: Position) => onMove(team.map((member, slot) => {
            const sprite = layout[slot];
            if (!member || !sprite) return null;
            const snapshot = formation ? { ...member, position: sprite.position, scale: sprite.width, airborne: sprite.airborne } : member;
            return slot === idx ? { ...snapshot, position: avoidTrainer(next, width, fieldSize, avatarWidth) } : snapshot;
          }));
          // Subtract the same fraction of the sprite so 100% lands flush with the edge.
          return (
            <button key={pokemon.id} className="member" data-airborne={airborne}
              aria-label={`Move ${pokemon.name}`} title="Drag or use arrow keys to move"
              style={{
                ["--layer" as string]: 35 - Math.round(width),
                width: width + "%", left: x + "%", top: y + "%",
                transform: `translate(-${x}%, -${y}%)`,
              }}
              onPointerDown={event => {
                if (event.button !== 0 || drag.current) return;
                event.currentTarget.setPointerCapture(event.pointerId);
                event.currentTarget.focus({ preventScroll: true });
                drag.current = {
                  id: event.pointerId, start: { x: event.clientX, y: event.clientY }, origin: { x, y },
                };
              }}
              onPointerMove={event => {
                const active = drag.current;
                if (!active || active.id !== event.pointerId) return;
                const sprite = event.currentTarget;
                const field = sprite.parentElement!;
                move({
                  x: clamp(active.origin.x + 100 * (event.clientX - active.start.x) / (field.clientWidth - sprite.offsetWidth)),
                  y: clamp(active.origin.y + 100 * (event.clientY - active.start.y) / (field.clientHeight - sprite.offsetHeight)),
                });
              }}
              onLostPointerCapture={event => {
                if (drag.current?.id === event.pointerId) drag.current = null;
              }}
              onKeyDown={event => {
                const delta = directions[event.key];
                if (!delta) return;
                event.preventDefault();
                const step = event.shiftKey ? 5 : 1;
                move({ x: clamp(x + delta[0] * step), y: clamp(y + delta[1] * step) });
              }}>
              <img src={pokemon.imageUrl} alt="" draggable={false} />
            </button>
          );
        })}
      </div>
      <div className="portrait-tools">
        {hasMembers && <FormationCarousel formation={formation} onSelect={onFormation} />}
        <div className="portrait-controls">
          <button className="change-background" aria-label="Change background" title="Change background"
            onClick={() => setScene(current => (current + 1) % backgrounds.length)}>
            <img alt="" src={import.meta.env.BASE_URL + background.file} />
            <span aria-live="polite">{background.name}</span>
            <span aria-hidden="true">&#x21bb;</span>
          </button>
          <button className="shadow-toggle" role="switch" aria-checked={shadows}
            onClick={() => setShadows(value => !value)}>
            Shadows
          </button>
          <AvatarSize value={avatarSize} onChange={onResize} />
        </div>
      </div>
      {hasMembers && (
        <div className="portrait-actions">
          <button type="button" className="save-action" disabled={(menu.isSaved && !menu.dirty) || menuState === "save" || menuState === "rename"}
            onClick={() => menu.selectedName ? menu.saveTeam() : setMenuState("save")}>
            {menu.isSaved && !menu.dirty ? "Saved" : "Save team"}
          </button>
          <button type="button" className="landing-button" disabled={exporting} onClick={download}>
            {exporting ? "Preparing PNG…" : "Download portrait"}
          </button>
          {exportError && <p role="alert">Couldn’t download the portrait. Check that the artwork has loaded and try again.</p>}
        </div>
      )}
    </div>
  );
}
