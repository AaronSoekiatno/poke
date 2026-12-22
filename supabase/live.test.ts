// @vitest-environment node
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { expect, test } from "vitest";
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
    for (const file of ["20261221000100_ranking", "20261221000200_live_ranking"])
      await db.exec(readFileSync("supabase/migrations/" + file + ".sql", "utf8"));
    await db.exec("set role anon");
    await expect(call("next_matchup")).rejects.toThrow(/permission denied/);
    await login(guest);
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
    expect(await call("next_matchup")).toBeNull();
    await expect(call("unpublish_team", a)).rejects.toThrow();
    await login(guest);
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
    const stale = await call("next_matchup");
    await login(alice);
    await call("unpublish_team", c);
    await login(guest);
    await expect(call("cast_vote", stale.id, c)).rejects.toThrow(/unavailable/);
    await login(bob);
    expect(await profile()).toMatchObject([{id:b, wins:0, losses:2, global_rank:2, total:2}]);
  } finally {
    await db.close();
  }
}, 30000);
