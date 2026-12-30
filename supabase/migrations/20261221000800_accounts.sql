begin;
create table ranking_private.saved_teams (
  owner_id uuid references public.profiles on delete cascade,
  id uuid default gen_random_uuid(),
  revision integer not null default 1,
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 16384
    and jsonb_typeof(data->'team') = 'array' and jsonb_array_length(data->'team') = 6
    and jsonb_typeof(data->'name') = 'string' and length(btrim(data->>'name')) between 1 and 160
    and data ?& array['name','team']),
  created_at timestamptz not null default now(),
  primary key(owner_id,id)
);
create unique index saved_team_name on ranking_private.saved_teams(owner_id,lower(btrim(data->>'name')));
revoke all on ranking_private.saved_teams from public,anon,authenticated;

create function public.saved_library(p_owner uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(data || jsonb_build_object('version',1,'id',id,'revision',revision)
    order by created_at,id),'[]'::jsonb)
  from ranking_private.saved_teams where owner_id = auth.uid() and owner_id = p_owner
$$;

-- Require both the current session and the expected owner, including after a tab changes accounts.
create function public.change_save(p_owner uuid,p_id uuid,p_revision integer,p_data jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or p_owner is distinct from auth.uid() or
    not exists (select from public.profiles where id = p_owner) then raise exception 'Account required'; end if;
  perform ranking_private.consume('save',60);
  if p_id is null then
    if p_revision is distinct from 0 or p_data is null then raise exception 'Invalid save'; end if;
    if (select count(*) from ranking_private.saved_teams where owner_id=p_owner) >= 200 then
      raise exception 'Library full' using errcode='PT413';
    end if;
    insert into ranking_private.saved_teams(owner_id,data) values(p_owner,p_data);
  else
    if p_data is null then
      delete from ranking_private.saved_teams where owner_id=p_owner and id=p_id and revision=p_revision;
    else
      update ranking_private.saved_teams set data=p_data, revision=revision+1
        where owner_id=p_owner and id=p_id and revision=p_revision;
    end if;
    if not found then raise exception 'Save changed' using errcode='PT409'; end if;
  end if;
  return public.saved_library(p_owner);
end;
$$;

-- Retain anonymous results when a publisher leaves, stripping names, ownership and artwork.
alter table public.teams drop constraint starter_team_source;
alter table public.teams add constraint starter_team_source check (owner_id is not null or
  (snapshot->>'source') is not distinct from 'starter' or
  ((snapshot->>'source') is not distinct from 'retired' and unpublished_at is not null));

create function ranking_private.retire_teams() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.teams set owner_id=null, name='Retired ' || id::text,
    snapshot='{"source":"retired"}', unpublished_at=coalesce(unpublished_at,now())
    where owner_id=old.id;
  return old;
end;
$$;
revoke all on function ranking_private.retire_teams() from public,anon,authenticated;
create trigger retire_publications before delete on public.profiles
  for each row execute function ranking_private.retire_teams();

-- Require a recent password authentication recorded by Auth, never editable user metadata.
create function public.delete_my_account(p_owner uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or p_owner is distinct from auth.uid() or not exists (
    select from jsonb_array_elements(auth.jwt()->'amr') method
    where method->>'method'='password' and
      to_timestamp((method->>'timestamp')::double precision) between now()-interval '2 minutes' and now()+interval '10 seconds'
  ) then raise exception 'Reauthentication required'; end if;
  delete from auth.users where id=auth.uid() and is_anonymous is false;
  if not found then raise exception 'Account unavailable'; end if;
end;
$$;
revoke all on function public.saved_library(uuid),public.change_save(uuid,uuid,integer,jsonb),
 public.delete_my_account(uuid) from public,anon;
grant execute on function public.saved_library(uuid),public.change_save(uuid,uuid,integer,jsonb),
 public.delete_my_account(uuid) to authenticated;
commit;
