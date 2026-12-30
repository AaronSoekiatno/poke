// @vitest-environment node
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { expect, test } from "vitest";
import catalog from "../public/pokemon.json";
import { readTeamData } from "../src/services/teamLink";
import { starter } from "../src/services/trainer";

test("live ranking across registered and anonymous identities", async () => {
  const db = new PGlite();
  const alice = crypto.randomUUID(), bob = crypto.randomUUID(), guest = crypto.randomUUID();
  const secondGuest = crypto.randomUUID();
  const login = (id: string) => db.exec(`set role authenticated; set request.actor = '${id}'`);
  const call = async (fn: string, ...args: unknown[]) => {
    const sql = `select ${fn}(${args.map((_, i) => "$" + (i+1))}) as result`;
    return (await db.query<{result: any}>(sql, args)).rows[0].result;
  };
  const profile = async () => (await db.query("select * from my_ranked_teams()")).rows;
  const data = (name: string) => [1,name,[[1],[2],[3],[4],[5],[6]],0,0,90,1,true,starter];
  const publish = (name: string) => call("publish_team", JSON.stringify(data(name)));
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create table auth.users (id uuid primary key, is_anonymous boolean);
      create function auth.uid() returns uuid language sql as $$ select current_setting('request.actor')::uuid $$;
      insert into auth.users values ('${alice}',false), ('${bob}',false), ('${guest}',true), ('${secondGuest}',true);`);
    for (const file of ["20261221000100_ranking", "20261221000200_live_ranking", "20261221000300_starter_teams"])
      await db.exec(readFileSync("supabase/migrations/" + file + ".sql", "utf8"));
    await db.exec(readFileSync("supabase/migrations/20261221000700_ranking_safety.sql", "utf8"));
    await db.exec(readFileSync("supabase/migrations/20261221000900_ranking_availability.sql", "utf8"));
    await db.exec(readFileSync("supabase/migrations/20261221001000_error_counts.sql", "utf8"));
    await db.exec(readFileSync("supabase/migrations/20261230000100_king_of_the_hill.sql", "utf8"));
    await db.exec("set role anon");
    await expect(call("count_client_error","script")).rejects.toThrow(/permission denied/);
    await expect(call("next_matchup")).rejects.toThrow(/permission denied/);
    await login(guest);
    await expect(call("count_client_error","private message")).rejects.toThrow(/category/);
    await call("count_client_error","render");
    await expect(publish("Anonymous")).rejects.toThrow(/Sign in/);
    await login(alice);
    for (const bad of [[[1],[1],[2],[3],[4],[5]], [[1],[2]], [[1026],[2],[3],[4],[5],[6]]]) {
      const payload = data("Invalid");
      payload[2] = bad;
      await expect(call("publish_team", JSON.stringify(payload))).rejects.toThrow();
    }
    const a = await publish("First");
    await expect(publish("FIRST")).rejects.toThrow(/unique/);
    await login(bob);
    const b = await publish("Second");
    expect(await call("has_ranking_pool")).toBe(false);
    expect(await call("next_matchup")).toBeNull();
    await expect(call("unpublish_team", a)).rejects.toThrow();
    await login(guest);
    expect(await call("has_ranking_pool")).toBe(true);
    const match = await call("next_matchup");
    expect(match.pair.map((t: {id: string}) => t.id).sort()).toEqual([a,b].sort());
    expect(await call("next_matchup", match.id)).toBeNull();
    const duplicate = await call("next_matchup");
    await expect(call("cast_vote", match.id, guest)).rejects.toThrow();
    await login(alice);
    await expect(call("cast_vote", match.id, a)).rejects.toThrow();
    await login(guest);
    expect(await call("cast_vote", match.id, a)).toMatchObject({ total: 1 });
    expect(await call("cast_vote", match.id, a)).toMatchObject({ total: 1 });
    await expect(call("cast_vote", match.id, b)).rejects.toThrow();
    await expect(call("cast_vote", duplicate.id, a)).rejects.toThrow(/unique/);
    expect(await call("next_matchup")).toBeNull();
    await db.exec("reset role");
    expect((await db.query("select rating from team_ratings order by rating")).rows)
      .toEqual([{ rating: 984 }, { rating: 1016 }]);
    await login(alice);
    expect(await profile()).toMatchObject([{id:a, wins:1, losses:0, global_rank:1, total:2}]);
    await login(secondGuest);
    const expired = await call("next_matchup");
    await db.exec("reset role; update matchups set issued_at = now() - interval '1 hour', expires_at = now() - interval '1 minute' where voter_id = '" + secondGuest + "'");
    await login(secondGuest);
    await expect(call("cast_vote", expired.id, b)).rejects.toThrow(/unavailable/);
    const rematch = await call("next_matchup");
    const result = await call("cast_vote", rematch.id, a);
    expect(result.total).toBe(2);
    expect(result.votes_a).toBe(result.team_a === a ? 2 : 0);
    await login(alice);
    const c = await publish("Third");
    await login(guest);
    // The original winner stays in its display slot. With only three teams
    // the third vote exhausts the pool, even when the chosen side changes.
    const ids = (round: { pair: { id: string }[] }) => round.pair.map(t => t.id);
    const side = ids(match).indexOf(a);
    await db.exec("begin");
    const defended = await call("next_matchup", match.id);
    expect(ids(defended)[side]).toBe(a);
    expect(ids(defended)[1 - side]).toBe(c);
    await call("cast_vote", defended.id, c);
    const upset = await call("next_matchup", defended.id);
    expect(ids(upset)[1 - side]).toBe(c);
    expect(ids(upset)[side]).toBe(b);
    await call("cast_vote", upset.id, b);
    expect(await call("next_matchup", upset.id)).toBeNull();
    await db.exec("rollback");

    await db.exec("begin");
    const defense = await call("next_matchup", match.id);
    await call("cast_vote", defense.id, a);
    // A has no valid opponents, but B and C can still compete.
    expect(ids(await call("next_matchup", defense.id)).sort()).toEqual([b,c].sort());
    await db.exec("rollback");

    await db.exec("begin");
    await login(alice);
    const d = await publish("Fourth");
    await login(guest);
    const skipped = await call("next_matchup", match.id);
    const replacement = await call("next_matchup", skipped.id);
    expect(ids(replacement)[side]).toBe(a);
    expect([ids(skipped)[1 - side], ids(replacement)[1 - side]].sort()).toEqual([c,d].sort());
    const another = await call("next_matchup", replacement.id);
    expect(ids(another)).toEqual(ids(skipped));
    await call("cast_vote", another.id, a);
    expect(ids(await call("next_matchup", another.id))).toEqual(ids(replacement));
    await login(alice);
    await call("unpublish_team", a);
    await login(guest);
    expect(ids(await call("next_matchup", another.id))).not.toContain(a);
    await db.exec("rollback");

    // Repeated skips reach even the more frequently rated opponent, and
    // another voter's previous matchup cannot supply a champion.
    await db.exec("begin");
    await login(alice);
    const fourth = await publish("Fourth");
    const fifth = await publish("Fifth");
    await db.exec("reset role");
    await db.query("update team_ratings set wins = 10 where team_id = $1", [fifth]);
    await login(guest);
    const one = await call("next_matchup", match.id);
    const two = await call("next_matchup", one.id);
    const three = await call("next_matchup", two.id);
    expect([one,two,three].map(round => ids(round)[side])).toEqual([a,a,a]);
    expect([one,two].map(round => ids(round)[1-side]).sort()).toEqual([c,fourth].sort());
    expect(ids(three)[1-side]).toBe(fifth);
    await login(secondGuest);
    expect(ids(await call("next_matchup", match.id)).sort()).toEqual([c,fourth].sort());
    await db.exec("rollback");

    const stale = await call("next_matchup");
    await login(alice);
    await call("unpublish_team", c);
    await login(guest);
    await expect(call("cast_vote", stale.id, c)).rejects.toThrow(/unavailable/);
    await login(bob);
    expect(await profile()).toMatchObject([{id:b, wins:0, losses:2, global_rank:2, total:2}]);

    // Introduce starters into a pool with published teams and existing votes.
    const seed = readFileSync("supabase/migrations/20261221000400_trainer_rosters.sql", "utf8");
    await db.exec("reset role");
    await db.exec(seed);
    await db.exec(readFileSync("supabase/migrations/20261221000500_daily_vote_count.sql", "utf8"));
    await db.exec(readFileSync("supabase/migrations/20261221000600_starter_backgrounds.sql", "utf8"));
    expect((await db.query("select snapshot->'data' as data from teams where id = $1", [a])).rows)
      .toEqual([{ data: data("First") }]);
    const today = () => call("daily_vote_count", "America/Los_Angeles");
    await db.exec("set role anon");
    await expect(today()).rejects.toThrow(/permission denied/);
    await login(guest);
    expect(await today()).toBe(1);
    await db.exec("reset role");
    await db.query(`update votes set voted_at = date_trunc('day', now(), 'America/Los_Angeles')
      - interval '1 second' where voter_id = $1`, [guest]);
    await login(guest);
    expect(await today()).toBe(0);
    await db.exec("reset role");
    const rows = (await db.query<{ name: string; data: unknown }>(`
      select name, snapshot->'data' as data from teams join team_ratings on team_id = id
      where owner_id is null and unpublished_at is null and rating = 1000 and wins = 0 and losses = 0
    `)).rows;
    expect(rows).toHaveLength(79);
    const dex = catalog.map(p => ({ ...p, imageUrl: "" }));
    const scenes = [0, 0, 0];
    const lineups = rows.map(row => {
      const entry = readTeamData(row.data, dex);
      expect(entry?.name).toBe(row.name);
      expect(entry?.team.every(Boolean)).toBe(true);
      scenes[entry!.scene]++;
      return entry!.team.map(p => p!.id).sort((x, y) => x - y).join(",");
    });
    expect(new Set(lineups).size).toBe(79);
    expect(scenes).toEqual([27, 26, 26]);
    // Run a complete daily goal through the same public calls as the app.
    await db.exec("begin");
    await login(guest);
    let round = await call("next_matchup");
    const voted = new Set<string>();
    for (let i = 0; i < 10; i++) {
      const slot = i % 2;
      const choice = ids(round)[slot];
      voted.add(ids(round).sort().join("/"));
      await call("cast_vote", round.id, choice);
      round = await call("next_matchup", round.id);
      expect(ids(round)[slot]).toBe(choice);
    }
    expect(voted.size).toBe(10);
    expect(voted.has(ids(round).sort().join("/"))).toBe(false);
    expect(await today()).toBe(10);
    await db.exec("rollback");
    await login(bob);
    expect(await today()).toBe(0);
    expect(await profile()).toMatchObject([{ id: b, losses: 2, total: 81 }]);
    await call("unpublish_team", b);
    await login(alice);
    const seeded = await call("next_matchup");
    const winner = seeded.pair[0].id;
    expect(seeded.pair.map((team: { id: string }) => team.id)).not.toContain(a);
    await expect(call("unpublish_team", winner)).rejects.toThrow(/unavailable/);
    await call("unpublish_team", a);
    await login(guest);
    const guestMatch = await call("next_matchup");
    expect(await today()).toBe(0);
    expect(await call("cast_vote", guestMatch.id, guestMatch.pair[0].id)).toMatchObject({ total: 1 });
    await call("cast_vote", guestMatch.id, guestMatch.pair[0].id);
    expect(await today()).toBe(1);
    await db.exec("reset role");
    await db.exec(seed);
    expect((await db.query(`
      select count(*)::int as n, sum(wins+losses)::int as played
      from teams join team_ratings on team_id=id where owner_id is null
    `)).rows).toEqual([{ n: 79, played: 2 }]);
    await login(guest);
    await expect(call("report_team", guestMatch.id, a)).rejects.toThrow(/unavailable/);
    await call("report_team", guestMatch.id, guestMatch.pair[0].id);
    await expect(db.query("select * from ranking_private.reports")).rejects.toThrow(/permission denied/);
    await expect(db.query("select ranking_private.next_matchup(null)")).rejects.toThrow(/permission denied/);
    await login(alice);
    await expect(publish("https://example.org")).rejects.toThrow(/Invalid public/);
    for (let i = 0; i < 12; i++) await publish("Test " + i);
    await expect(publish("Too many")).rejects.toThrow(/limit/);
    await db.exec("reset role");
    await db.exec("begin");
    await db.query("update ranking_private.usage set hits = 60, bucket = date_trunc('minute',now()) where actor=$1 and operation='match'", [guest]);
    await login(guest);
    await expect(call("next_matchup")).rejects.toThrow(/Rate limit/);
    await db.exec("rollback");
    const totals = async () => (await db.query("select (select count(*) from votes) votes, sum(wins) wins, sum(losses) losses from team_ratings")).rows;
    const before = await totals();
    await db.query("delete from auth.users where id=$1", [guest]);
    expect(await totals()).toEqual(before);
    expect((await db.query("select voter_id from votes where matchup_id=$1", [guestMatch.id])).rows)
      .toEqual([{ voter_id: null }]);
    await db.exec("create function auth.jwt() returns jsonb language sql as $$ select current_setting('request.claims',true)::jsonb $$");
    await db.exec(readFileSync("supabase/migrations/20261221000800_accounts.sql", "utf8"));
    const save = JSON.stringify({name:"Private",team:Array(6).fill(null)});
    await login(alice);
    const [row] = await call("change_save", alice, null, 0, save);
    expect(row.revision).toBe(1);
    await login(bob);
    expect(await call("saved_library",alice)).toEqual([]);
    await expect(call("change_save",alice,row.id,1,null)).rejects.toThrow(/Account/);
    await expect(call("change_save",bob,row.id,1,null)).rejects.toThrow(/changed/);
    await login(alice);
    expect(await call("change_save",alice,row.id,1,save)).toMatchObject([{revision:2}]);
    await expect(call("change_save",alice,row.id,1,null)).rejects.toThrow(/changed/);
    await expect(call("delete_my_account",alice)).rejects.toThrow(/Reauthentication/);
    await db.query("select set_config('request.claims',$1,false)",[JSON.stringify({amr:[{method:"password",timestamp:Date.now()/1000}]})]);
    await expect(call("delete_my_account",bob)).rejects.toThrow(/Reauthentication/);
    await call("delete_my_account",alice);
    await db.exec("reset role");
    expect((await db.query("select * from ranking_private.saved_teams")).rows).toHaveLength(0);
    expect((await db.query("select snapshot from public.teams where id=$1",[a])).rows)
      .toEqual([{snapshot:{source:"retired"}}]);
    expect(await totals()).toEqual(before);
  } finally {
    await db.close();
  }
}, 30000);
