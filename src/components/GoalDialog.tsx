import { useLayoutEffect, useRef } from "react";
import { goal } from "./DailyGoal";
import { PublishedPortrait } from "./PublishedPortrait";
import type { SharedTeam } from "../services/teamLink";
import type { DexEntry } from "../types";

export default function GoalDialog({ champion, catalog, onBuild, dismiss, keepVoting }: {
  champion: SharedTeam; catalog: DexEntry[];
  onBuild: () => void; dismiss: () => void; keepVoting: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current!;
    // Give the voter a moment to see the matchup result.
    const timer = window.setTimeout(() => element.showModal(), 900);
    return () => {
      window.clearTimeout(timer);
      element.close();
    };
  }, []);

  return <dialog ref={dialog} className="goal-dialog" aria-labelledby="goal-title" aria-describedby="champion-name goal-description"
    onCancel={dismiss} onClick={event => { if (event.target === event.currentTarget) dismiss(); }}>
    <div>
      <span className="goal-badge">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none">
          <path d="M4 10l4 4 8-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Daily goal complete
      </span>
      <h2 id="goal-title">Your champion!</h2>
      <figure className="goal-champion">
        <PublishedPortrait entry={champion} catalog={catalog} />
        <figcaption id="champion-name">
          <svg aria-hidden="true" width="23" height="21" viewBox="0 0 24 22" fill="#ffd447" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
            <path d="M4 16 2 5l6 5 4-8 4 8 6-5-2 11zM4 19h16" />
          </svg>
          {champion.name}
        </figcaption>
      </figure>
      <p id="goal-description">You’ve ranked {goal} matchups today. Think you can build a better team?</p>
      <button className="landing-button" onClick={() => {
        dialog.current?.close();
        dismiss();
        onBuild();
      }}>Build my team</button>
      <button className="rank-skip" onClick={keepVoting}>Keep voting</button>
      <button className="login-close" aria-label="Close" onClick={dismiss}>×</button>
    </div>
  </dialog>;
}
