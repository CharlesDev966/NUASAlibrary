-- Nuasa Listen: run this once in Supabase: Dashboard > SQL Editor > New query > paste > Run.
-- Tracks transcription time and note summaries so the free AI quota is not used up.
create table if not exists public.listen_usage (
  id bigserial primary key,
  user_id uuid not null,
  kind text not null check (kind in ('stt', 'notes')),
  seconds integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists listen_usage_user_time on public.listen_usage (user_id, created_at desc);
create index if not exists listen_usage_time on public.listen_usage (created_at desc);
alter table public.listen_usage enable row level security;
-- (No policies on purpose: only the server function, using the service key, can read or write it.)
