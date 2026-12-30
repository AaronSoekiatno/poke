import type { DexEntry } from "../types";
import { client } from "./auth";
import { readTeamData, teamData, type SharedTeam } from "./teamLink";

export const configured = !!client;
type RecordData = { id: string; snapshot: { data: unknown } };
type Match = { id: string; pair: RecordData[] };
type Tally = { team_a: string; votes_a: number; total: number };
type Stats = { wins: number; losses: number; global_rank: number; total: number };

async function rpc<T>(method: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!client) throw new Error("Ranking is offline.");
  const { data, error } = await client.rpc(method, args);
  if (error) throw error;
  return data as T;
}

function decode(row: RecordData, catalog: DexEntry[]) {
  const team = readTeamData(row.snapshot.data, catalog);
  if (!team || !team.team.every(Boolean)) throw new Error("Invalid published team");
  return { ...team, id: row.id };
}

export function publish(snapshot: SharedTeam) {
  return rpc<string>("publish_team", { p_data: teamData(snapshot) });
}

export function reportTeam(matchup: string, team: string) {
  return rpc<void>("report_team", { p_matchup: matchup, p_team: team });
}

export function unpublish(id: string) {
  return rpc<void>("unpublish_team", { p_team: id });
}

export function dailyVoteCount() {
  return rpc<number>("daily_vote_count", { p_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
}

export async function myTeams(catalog: DexEntry[]) {
  const rows = await rpc<(RecordData & Stats)[]>("my_ranked_teams");
  return rows.map(row => ({ ...row, ...decode(row, catalog) }));
}

export function hasRankingPool() {
  return rpc<boolean>("has_ranking_pool");
}

export async function nextMatch(catalog: DexEntry[], previous?: string) {
  const match = await rpc<Match | null>("next_matchup", { p_previous: previous ?? null });
  if (!match) return null;
  return { id: match.id, pair: match.pair.map(row => decode(row, catalog)) };
}

export async function vote(match: NonNullable<Awaited<ReturnType<typeof nextMatch>>>, side: number) {
  const tally = await rpc<Tally>("cast_vote", { p_matchup: match.id, p_winner: match.pair[side].id });
  const left = match.pair[0].id === tally.team_a ? tally.votes_a : tally.total - tally.votes_a;
  return { left: Math.round(100 * left / tally.total), total: tally.total };
}
