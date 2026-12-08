-- Clio AI voice: run this once in Supabase: Dashboard > SQL Editor > New query > paste > Run.
-- Counts the characters read aloud per student so your ElevenLabs credits are shared fairly.
create table if not exists public.tts_usage (
  id bigserial primary key,
  user_id uuid not null,
  chars integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists tts_usage_user_time on public.tts_usage (user_id, created_at desc);
create index if not exists tts_usage_time on public.tts_usage (created_at desc);
alter table public.tts_usage enable row level security;
-- (No policies on purpose: only the server function, using the service key, can read or write it.)
