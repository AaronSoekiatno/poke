import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { DailyGoal, goal, useDailyVotes } from "./DailyGoal";
import { playHandheld } from "../services/handheldAudio";
import { thumbnailUrl } from "../services/thumbnail";
import type { DexEntry } from "../types";
import { PublishedPortrait } from "./PublishedPortrait";
import { hasRankingPool, nextMatch, reportTeam, vote } from "../services/ranking";
import { backgrounds, type SharedTeam } from "../services/teamLink";

const GoalDialog = lazy(() => import("./GoalDialog"));
const rankingQuestion = "Which team has the better lineup?";

async function fetchMatch(catalog: DexEntry[], previous?: string) {
  const next = await nextMatch(catalog, previous);
  if (!next) {
    const enough = await hasRankingPool().catch(() => null);
    return enough === false ? "short" as const : null;
  }
  const urls = new Set(next.pair.flatMap(entry => [
    import.meta.env.BASE_URL + backgrounds[entry.scene].file,
    ...entry.team.flatMap(p => p ? [thumbnailUrl(p.id)] : []),
  ]));
  const images = Array.from(urls, url => {
    const image = new Image();
    image.src = url;
    return image.decode?.();
  });
  // Give the browser time to decode the portraits without blocking on a stalled asset.
  let timer: number | undefined;
  await Promise.race([
    Promise.allSettled(images),
    new Promise(resolve => { timer = window.setTimeout(resolve, 500); }),
  ]);
  window.clearTimeout(timer);
  return next;
}

export function RankPlaceholder() {
  return <div className="placeholder" aria-hidden="true">
    <div className="build-intro">
      <h1>{rankingQuestion}</h1>
      <p>Pick a team. Your choice stays for the next round.</p>
      <div className="goal-space" />
    </div>
    <div className="rank-pair">
      {[0, 1].map(side => <div className="rank-card" key={side}>
        <div className="portrait" />
        <div className="rank-caption"><i /></div>
      </div>)}
    </div>
    <div className="rank-footer"><i /></div>
  </div>;
}

type Match = Awaited<ReturnType<typeof fetchMatch>>;
type Failure = "limited" | "offline";
function failure(reason: { code?: string } | null): Failure {
  return reason?.code === "PT429" ? "limited" : "offline";
}
const limitMessage = "Please wait a minute before trying again.";
export function Rank({ catalog, onBuild }: { catalog: DexEntry[]; onBuild?: () => void }) {
  const [lastVote, setLastVote] = useState<{ id: string; champion: SharedTeam; advanceAt: number }>();
  const [goalVote, setGoalVote] = useState<string>();
  const count = useDailyVotes(lastVote?.id, setGoalVote);
  const [match, setMatch] = useState<Match>();
  const [advancing, setAdvancing] = useState(false);
  const [failed, setFailed] = useState<Failure>();
  const [request, setRequest] = useState<{ previous?: string }>({});
  const upcoming = useRef<Promise<Match | Failure> | null>(null);
  const showGoal = !!onBuild && count === goal;
  useEffect(() => {
    if (!showGoal && goalVote) setGoalVote(undefined);
  }, [showGoal, goalVote]);
  useEffect(() => {
    let active = true;
    const pending = upcoming.current ??= fetchMatch(catalog, request.previous).catch(failure);
    pending.then(value => {
      if (!active) return;
      upcoming.current = null;
      setAdvancing(false);
      if (value === "offline" || value === "limited") setFailed(value);
      else setMatch(value);
    });
    return () => { active = false; };
  }, [catalog, request]);

  const load = useCallback((previous?: string) => {
    setFailed(undefined);
    setAdvancing(true);
    setRequest({ previous });
  }, []);

  useEffect(() => {
    if (!lastVote) return;
    // Count from the click, but never advance an unconfirmed vote.
    const timer = window.setTimeout(() => load(lastVote.id), Math.max(0, lastVote.advanceAt - performance.now()));
    return () => window.clearTimeout(timer);
  }, [lastVote, load]);

  let content;
  if (match && match !== "short") {
    content = <MatchView key={match.id} matchup={match.id} pair={match.pair} catalog={catalog} count={count} advancing={advancing} failed={failed}
      focusFirst={!!request.previous && request.previous !== match.id} advance={() => load(match.id)}
      submit={async side => {
        const advanceAt = performance.now() + 2000;
        setFailed(undefined);
        const result = await vote(match, side);
        setLastVote({ id: match.id, champion: match.pair[side], advanceAt });
        upcoming.current = fetchMatch(catalog, match.id).catch(failure);
        return result;
      }} />;
  } else if ((failed || match !== undefined) && !advancing) {
    content = <div className="build-intro">
      {failed ? <p role="alert">{failed === "limited" ? limitMessage : "Could not load a matchup. Check your connection."}</p> :
        <h1>{match === "short" ? "More teams are needed to start ranking." :
          request.previous && request.previous !== lastVote?.id ? "No other matchups right now." : "You’re all caught up!"}</h1>}
      <DailyGoal count={count} />
      <button className="landing-button" onClick={() => load()}>Try again</button>
    </div>;
  } else content = <RankPlaceholder />;
  return <>
    {content}
    {showGoal && lastVote && goalVote === lastVote.id && <Suspense fallback={null}>
      <GoalDialog champion={lastVote.champion} catalog={catalog}
        onBuild={onBuild} dismiss={() => setGoalVote(undefined)} />
    </Suspense>}
  </>;
}

