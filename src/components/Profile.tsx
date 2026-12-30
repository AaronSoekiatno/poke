import { useEffect, useRef, useState } from "react";
import type { DexEntry } from "../types";
import { myTeams, unpublish } from "../services/ranking";
import { backgrounds } from "../services/teamLink";
import { portraitFile } from "../services/exportPortrait";
import { SharePortrait } from "./SharePortrait";
import { PublishedPortrait } from "./PublishedPortrait";

type Teams = Awaited<ReturnType<typeof myTeams>>;

export function Profile({ catalog, customize }: { catalog: DexEntry[]; customize: () => void }) {
  const [teams, setTeams] = useState<Teams>();
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failedRemoval, setFailedRemoval] = useState<string>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    setFailed(false);
    setTeams(undefined);
    myTeams(catalog).then(rows => {
      if (active) setTeams(rows);
    }).catch(() => {
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, [catalog, refresh]);

  async function remove(entry: Teams[number]) {
    if (!window.confirm("Unpublish “" + entry.name + "”? Its ranking will be retired. Your local saves will stay intact.")) return;
    setFailedRemoval(undefined);
    setBusy(true);
    try {
      await unpublish(entry.id);
      setRefresh(value => value + 1);
    } catch {
      setFailedRemoval(entry.id);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <div className="published-heading">
      <h2>My published teams</h2>
      {teams && <span>{teams.length}</span>}
    </div>
    {failed && <><p role="alert">Could not load your teams.</p>
      <button className="landing-button" onClick={() => setRefresh(refresh + 1)}>Retry</button></>}
    {teams?.length === 0 && <div className="profile-empty">
      <p>Publish your first team to see how it ranks.</p>
      <button className="landing-button" onClick={customize}>Build a team</button>
    </div>}
    {!teams && !failed && <div className="placeholder published-grid" aria-hidden="true">
      <article className="rank-card"><div className="portrait" /><i /><i /></article>
    </div>}
    <div className="published-grid">
      {teams?.map(entry => <PublishedCard key={entry.id} entry={entry} catalog={catalog}
        busy={busy} failed={failedRemoval === entry.id} remove={() => remove(entry)} />)}
    </div>
  </>;
}

function PublishedCard({ entry, catalog, busy, failed, remove }: {
  entry: Teams[number]; catalog: DexEntry[]; busy: boolean; failed: boolean; remove: () => void;
}) {
  const portrait = useRef<HTMLDivElement>(null);
  const total = entry.wins + entry.losses;
  function renderFile() {
    return portraitFile(portrait.current!, backgrounds[entry.scene].file, entry.name,
      0.14 * entry.avatarSize / 100, entry.trainer);
  }

  return <article className="rank-card">
    <PublishedPortrait entry={entry} catalog={catalog} portrait={portrait} />
    <h3>{entry.name}</h3>
    <dl>
      <div><dt>Global rank</dt><dd>#{entry.global_rank} / {entry.total}</dd></div>
      <div><dt>Win rate</dt><dd>{total ? Math.round(entry.wins * 100 / total) + "%" : "—"}</dd></div>
      <div><dt>Wins</dt><dd>{entry.wins}</dd></div>
      <div><dt>Losses</dt><dd>{entry.losses}</dd></div>
      <div><dt>Total votes</dt><dd>{total}</dd></div>
    </dl>
    <footer>
      <SharePortrait snapshot={entry} renderFile={renderFile} />
      <button className="rank-skip" disabled={busy} onClick={remove}>Unpublish</button>
    </footer>
    {failed && <p role="alert">Could not unpublish this team. Try again.</p>}
  </article>;
}
