import { useEffect, useState } from "react";
import { dailyVoteCount } from "../services/ranking";

const goal = 20;

export function useDailyVotes(lastVote?: string) {
  const [count, setCount] = useState<number | null>();
  useEffect(() => {
    let request = 0;
    let timer: number;
    function refresh() {
      const current = ++request;
      dailyVoteCount().then(
        value => { if (current === request) setCount(value); },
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
    refresh();
    document.addEventListener("visibilitychange", resume);
    return () => {
      request++;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [lastVote]);
  return count;
}

export function DailyGoal({ count }: { count: number | null | undefined }) {
  if (count === null) return <div className="daily-goal">Daily progress unavailable</div>;
  const complete = count !== undefined && count >= goal;
  const progress = Math.min(count ?? 0, goal);
  return <div className="daily-goal" data-complete={complete}>
    <span>{complete ? "Goal reached!" : "Daily goal"}</span>
    <div className="daily-track" role="progressbar" aria-label="Daily voting goal"
      aria-valuemin={0} aria-valuemax={goal} aria-valuenow={count === undefined ? undefined : progress}
      aria-valuetext={count === undefined ? "Loading" : `${count} votes today, goal ${goal}`}>
      <div style={{ width: progress / goal * 100 + "%" }} />
    </div>
    <span aria-live="polite">{count === undefined ? "…" : progress} / {goal}</span>
  </div>;
}
