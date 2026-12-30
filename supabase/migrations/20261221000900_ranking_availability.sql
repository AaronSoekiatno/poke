begin;
-- Only expose whether there are enough eligible teams, never identities or ownership.
create function public.has_ranking_pool() returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (
    select from public.teams where unpublished_at is null and owner_id is distinct from auth.uid()
    offset 1 limit 1
  );
$$;
revoke all on function public.has_ranking_pool() from public,anon;
grant execute on function public.has_ranking_pool() to authenticated;
commit;
