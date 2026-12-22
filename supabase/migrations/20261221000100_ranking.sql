create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text unique check (char_length(btrim(username)) between 1 and 32),
  created_at timestamptz not null default now()
);

create function public.create_trainer_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.is_anonymous is false then
    insert into public.profiles (id) values (new.id) on conflict do nothing;
  end if;
  return new;
end;
$$;
revoke all on function public.create_trainer_profile() from public, anon, authenticated;
create trigger trainer_profile after insert or update of is_anonymous on auth.users
  for each row execute function public.create_trainer_profile();
insert into public.profiles (id) select id from auth.users where is_anonymous is false
  on conflict do nothing;

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  published_at timestamptz not null default now(),
  unpublished_at timestamptz
);
create index teams_owner on public.teams(owner_id);

create table public.team_ratings (
  team_id uuid primary key references public.teams on delete cascade,
  rating double precision not null default 1000,
  wins integer not null default 0 check (wins >= 0),
  losses integer not null default 0 check (losses >= 0)
);

-- Store pairs in canonical order independent of their display order.
create table public.matchups (
  id uuid primary key default gen_random_uuid(),
  voter_id uuid not null references auth.users on delete cascade,
  team_a uuid not null references public.teams on delete cascade,
  team_b uuid not null references public.teams on delete cascade,
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '15 minutes',
  check (team_a < team_b),
  check (expires_at > issued_at),
  unique (id, voter_id, team_a, team_b)
);

create table public.votes (
  matchup_id uuid primary key,
  voter_id uuid not null,
  team_a uuid not null,
  team_b uuid not null,
  winner_id uuid not null check (winner_id in (team_a, team_b)),
  voted_at timestamptz not null default now(),
  foreign key (matchup_id, voter_id, team_a, team_b)
    references public.matchups(id, voter_id, team_a, team_b) on delete cascade,
  unique (voter_id, team_a, team_b)
);
create index votes_pair on public.votes(team_a, team_b);

alter table public.profiles enable row level security;
alter table public.teams enable row level security;
alter table public.team_ratings enable row level security;
alter table public.matchups enable row level security;
alter table public.votes enable row level security;

-- Publishing and voting will use validated functions in later phases.
revoke all on public.profiles, public.teams, public.team_ratings, public.matchups, public.votes
  from public, anon, authenticated;
grant select on public.profiles to authenticated;
create policy read_own_profile on public.profiles for select to authenticated
  using (id = (select auth.uid()));
