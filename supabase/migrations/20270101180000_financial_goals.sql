-- Financial Goals app (js/apps/financial-goals), private to the signed-in user.
--   money_goals: a number to reach in a year (net worth, savings, applications sent ...)
--   money_ideas: ways to get there (a business, a job search, an investing plan ...), built out over time
create table if not exists public.money_goals (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,
  name       text        not null default '',
  year       integer     not null,
  unit       text        not null default 'money',  -- money | count
  start      numeric     not null default 0,
  target     numeric     not null default 0,
  checkins   jsonb       not null default '[]',     -- [{ "on": "YYYY-MM-DD", "value": 1200 }], oldest first
  notes      text        not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.money_ideas (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,
  name       text        not null default '',
  kind       text        not null default 'business', -- business | job | growth | side | other
  stage      text        not null default 'idea',     -- idea | building | waiting | active | done | parked
  goal_id    text        not null default '',         -- the money_goals row it helps with, if any
  needed     numeric,                                 -- money to get started
  have       numeric,                                 -- saved or raised so far
  income     numeric,                                 -- expected, per month
  costs      numeric,                                 -- expected, per month
  sections   jsonb       not null default '{}',       -- the write-up: { "what": "...", "blocked": "..." }
  steps      jsonb       not null default '[]',       -- [{ "id", "text", "due", "done" }], dates as YYYY-MM-DD or ""
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.money_goals enable row level security;
alter table public.money_ideas enable row level security;

create policy "Users manage their own money goals"
  on public.money_goals for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users manage their own money ideas"
  on public.money_ideas for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.money_goals to authenticated;
grant select, insert, update, delete on public.money_ideas to authenticated;
