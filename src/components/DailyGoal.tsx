import { useEffect, useRef, useState } from "react";
import { dailyVoteCount } from "../services/ranking";

export const goal = 10;

export function useDailyVotes(lastVote?: string, onGoal?: (match: string) => void) {
  const [count, setCount] = useState<number | null>();
  const completed = useRef(false);
  useEffect(() => {
    let request = 0;
    let timer: number;
    function refresh(vote?: string) {
      const current = ++request;
      dailyVoteCount().then(
        value => {
          if (current !== request) return;
          setCount(value);
          // Only a confirmed vote can trigger the dialog. Other refreshes just sync progress.
          if (vote && value === goal && !completed.current) onGoal?.(vote);
          completed.current = value >= goal;
        },
        () => { if (current === request) setCount(null); },
      );
      window.clearTimeout(timer);
      const midnight = new Date();
      midnight.setHours(24, 0, 0, 0);
      timer = window.setTimeout(refresh, midnight.getTime() - Date.now());
    }
    function resume() {
      if (!document.hidden) refresh();
    }
    refresh(lastVote);
    document.addEventListener("visibilitychange", resume);
    return () => {
      request++;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [lastVote, onGoal]);
  return count;
}

export function DailyGoal({ count }: { count: number | null | undefined }) {
  if (count == null) return null;
  const complete = count >= goal;
  const progress = Math.min(count, goal);
  return <div className="daily-goal" data-complete={complete}>
    <span>Daily goal</span>
    <div className="daily-track" role="progressbar" aria-label="Daily voting goal"
      aria-valuemin={0} aria-valuemax={goal} aria-valuenow={progress}
      aria-valuetext={`${count} votes today, goal ${goal}`}>
      <div style={{ width: progress / goal * 100 + "%" }} />
    </div>
    <span aria-live="polite">{progress} / {goal}</span>
  </div>;
}
