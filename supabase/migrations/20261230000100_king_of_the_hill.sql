begin;

-- Keep canonical pair keys for votes and ratings. Display order and the
-- returning team belong to the issued matchup, including when it is skipped.
alter table public.matchups
  add column left_team_id uuid check (left_team_id in (team_a, team_b)),
  add column defender_id uuid check (defender_id in (team_a, team_b));

-- The public entry point still enforces the request rate and outstanding limit.
create or replace function ranking_private.next_matchup(p_previous uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  prev public.matchups;
  champion uuid;
  first_id uuid;
  second_id uuid;
  left_id uuid;
  issued uuid;
begin
  if actor is null then raise exception 'Session required'; end if;
  select * into prev from public.matchups where id = p_previous and voter_id = actor;
  if found then
    select winner_id into champion from public.votes where matchup_id = prev.id;
    -- Before the first vote a skip has no champion to carry forward.
    champion := coalesce(champion, prev.defender_id);
  end if;

  -- Try the champion first. A withdrawn or exhausted champion must not
  -- prevent other eligible pairs from being shown.
  for first_id in
    select t.id from public.teams t join public.team_ratings r on t.id = r.team_id
    where t.owner_id is distinct from actor and t.unpublished_at is null
    order by case when t.id = champion then 0 when t.id in (prev.team_a,prev.team_b) then 2 else 1 end,
      r.wins + r.losses, random()
  loop
    select t.id into second_id
    from public.teams t join public.team_ratings r on t.id = r.team_id
    -- Offer unseen challengers before cycling back to skipped ones. Without
    -- this, two low-exposure teams could alternate indefinitely on Skip.
    left join (
      select case when m.team_a = first_id then m.team_b else m.team_a end as opponent,
        max(m.issued_at) as last_shown
      from public.matchups m
      where m.voter_id = actor and first_id in (m.team_a,m.team_b) and m.expires_at > now()
      group by 1
    ) recent on recent.opponent = t.id
    where t.unpublished_at is null and t.owner_id is distinct from actor and t.id <> first_id
      and (prev.id is null or (least(first_id,t.id),greatest(first_id,t.id)) <> (prev.team_a,prev.team_b))
      and not exists (select from public.votes v where v.voter_id = actor
        and v.team_a = least(first_id,t.id) and v.team_b = greatest(first_id,t.id))
    order by t.id in (prev.team_a,prev.team_b), recent.last_shown nulls first, r.wins + r.losses, random()
    limit 1;
    exit when found;
  end loop;
  if second_id is null then return null; end if;

  if first_id = champion then
    left_id := case when prev.left_team_id = champion then first_id else second_id end;
  else
    champion := null;
    left_id := case when random() < 0.5 then first_id else second_id end;
  end if;

  delete from public.matchups m where voter_id = actor and expires_at <= now()
    and not exists (select from public.votes where matchup_id = m.id);
  insert into public.matchups(voter_id,team_a,team_b,left_team_id,defender_id)
    values(actor,least(first_id,second_id),greatest(first_id,second_id),left_id,champion)
    returning id into issued;
  return jsonb_build_object('id',issued,'pair',(
    select jsonb_agg(jsonb_build_object('id',t.id,'snapshot',t.snapshot) order by (t.id = left_id) desc)
    from public.teams t where t.id in (first_id,second_id)
  ));
end;
$$;

commit;
