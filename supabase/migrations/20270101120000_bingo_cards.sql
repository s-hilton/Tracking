-- New Year's Bingo Cards app (js/apps/new-years-bingo). One row per card, private to the
-- signed-in user. `cells` holds the squares row by row: [{ "text": "...", "done": "YYYY-MM-DD" | "" }].
create table if not exists public.bingo_cards (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,
  title      text        not null default '',
  year       integer     not null,
  size       integer     not null default 5,     -- squares per side: 3, 4, or 5
  free       boolean     not null default true,  -- free space in the middle (3 and 5 only)
  cells      jsonb       not null default '[]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.bingo_cards enable row level security;

create policy "Users manage their own bingo cards"
  on public.bingo_cards for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.bingo_cards to authenticated;
