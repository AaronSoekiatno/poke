import { useEffect, useState } from "react";
import type { DexEntry } from "../types";
import { myTeams, unpublish } from "../services/ranking";
import { teamLink } from "../services/teamLink";
import { PublishedPortrait } from "./PublishedPortrait";

type Teams = Awaited<ReturnType<typeof myTeams>>;

export function Profile({ catalog, name, customize }: { catalog: DexEntry[]; name: string; customize: () => void }) {
  const [teams, setTeams] = useState<Teams>();
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [shared, setShared] = useState("");
  useEffect(() => {
    let active = true;
    setError("");
    setTeams(undefined);
    myTeams(catalog).then(rows => {
      if (active) setTeams(rows);
    }).catch(() => {
      if (active) setError("Couldn’t load your teams.");
    });
    return () => { active = false; };
  }, [catalog, refresh]);

  async function remove(entry: Teams[number]) {
    if (!window.confirm("Unpublish “" + entry.name + "”? Its ranking will be retired. Your local saves will stay intact.")) return;
    setBusy(true);
    try {
      await unpublish(entry.id);
      setRefresh(value => value + 1);
    } catch {
      setError("Couldn’t unpublish your team.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <div className="build-intro">
      <h1>{name}</h1>
      <p>My published teams</p>
    </div>
    {error && <p role="alert">{error} <button className="landing-button" onClick={() => setRefresh(refresh + 1)}>Retry</button></p>}
    {!teams && !error && <p role="status">Loading rankings…</p>}
    {teams?.length === 0 && <div className="rank-footer">
      <p>Publish your first team to see how it ranks.</p>
      <button className="landing-button" onClick={customize}>Customize</button>
    </div>}
    <div className="published-grid">
      {teams?.map(entry => {
        const total = entry.wins + entry.losses;
        const link = teamLink(entry);
        return <article className="rank-card" key={entry.id}>
          <PublishedPortrait entry={entry} catalog={catalog} />
          <h2>{entry.name}</h2>
          <dl>
            <div><dt>Global rank</dt><dd>#{entry.global_rank} / {entry.total}</dd></div>
            <div><dt>Win rate</dt><dd>{total ? Math.round(entry.wins * 100 / total) + "%" : "—"}</dd></div>
            <div><dt>Wins</dt><dd>{entry.wins}</dd></div>
            <div><dt>Losses</dt><dd>{entry.losses}</dd></div>
            <div><dt>Total votes</dt><dd>{total}</dd></div>
          </dl>
          <footer>
            <button className="landing-button share-action" onClick={async () => {
              try {
                await navigator.clipboard.writeText(link);
                setShared(entry.id);
              } catch { window.prompt("Copy team link", link); }
            }}>{shared === entry.id ? "Link copied" : "Share"}</button>
            <button className="rank-skip" disabled={busy} onClick={() => remove(entry)}>Unpublish</button>
          </footer>
        </article>;
      })}
    </div>
  </>;
}
