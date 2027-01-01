-- Game Plan app (js/apps/game-plan): goals and ideas in one table, private to the signed-in
-- user. An idea can stand alone, sit under a goal (parent_id), or become a goal (type).
create table if not exists public.plan_items (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,
  type       text        not null default 'idea',  -- idea | goal
  name       text        not null default '',
  area       text        not null default '',      -- the section it's in (sections are in user_settings)
  parent_id  text        not null default '',      -- the goal an idea sits under, if any
  year       integer,                              -- goals only
  status     text        not null default 'open',  -- open | active | waiting | done | parked
  notes      text        not null default '',
  answers    jsonb       not null default '{}',    -- guided questions: { "why": "...", "blocked": "..." }
  steps      jsonb       not null default '[]',    -- [{ "id", "text", "due", "done" }], dates as YYYY-MM-DD or ""
  track      jsonb,                                -- optional number: { "unit", "start", "target", "checkins": [{ "on", "value" }] }
  calc       jsonb,                                -- optional money calculator: { "needed", "have", "income", "costs" }
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.plan_items enable row level security;

create policy "Users manage their own plan items"
  on public.plan_items for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.plan_items to authenticated;
