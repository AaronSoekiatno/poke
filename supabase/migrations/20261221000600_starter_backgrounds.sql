-- Shuffle once and split evenly across Meadow, Tournament stadium and Sakura grove.
-- In v1 snapshots, data[6] is the background index.
with shuffled as (
  select id, ntile(3) over (order by random()) - 1 as scene
  from public.teams
  where owner_id is null and snapshot->>'source' = 'starter'
    and unpublished_at is null and snapshot->'data'->0 = '1'::jsonb
)
update public.teams as t
set snapshot = jsonb_set(t.snapshot, '{data,6}', to_jsonb(s.scene), false)
from shuffled as s
where t.id = s.id;
