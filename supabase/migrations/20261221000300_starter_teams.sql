begin;

-- A null owner is reserved for curated teams. Browser roles still have no
-- direct writes and publish_team requires a registered profile.
alter table public.teams alter column owner_id drop not null;
alter table public.teams add constraint starter_team_source
  check (owner_id is not null or (snapshot->>'source') is not distinct from 'starter');
create unique index starter_team_name on public.teams(lower(name)) where owner_id is null;

-- Include unowned teams in both matchmaking and the voting eligibility check.
-- CREATE OR REPLACE keeps the authenticated-only grants from live_ranking.
create or replace function public.next_matchup(p_previous uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  prev public.matchups;
  first_id uuid;
  second_id uuid;
  issued uuid;
  fresh boolean := random() < 0.35;
begin
  if actor is null then raise exception 'Session required'; end if;
  select * into prev from public.matchups where id = p_previous and voter_id = actor;
  -- Prefer two different teams from last time. Fall back to one when the pool is small.
  for first_id in
    select t.id from public.teams t join public.team_ratings r on t.id = r.team_id
    where t.owner_id is distinct from actor and t.unpublished_at is null
    order by t.id in (prev.team_a,prev.team_b),
      case when fresh then r.wins + r.losses end, random()
  loop
    select t.id into second_id from public.teams t
    where t.unpublished_at is null and t.owner_id is distinct from actor and t.id <> first_id
      and (prev.id is null or (least(first_id,t.id),greatest(first_id,t.id)) <> (prev.team_a,prev.team_b))
      and not exists (select from public.votes v where v.voter_id = actor
        and v.team_a = least(first_id,t.id) and v.team_b = greatest(first_id,t.id))
    order by t.id in (prev.team_a,prev.team_b), random() limit 1;
    exit when found;
  end loop;
  if second_id is null then return null; end if;

  delete from public.matchups m where voter_id = actor and expires_at <= now()
    and not exists (select from public.votes where matchup_id = m.id);
  insert into public.matchups(voter_id,team_a,team_b)
    values(actor,least(first_id,second_id),greatest(first_id,second_id)) returning id into issued;
  return jsonb_build_object('id',issued,'pair',(
    select jsonb_agg(jsonb_build_object('id',t.id,'snapshot',t.snapshot) order by random())
    from public.teams t where t.id in (first_id,second_id)
  ));
end;
$$;

create or replace function public.cast_vote(p_matchup uuid, p_winner uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  m public.matchups;
  chosen uuid;
  a double precision;
  b double precision;
  delta double precision;
  won_a integer;
  locked integer;
begin
  select * into m from public.matchups
    where id = p_matchup and voter_id = auth.uid() for update;
  if not found or p_winner is null or p_winner not in (m.team_a, m.team_b)
    then raise exception 'Invalid matchup'; end if;
  select winner_id into chosen from public.votes where matchup_id = m.id;
  if chosen is not null and chosen <> p_winner then raise exception 'Already voted'; end if;

  -- A retry after a lost response can return the tally without changing ratings twice.
  if chosen is null then
    perform t.id from public.teams t
      where t.id in (m.team_a,m.team_b) and t.unpublished_at is null and t.owner_id is distinct from m.voter_id
      order by t.id for update;
    get diagnostics locked = row_count;
    if locked <> 2 or m.expires_at <= clock_timestamp() then raise exception 'Matchup unavailable'; end if;
    select rating into strict a from public.team_ratings where team_id = m.team_a for update;
    select rating into strict b from public.team_ratings where team_id = m.team_b for update;
    insert into public.votes(matchup_id,voter_id,team_a,team_b,winner_id)
      values(m.id,m.voter_id,m.team_a,m.team_b,p_winner);
    won_a := (p_winner = m.team_a)::integer;
    delta := 32 * (won_a - 1 / (1 + power(10::double precision, (b-a)/400)));
    update public.team_ratings set
      rating = rating + case when team_id = m.team_a then delta else -delta end,
      wins = wins + (team_id = p_winner)::integer,
      losses = losses + (team_id <> p_winner)::integer
      where team_id in (m.team_a,m.team_b);
  end if;
  return (select jsonb_build_object('team_a',m.team_a,'votes_a',count(*) filter (where winner_id = m.team_a),
    'total',count(*)) from public.votes where team_a = m.team_a and team_b = m.team_b);
end;
$$;

commit;
