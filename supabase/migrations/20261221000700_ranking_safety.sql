begin;

-- Keep the pair and result for Elo and percentages without retaining the voter.
alter table public.votes drop constraint votes_matchup_id_voter_id_team_a_team_b_fkey,
  alter column voter_id drop not null,
  add foreign key (matchup_id,voter_id,team_a,team_b)
    references public.matchups(id,voter_id,team_a,team_b) on update cascade on delete cascade;
alter table public.matchups drop constraint matchups_voter_id_fkey,
  alter column voter_id drop not null,
  add foreign key (voter_id) references auth.users on delete set null;

create schema ranking_private;
revoke all on schema ranking_private from public, anon, authenticated;
create table ranking_private.usage (
  actor uuid references auth.users on delete cascade,
  operation text,
  bucket timestamptz not null,
  hits integer not null,
  primary key(actor,operation)
);
create table ranking_private.reports (
  id uuid primary key default gen_random_uuid(),
  team uuid not null references public.teams on delete cascade,
  reporter uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  unique(team,reporter)
);
create table ranking_private.suspensions (
  actor uuid primary key references auth.users on delete cascade
);
revoke all on all tables in schema ranking_private from public, anon, authenticated;

-- Fixed-window counters serialize concurrent requests for the same operation.
create function ranking_private.consume(op text, maximum integer, period text default 'minute')
returns void language plpgsql set search_path = '' as $$
declare
  actor_id uuid := auth.uid();
  hits_used integer;
begin
  if actor_id is null then raise exception 'Session required'; end if;
  insert into ranking_private.usage as u values(actor_id,op,date_trunc(period,now()),1)
    on conflict(actor,operation) do update set bucket = excluded.bucket,
      hits = case when u.bucket = excluded.bucket then u.hits + 1 else 1 end
    returning hits into hits_used;
  if hits_used > maximum then raise exception 'Rate limit' using errcode = 'PT429'; end if;
end;
$$;

-- The old implementations stay private. Only checked entry points are exposed.
alter function public.next_matchup(uuid) set schema ranking_private;
alter function public.cast_vote(uuid,uuid) set schema ranking_private;
alter function public.publish_team(jsonb) set schema ranking_private;

create function public.next_matchup(p_previous uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform ranking_private.consume('match', 60);
  -- Retain the newest outstanding pairs for other tabs and prefetched cards.
  delete from public.matchups where id in (
    select m.id from public.matchups m
    where m.voter_id = auth.uid() and not exists (select from public.votes v where v.matchup_id = m.id)
    order by m.issued_at desc offset 19
  );
  return ranking_private.next_matchup(p_previous);
end;
$$;

create function public.cast_vote(p_matchup uuid, p_winner uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform ranking_private.consume('vote', 40);
  return ranking_private.cast_vote(p_matchup,p_winner);
end;
$$;

create function public.publish_team(p_data jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  perform ranking_private.consume('publish', 30, 'day');
  if exists (select from ranking_private.suspensions where actor = auth.uid()) then
    raise exception 'Publishing suspended' using errcode = 'PT403';
  end if;
  if (select count(*) from public.teams where owner_id = auth.uid() and unpublished_at is null) >= 12 then
    raise exception 'Active team limit' using errcode = 'PT409';
  end if;
  if p_data->>1 ~* '(https?://|www[.]|[[:alnum:]._%+-]+@[[:alnum:].-]+[.][[:alpha:]]+)' or
     p_data->>1 ~ U&'[\200B-\200F\202A-\202E\2066-\2069]' then
    raise exception 'Invalid public name' using errcode = 'PT422';
  end if;
  return ranking_private.publish_team(p_data);
end;
$$;

create function public.report_team(p_matchup uuid, p_team uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform ranking_private.consume('report', 10, 'day');
  if not exists (select from public.matchups where id = p_matchup and voter_id = auth.uid()
    and p_team in (team_a,team_b)) then raise exception 'Team unavailable'; end if;
  insert into ranking_private.reports(team,reporter) values(p_team,auth.uid())
    on conflict(team,reporter) do nothing;
end;
$$;

-- SQL console only. No client-controlled admin flag.
create function ranking_private.review(p_team uuid, withdraw boolean, suspend boolean default false)
returns void language plpgsql set search_path = '' as $$
begin
  if suspend then
    insert into ranking_private.suspensions select owner_id from public.teams
      where id = p_team and owner_id is not null on conflict do nothing;
  end if;
  if withdraw then
    update public.teams set unpublished_at = now() where id = p_team and unpublished_at is null;
  end if;
  update ranking_private.reports set reviewed_at = now() where team = p_team and reviewed_at is null;
end;
$$;
revoke all on all functions in schema ranking_private from public, anon, authenticated;
revoke all on function public.next_matchup(uuid), public.cast_vote(uuid,uuid),
 public.publish_team(jsonb), public.report_team(uuid,uuid) from public, anon;
grant execute on function public.next_matchup(uuid), public.cast_vote(uuid,uuid),
 public.publish_team(jsonb), public.report_team(uuid,uuid) to authenticated;
commit;
