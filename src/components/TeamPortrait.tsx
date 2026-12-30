import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { DexEntry, Position, Team } from "../types";
import { arrange, type Formation } from "../services/formations";
import { backgrounds } from "../services/teamLink";
import type { Trainer } from "../services/trainer";
import { TrainerSprite } from "./TrainerSprite";
import { thumbnail } from "../services/thumbnail";
import spritePadding from "../services/spritePadding.json";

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

interface PortraitProps {
  portrait: RefObject<HTMLDivElement | null>;
  team: Team;
  catalog: DexEntry[] | null;
  formation: Formation | null;
  trainer?: Trainer;
  avatarWidth: number;
  scene: number;
  locked?: boolean;
  onMove?: (team: Team) => void;
  onStart?: () => void;
}

export function TeamPortrait({ portrait, team, catalog, formation, trainer, avatarWidth, scene, locked, onMove, onStart }: PortraitProps) {
  const background = backgrounds[scene];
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
  useLayoutEffect(() => {
    if (locked) drag.current = null;
  }, [locked]);
  const layout = arrange(team, catalog, formation, fieldSize, avatarWidth);

  return (
    <div ref={portrait} className="portrait" data-preset={!!formation && !locked} role="group" aria-label="Team portrait"
      style={{ backgroundImage: `url("${import.meta.env.BASE_URL}${background.file}")`,
        ["--avatar-width" as string]: avatarWidth * 100 + "%" }}>
      <TrainerSprite trainer={trainer} />
      {onStart && !team.some(Boolean) && (
        <button type="button" className="landing-button portrait-start" onClick={onStart}>
          <span aria-hidden="true">+</span> Pick your first Pokémon
        </button>
      )}
      {team.map((pokemon, idx) => {
        if (!pokemon) return null;
        const { width, position, airborne } = layout[idx]!;
        const { x, y } = avoidTrainer(portraitPosition(idx, position), width, fieldSize, avatarWidth);
        const style = {
          ["--layer" as string]: 35 - Math.round(width),
          // Put the center just above the last visible pixel and keep the ellipse inside the sprite box.
          ["--shadow-center" as string]: Math.max(4, (spritePadding[pokemon.id - 1] ?? 7) + 1) + "%",
          width: width + "%", left: x + "%", top: y + "%",
          transform: `translate(-${x}%, -${y}%)`,
        };
        if (!onMove || locked) return (
          <span className="member" key={pokemon.id} data-airborne={airborne} style={style}>
            {locked ? <img src={pokemon.imageUrl} alt={pokemon.name} draggable={false} /> :
              <span className="rank-sprite" data-thumbnail={pokemon.id} style={thumbnail(pokemon.id)} />}
          </span>
        );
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
            style={style}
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
  );
}
