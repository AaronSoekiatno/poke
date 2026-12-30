import { useLayoutEffect, useRef } from "react";
import { goal } from "./DailyGoal";

export default function GoalDialog({ onBuild, dismiss, keepVoting }: {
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

  return <dialog ref={dialog} className="goal-dialog" aria-labelledby="goal-title" aria-describedby="goal-description"
    onCancel={dismiss} onClick={event => { if (event.target === event.currentTarget) dismiss(); }}>
    <div>
      <span className="goal-badge">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none">
          <path d="M4 10l4 4 8-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {goal} votes today
      </span>
      <h2 id="goal-title">Daily goal complete!</h2>
      <p id="goal-description">Which six would you pick? Build your own team and see how it looks.</p>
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
