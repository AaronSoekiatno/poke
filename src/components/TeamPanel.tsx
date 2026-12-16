import { useRef } from "react";
import type { DexEntry, Position, Team } from "../types";

interface Props {
  team: Team;
  catalog: DexEntry[] | null;
  onMove: (slot: number, position: Position) => void;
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

const directions: Record<string, number[]> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
};

export function TeamPanel({ team, catalog, onMove }: Props) {
  const drag = useRef<{ id: number; start: Position; origin: Position } | null>(null);

  return (
    <div className="roster">
      <div className="team-heading">
        <h1>My Team</h1>
        <div className="progress" aria-hidden="true">
          {team.map((member, i) => <i key={i} className={member ? "ball filled" : "ball"} />)}
        </div>
        <span>{team.filter(Boolean).length} / {team.length}</span>
      </div>
      <div className="portrait" role="group" aria-label="Team portrait">
        {team.map((pokemon, idx) => {
          if (!pokemon) return null;
          // One metre occupies 13% of the field. Keep extreme sizes playable.
          const heightDm = catalog?.find(entry => entry.id === pokemon.id)?.heightDm ?? 10;
          const width = Math.min(34, Math.max(5, heightDm * 13 / 10));
          const { x, y } = portraitPosition(idx, pokemon.position);
          // Subtract the same fraction of the sprite so 100% lands flush with the edge.
          return (
            <button key={pokemon.id} className="member"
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
                onMove(idx, {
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
                onMove(idx, { x: clamp(x + delta[0] * step), y: clamp(y + delta[1] * step) });
              }}>
              <img src={pokemon.imageUrl} alt="" draggable={false} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
