-- Game Plan app, Ladder view (js/apps/game-plan/ladder.js): each rung's cash pays for the
-- next one up. One row per ladder, private to the signed-in user.
create table if not exists public.plan_ladders (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,
  name       text        not null default '',   -- what it leads to
  savings    numeric,                           -- set aside for the next rung so far
  here       text        not null default '',   -- id of the rung you're on ('' = not started)
  rungs      jsonb       not null default '[]', -- bottom first: [{ "id", "itemId", "name", "cost", "monthly", "replaces" }]
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.plan_ladders enable row level security;

create policy "Users manage their own plan ladders"
  on public.plan_ladders for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.plan_ladders to authenticated;
