-- Dashboard settings that follow you between devices (js/synced.js): appearance, the
-- sticky note, and each app's saved views, filters, and spreadsheet columns.
-- One row per setting, private to the signed-in user.
create table if not exists public.user_settings (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,
  value      jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.user_settings enable row level security;

create policy "Users manage their own settings"
  on public.user_settings for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.user_settings to authenticated;
