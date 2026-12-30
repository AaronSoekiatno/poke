begin;
-- Aggregate by day and a small allowlist. Never accept arbitrary client log text.
create table ranking_private.error_counts (
  day date,
  kind text,
  events bigint not null default 1,
  primary key(day,kind)
);
revoke all on ranking_private.error_counts from public, anon, authenticated;
create function public.count_client_error(p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_kind not in ('render','script','promise','chunk') or p_kind is null then
    raise exception 'Unknown category';
  end if;
  perform ranking_private.consume('errors',12);
  insert into ranking_private.error_counts as counts(day,kind) values(current_date,p_kind)
    on conflict(day,kind) do update set events=counts.events+1;
end;
$$;
revoke all on function public.count_client_error(text) from public,anon;
grant execute on function public.count_client_error(text) to authenticated;
commit;
