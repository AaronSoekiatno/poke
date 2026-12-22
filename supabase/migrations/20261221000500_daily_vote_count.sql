begin;

create index votes_voter_time on public.votes (voter_id, voted_at);

-- Use the voter's local midnight, including on daylight saving transitions.
create function public.daily_vote_count(p_timezone text) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer
  from public.votes
  where voter_id = auth.uid()
    and voted_at >= date_trunc('day', now(), p_timezone)
    and voted_at <= now();
$$;

revoke all on function public.daily_vote_count(text) from public, anon;
grant execute on function public.daily_vote_count(text) to authenticated;

commit;