type Result = { left: number; total: number };
function MatchView({ matchup, pair, catalog, count, advancing, failed, focusFirst, submit, advance }: {
  matchup: string; pair: (SharedTeam & { id: string })[]; catalog: DexEntry[]; count: number | null | undefined; focusFirst: boolean;
  advancing: boolean; failed?: Failure;
  submit: (side: number) => Promise<Result>; advance: () => void;
}) {
  const [result, setResult] = useState<(Result & { side: number })>();
  const [reported, setReported] = useState<string[]>([]);
  const [reportError, setReportError] = useState("");
  async function report(team: SharedTeam & { id: string }) {
    if (!window.confirm("Report “" + team.name + "” for an inappropriate name?")) return;
    setReportError("");
    try {
      await reportTeam(matchup, team.id);
      setReported(previous => [...previous, team.id]);
    } catch {
      setReportError("Could not send the report. Please try again later.");
    }
  }
  const [voteFailed, setVoteFailed] = useState<Failure | "expired">();
  const [busy, setBusy] = useState(false);
  const first = useRef<HTMLButtonElement>(null);
  const choice = result?.side ?? null;
  const left = result?.left ?? 0;
  useEffect(() => {
    if (focusFirst && document.activeElement === document.body) first.current?.focus({ preventScroll: true });
  }, [focusFirst]);

  async function choose(side: number) {
    if (advancing || busy || result) return;
    setVoteFailed(undefined);
    setBusy(true);
    playHandheld("vote");
    try {
      setResult({ ...await submit(side), side });
    } catch (error) {
      const reason = error as { message?: string; code?: string } | null;
      setVoteFailed(reason?.message === "Matchup unavailable" || reason?.code === "23505" ?
        "expired" : failure(reason));
    } finally {
      setBusy(false);
    }
  }
  return <>
    <div className="build-intro">
      <h1>{rankingQuestion}</h1>
      <p>{result ? result.total + (result.total === 1 ? " vote" : " votes") + " in this matchup" : "Pick a team. Your choice stays for the next round."}</p>
      <DailyGoal count={count} />
    </div>
    <div className="rank-pair" aria-busy={advancing}>
      {pair.map((entry, side) => {
        const percent = side ? 100 - left : left;
        return <div className="rank-card" key={side} data-picked={choice === side}>
          <PublishedPortrait entry={entry} catalog={catalog} />
          <div className="rank-caption" aria-live="polite">
            <strong>{entry.name}</strong>
            <button className="report-team" type="button" disabled={reported.includes(entry.id)}
              title="Report name" aria-label={"Report " + entry.name} onClick={() => report(entry)}>
              {reported.includes(entry.id) ? "Reported" : "⚑"}
            </button>
            {choice === side && <span>Your choice</span>}
            {choice !== null && <b>{percent}%</b>}
          </div>
          {choice !== null && <div className="rank-meter"><i style={{ width: percent + "%" }} /></div>}
          <button type="button" aria-label={"Vote for " + entry.name}
            aria-description={entry.team.map(p => p?.name).join(", ")}
            ref={side === 0 ? first : undefined} disabled={choice !== null || busy || advancing || voteFailed === "expired"}
            onClick={() => choose(side)} />
        </div>;
      })}
      <span className="versus" aria-hidden="true">VS</span>
    </div>
    <div className="rank-footer">
      {reportError && <p role="alert">{reportError}</p>}
      {failed && <p role="alert">{failed === "limited" ? limitMessage : "Could not load the next matchup. Try again."}</p>}
      {voteFailed && !advancing && !failed && <p role="alert">
        {voteFailed === "expired" ? "This matchup expired or is no longer available." :
          voteFailed === "limited" ? limitMessage : "Vote could not be confirmed. Retry or skip this matchup."}
      </p>}
      {(choice === null || failed) && <button type="button" className="rank-skip"
        disabled={busy || advancing} onClick={advance}>
        {failed ? "Retry" : "Skip"}
      </button>}
    </div>
  </>;
}
