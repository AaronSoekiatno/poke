// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { expect, test } from "vitest";

test("a clean migration install enforces quotas, moderation and private error counters", async () => {
  const db = new PGlite();
  const actor = crypto.randomUUID();
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema auth;
      create table auth.users(id uuid primary key, is_anonymous boolean);
      create function auth.uid() returns uuid language sql as $$ select '${actor}'::uuid $$;
      create function auth.jwt() returns jsonb language sql as $$ select '{}'::jsonb $$;
      insert into auth.users values ('${actor}', false);
    `);
    for (const file of readdirSync("supabase/migrations").filter(f => f.endsWith(".sql")).sort()) {
      await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
    }
    await db.exec("set role authenticated");
    const data = JSON.stringify([1,"Team",[[1],[2],[3],[4],[5],[6]],0,0,90,0,true]);
    const team = (await db.query<{id:string}>("select publish_team($1) id", [data])).rows[0].id;
    for (let i = 0; i < 21; i++) await db.query("select next_matchup()");
    await db.query("select count_client_error('chunk')");
    await expect(db.query("select * from ranking_private.error_counts")).rejects.toThrow(/permission denied/);
    await expect(db.query("select ranking_private.review($1,true,true)",[team])).rejects.toThrow(/permission denied/);
    await db.exec("reset role");
    expect((await db.query("select count(*)::int as count from matchups")).rows).toEqual([{count:20}]);
    expect((await db.query("select kind, events::int from ranking_private.error_counts")).rows)
      .toEqual([{kind:"chunk",events:1}]);
    await db.query("select ranking_private.review($1,true,true)",[team]);
    await db.exec("set role authenticated");
    await expect(db.query("select publish_team($1)",[data])).rejects.toThrow(/suspended/);
    expect((await db.query("select * from my_ranked_teams()")).rows).toEqual([]);
    await db.exec("reset role");
    // Use a single transaction so the test cannot cross the counter window.
    await db.exec(`begin;
      insert into ranking_private.usage values ('${actor}', 'vote', date_trunc('minute',now()), 40);
      set local role authenticated;`);
    await expect(db.query("select cast_vote(null,null)")).rejects.toThrow(/Rate limit/);
    await db.exec("rollback");
  } finally {
    await db.close();
  }
}, 30000);
