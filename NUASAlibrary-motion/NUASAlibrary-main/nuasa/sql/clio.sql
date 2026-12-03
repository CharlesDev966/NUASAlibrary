-- =====================================================================
-- CLIO (study tracker) tables. Run this ONCE in Supabase:
--   Supabase dashboard > SQL Editor > New query > paste all > Run.
-- Safe to run again. Every student can only see and change their own rows.
-- Scores on the Clio AI home screen come from the cbt_scores table you already have.
-- =====================================================================

-- 1. Exam date, exam name and daily goal (one row per student)
create table if not exists public.clio_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  exam_date date,
  exam_label text,
  daily_goal_min int not null default 60,
  updated_at timestamptz not null default now()
);

-- 2. Study sessions the student plans (Up next / Plan tab)
create table if not exists public.clio_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  course_code text,
  starts_at timestamptz not null,
  minutes int not null default 30,
  done boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists clio_sessions_user_time on public.clio_sessions (user_id, starts_at);

-- 3. Flashcard and quiz sets made in the Study Notebook (saved automatically)
create table if not exists public.clio_decks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('cards','quiz')),
  title text not null,
  course_label text,
  data jsonb,
  best_pct int,
  created_at timestamptz not null default now()
);
create index if not exists clio_decks_user_time on public.clio_decks (user_id, created_at desc);

-- 4. Each flashcard with its review date (spaced repetition)
create table if not exists public.clio_cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  deck_id uuid references public.clio_decks(id) on delete cascade,
  front text not null,
  back text not null,
  due_at timestamptz not null default now(),
  interval_days int not null default 0,
  reps int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists clio_cards_due on public.clio_cards (user_id, due_at);

-- 5. Study time from flashcards and quizzes (feeds the streak and weekly chart)
create table if not exists public.clio_activity (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  seconds int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists clio_activity_user_time on public.clio_activity (user_id, created_at desc);

-- Row level security: own rows only
do $$
declare t text;
begin
  foreach t in array array['clio_settings','clio_sessions','clio_decks','clio_cards','clio_activity'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
grant usage, select on sequence public.clio_activity_id_seq to authenticated;
