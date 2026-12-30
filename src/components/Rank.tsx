import { useEffect, useRef, useState } from "react";
import { DailyGoal, useDailyVotes } from "./DailyGoal";
import { playHandheld } from "../services/handheldAudio";
import { thumbnailUrl } from "../services/thumbnail";
import type { DexEntry } from "../types";
import { PublishedPortrait } from "./PublishedPortrait";
import { nextMatch, reportTeam, vote } from "../services/ranking";
import { backgrounds, type SharedTeam } from "../services/teamLink";

async function fetchMatch(catalog: DexEntry[], previous?: string) {
  const next = await nextMatch(catalog, previous);
  if (!next) return null;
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
      <h1>Which team dynamic is better?</h1>
      <p>Choose a portrait to vote.</p>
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

type Match = Awaited<ReturnType<typeof nextMatch>>;
export function Rank({ catalog }: { catalog: DexEntry[] }) {
  const [lastVote, setLastVote] = useState<string>();
  const count = useDailyVotes(lastVote);
  const [match, setMatch] = useState<Match>();
  const [advancing, setAdvancing] = useState(false);
  const [failed, setFailed] = useState(false);
  const [request, setRequest] = useState<{ previous?: string }>({});
  const upcoming = useRef<Promise<Match | undefined> | null>(null);
  useEffect(() => {
    let active = true;
    const pending = upcoming.current ??= fetchMatch(catalog, request.previous).catch(() => undefined);
    pending.then(value => {
      if (!active) return;
      upcoming.current = null;
      setFailed(value === undefined);
      setAdvancing(false);
      if (value !== undefined) setMatch(value);
    });
    return () => { active = false; };
  }, [catalog, request]);

  function load(previous?: string) {
    setFailed(false);
    setAdvancing(true);
    setRequest({ previous });
  }
  if (!match && (failed || match === null) && !advancing) return <div className="build-intro">
    {failed && <p role="alert">Could not load a matchup.</p>}
    <DailyGoal count={count} />
    <button className="landing-button" onClick={() => load()}>Try again</button>
  </div>;
  if (!match) return <RankPlaceholder />;
  return <MatchView key={match.id} matchup={match.id} pair={match.pair} catalog={catalog} count={count} advancing={advancing} failed={failed}
    focusFirst={!!request.previous && request.previous !== match.id} advance={() => load(match.id)}
    submit={async side => {
      const result = await vote(match, side);
      setLastVote(match.id);
      upcoming.current = fetchMatch(catalog, match.id).catch(() => undefined);
      return result;
    }} />;
}

type Result = { left: number; total: number };
function MatchView({ matchup, pair, catalog, count, advancing, failed, focusFirst, submit, advance }: {
  matchup: string; pair: (SharedTeam & { id: string })[]; catalog: DexEntry[]; count: number | null | undefined; focusFirst: boolean;
  advancing: boolean; failed: boolean;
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
  const [voteFailed, setVoteFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const action = useRef<HTMLButtonElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  const choice = result?.side ?? null;
  const left = result?.left ?? 0;
  useEffect(() => {
    if (result) action.current?.focus({ preventScroll: true });
    else if (focusFirst) first.current?.focus({ preventScroll: true });
  }, [result, focusFirst]);

  async function choose(side: number) {
    if (advancing || busy || result) return;
    setVoteFailed(false);
    setBusy(true);
    playHandheld("vote");
    try {
      setResult({ ...await submit(side), side });
    } catch {
      setVoteFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return <>
    <div className="build-intro">
      <h1>Which team dynamic is better?</h1>
      <p>{result ? result.total + (result.total === 1 ? " vote" : " votes") + " in this matchup" : "Choose a portrait to vote."}</p>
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
            ref={side === 0 ? first : undefined} disabled={choice !== null || busy || advancing}
            onClick={() => choose(side)} />
        </div>;
      })}
      <span className="versus" aria-hidden="true">VS</span>
    </div>
    <div className="rank-footer">
      {reportError && <p role="alert">{reportError}</p>}
      {failed && <p role="alert">Could not load the next matchup. Try again.</p>}
      {voteFailed && !advancing && !failed && <p role="alert">Vote could not be confirmed. Retry or skip this matchup.</p>}
      <button type="button" className={choice === null ? "rank-skip" : "landing-button"} ref={action}
        disabled={busy || advancing} onClick={advance}>
        {choice === null ? "Skip" : "Next matchup"}
      </button>
    </div>
  </>;
}
