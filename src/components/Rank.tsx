import { useEffect, useRef, useState } from "react";
import { DailyGoal, useDailyVotes } from "./DailyGoal";
import { playHandheld } from "../services/handheldAudio";
import { thumbnailUrl } from "../services/thumbnail";
import type { DexEntry } from "../types";
import { PublishedPortrait } from "./PublishedPortrait";
import { nextMatch, vote } from "../services/ranking";
import type { SharedTeam } from "../services/teamLink";

function preload(pair: SharedTeam[]) {
  const sheets = new Set(pair.flatMap(entry => entry.team.flatMap(p => p ? [thumbnailUrl(p.id)] : [])));
  for (const url of sheets) new Image().src = url;
}

type Match = Awaited<ReturnType<typeof nextMatch>>;
export function Rank({ catalog }: { catalog: DexEntry[] }) {
  const [lastVote, setLastVote] = useState<string>();
  const count = useDailyVotes(lastVote);
  const [match, setMatch] = useState<Match>();
  const [failed, setFailed] = useState(false);
  const [request, setRequest] = useState<{ previous?: string }>({});
  const upcoming = useRef<Promise<Match | undefined> | null>(null);
  useEffect(() => {
    let active = true;
    const pending = upcoming.current ??= nextMatch(catalog, request.previous).catch(() => undefined);
    pending.then(value => {
      if (!active) return;
      upcoming.current = null;
      setFailed(value === undefined);
      setMatch(value);
    });
    return () => { active = false; };
  }, [catalog, request]);

  function load(previous?: string) {
    setFailed(false);
    setMatch(undefined);
    setRequest({ previous });
  }
  if (failed || match === null) return <div className="build-intro">
    <h1>{failed ? "Couldn’t load teams" : "No more matchups right now"}</h1>
    <DailyGoal count={count} />
    {!failed && <p>Check back for new teams. Your own teams stay out of your voting pool.</p>}
    <button className="landing-button" onClick={() => load()}>Try again</button>
  </div>;
  if (!match) return <p role="status">Loading matchup...</p>;
  return <MatchView key={match.id} pair={match.pair} catalog={catalog} count={count} focusFirst={!!request.previous} advance={() => load(match.id)}
    submit={async side => {
      const result = await vote(match, side);
      setLastVote(match.id);
      upcoming.current = nextMatch(catalog, match.id).then(next => {
        if (next) preload(next.pair);
        return next;
      }).catch(() => undefined);
      return result;
    }} />;
}

type Result = { left: number; total: number };
function MatchView({ pair, catalog, count, focusFirst, submit, advance }: {
  pair: SharedTeam[]; catalog: DexEntry[]; count: number | null | undefined; focusFirst: boolean;
  submit: (side: number) => Promise<Result>; advance: () => void;
}) {
  const [result, setResult] = useState<(Result & { side: number })>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const action = useRef<HTMLButtonElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  const choice = result?.side ?? null;
  const left = result?.left ?? 0;
  useEffect(() => {
    if (result) action.current?.focus({ preventScroll: true });
    else if (focusFirst) first.current?.focus({ preventScroll: true });
  }, [result, focusFirst]);

  async function choose(side: number) {
    if (busy || result) return;
    setBusy(true);
    setError(false);
    playHandheld("vote");
    try {
      setResult({ ...await submit(side), side });
    } catch {
      setError(true);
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
    <div className="rank-pair">
      {pair.map((entry, side) => {
        const percent = side ? 100 - left : left;
        return <div className="rank-card" key={side} data-picked={choice === side}>
          <PublishedPortrait entry={entry} catalog={catalog} />
          <div className="rank-caption">
            <strong>{entry.name}</strong>
            {choice === side && <span>Your choice</span>}
            {choice !== null && <b>{percent}%</b>}
          </div>
          {choice !== null && <div className="rank-meter"><i style={{ width: percent + "%" }} /></div>}
          <button type="button" aria-label={"Vote for " + entry.name}
            aria-description={entry.team.map(p => p?.name).join(", ")}
            ref={side === 0 ? first : undefined} disabled={choice !== null || busy}
            onClick={() => choose(side)} />
        </div>;
      })}
      <span className="versus" aria-hidden="true">VS</span>
    </div>
    <div className="rank-footer">
      {error && <p role="alert">Vote could not be confirmed. Retry or skip this matchup.</p>}
      {busy && <p role="status">Saving vote...</p>}
      <span className="sr-only" role="status">{choice === null ? "Choose a team" :
        pair[0].name + " " + left + "%, " + pair[1].name + " " + (100 - left) + "%"}</span>
      <button type="button" className={choice === null ? "rank-skip" : "landing-button"} ref={action}
        disabled={busy} onClick={advance}>
        {choice === null ? "Skip" : "Next matchup"}
      </button>
    </div>
  </>;
}
