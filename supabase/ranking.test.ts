// @vitest-environment node
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { expect, test } from "vitest";

test("ranking migration restricts client access and enforces issued voting pairs", async () => {
  const db = new PGlite();
  try {
    const owner = "00000000-0000-0000-0000-000000000001";
    const guest = "00000000-0000-0000-0000-000000000002";
    const a = "00000000-0000-0000-0000-000000000003";
    const b = "00000000-0000-0000-0000-000000000004";
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create table auth.users (id uuid primary key, is_anonymous boolean);
      create function auth.uid() returns uuid language sql as $$ select '${owner}'::uuid $$;
      insert into auth.users values ('${owner}', false);`);
    await db.exec(readFileSync("supabase/migrations/20261221000100_ranking.sql", "utf8"));
    await db.exec(`insert into auth.users values ('${guest}', true);`);
    expect((await db.query("select id from profiles")).rows).toEqual([{ id: owner }]);
    await db.exec(`update auth.users set is_anonymous = false where id = '${guest}';`);
    expect((await db.query("select id from profiles")).rows).toHaveLength(2);
    await db.exec(`set role authenticated;`);
    expect((await db.query("select id from profiles")).rows).toEqual([{ id: owner }]);
    await expect(db.exec("delete from team_ratings")).rejects.toThrow(/permission denied/);
    await expect(db.exec("select * from votes")).rejects.toThrow(/permission denied/);
    await db.exec(`reset role;
      insert into teams (id,owner_id,name,snapshot) values
        ('${a}','${owner}','One','{}'), ('${b}','${owner}','Two','{}');
      insert into matchups (voter_id,team_a,team_b) values ('${guest}','${a}','${b}'), ('${guest}','${a}','${b}');`);
    const vote = `insert into votes select id,voter_id,team_a,team_b,team_a,now() from matchups`;
    await expect(db.exec(vote.replace("team_a,now()", "voter_id,now()"))).rejects.toThrow(/check constraint/);
    await db.exec(vote + " limit 1");
    await expect(db.exec(vote + " where id not in (select matchup_id from votes)")).rejects.toThrow(/unique constraint/);
  } finally {
    await db.close();
  }
}, 30000);
