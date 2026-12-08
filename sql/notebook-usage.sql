-- Study Notebook: tracks usage so the free AI quota is shared fairly.
-- Run once in the Supabase SQL editor.
create table if not exists public.notebook_usage (
  id bigserial primary key,
  user_id uuid not null,
  kind text not null,            -- 'chat' or 'studio'
  created_at timestamptz not null default now()
);
create index if not exists notebook_usage_user_time on public.notebook_usage (user_id, created_at desc);
create index if not exists notebook_usage_time on public.notebook_usage (created_at desc);
alter table public.notebook_usage enable row level security;
-- (No policies on purpose: only the server function, using the service key, can read or write it.)
