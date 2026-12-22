-- Follow-up to 20261221000100_ranking.sql. Browser roles retain no direct writes.
begin;
create unique index active_team_name on public.teams(owner_id, lower(name))
  where unpublished_at is null;
create index voter_issues on public.matchups(voter_id, issued_at desc);

-- Validate the v1 teamLink tuple before any client can publish it.
create function public.publish_team(p_data jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  title text := btrim(p_data->>1);
  t jsonb := p_data->8;
  slot jsonb;
  ids integer[] := '{}';
  species integer;
  field text;
  published uuid;
begin
  if not exists (select from public.profiles where id = actor) then
    raise exception 'Sign in to publish';
  end if;
  if p_data is null or length(p_data::text) > 2400 or jsonb_typeof(p_data) <> 'array'
    or jsonb_array_length(p_data) not in (8,9) or p_data->0 <> '1'::jsonb
    or jsonb_typeof(p_data->1) <> 'string' or char_length(title) not between 1 and 80
    or title <> p_data->>1 or title !~ '[^[:space:]]' or title ~ '[[:cntrl:]]'
    or jsonb_array_length(p_data->2) <> 6
    or (p_data->3)::text !~ '^(-1|[0-6])$'
    or (p_data->4)::text !~ '^([0-9]|[12][0-9]|3[01])$'
    or (p_data->5)::text !~ '^([5-9][0-9]|100)$'
    or (p_data->6)::text !~ '^[0-2]$' or jsonb_typeof(p_data->7) <> 'boolean'
  then raise exception 'Invalid team'; end if;

  for slot in select value from jsonb_array_elements(p_data->2) loop
    if jsonb_array_length(slot) not in (1,5) or (slot->0)::text !~ '^[1-9][0-9]{0,3}$'
    then raise exception 'Invalid member'; end if;
    species := (slot->>0)::integer;
    if species > 1025 or species = any(ids) then raise exception 'Invalid species'; end if;
    ids := array_append(ids, species);
    if jsonb_array_length(slot) = 5 and (
      p_data->>3 <> '-1' or jsonb_typeof(slot->4) <> 'boolean'
      or not (slot->1 between '0'::jsonb and '100'::jsonb)
      or not (slot->2 between '0'::jsonb and '100'::jsonb)
      or (slot->3 <> 'null'::jsonb and not (slot->3 between '5'::jsonb and '34'::jsonb))
    ) then raise exception 'Invalid position'; end if;
  end loop;

  if t is not null then
    if jsonb_typeof(t) <> 'object' or (select count(*) from jsonb_object_keys(t)) <> 11
      or jsonb_typeof(t->'hat') is distinct from 'boolean'
      or coalesce(t->>'hairstyle','') not in ('Short','Spiky','Bob','Long','Curls')
      or coalesce(t->>'shirt','') not in ('Jacket','T-shirt','Hoodie','Jersey')
    then raise exception 'Invalid trainer'; end if;
    foreach field in array array['cap','hair','skin','top','trim','pants','shoes','sole'] loop
      if coalesce(t->>field,'') !~ '^#[0-9a-fA-F]{6}$' then raise exception 'Invalid color'; end if;
    end loop;
  end if;

  insert into public.teams(owner_id,name,snapshot)
    values(actor,title,jsonb_build_object('data',p_data)) returning id into published;
  insert into public.team_ratings(team_id) values (published);
  return published;
end;
$$;

create function public.unpublish_team(p_team uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.teams set unpublished_at = now()
    where id = p_team and owner_id = auth.uid() and unpublished_at is null;
  if not found then raise exception 'Team unavailable'; end if;
end;
$$;

create function public.my_ranked_teams()
returns table(id uuid, snapshot jsonb, wins integer, losses integer, global_rank bigint, total bigint)
language sql stable security definer set search_path = '' as $$
  select id, snapshot, wins, losses, global_rank, total from (
    select t.id, t.owner_id, t.published_at, t.snapshot, r.wins, r.losses,
      rank() over (order by r.rating desc) as global_rank, count(*) over () as total
    from public.teams t join public.team_ratings r on r.team_id = t.id
    where t.unpublished_at is null
  ) ranked where owner_id = auth.uid() order by published_at desc;
$$;

create function public.next_matchup(p_previous uuid default null) returns jsonb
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
    where t.owner_id <> actor and t.unpublished_at is null
    order by t.id in (prev.team_a,prev.team_b),
      case when fresh then r.wins + r.losses end, random()
  loop
    select t.id into second_id from public.teams t
    where t.unpublished_at is null and t.owner_id <> actor and t.id <> first_id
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

create function public.cast_vote(p_matchup uuid, p_winner uuid) returns jsonb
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
      where t.id in (m.team_a,m.team_b) and t.unpublished_at is null and t.owner_id <> m.voter_id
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

revoke all on function public.publish_team(jsonb), public.unpublish_team(uuid),
  public.my_ranked_teams(), public.next_matchup(uuid), public.cast_vote(uuid,uuid) from public, anon;
grant execute on function public.publish_team(jsonb), public.unpublish_team(uuid),
  public.my_ranked_teams(), public.next_matchup(uuid), public.cast_vote(uuid,uuid) to authenticated;
commit;
