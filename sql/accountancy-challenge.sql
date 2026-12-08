-- Run once in Supabase: SQL Editor > New query > paste > Run.
-- 1) Announcement shown on the home page and as a one-time popup, linking straight to the quiz.
insert into public.announcements (title, body, kind, link_url, link_label, popup, active)
values (
  'Accountancy Challenge Nigeria 2027 – Selection CBT',
  'Take the CBT quiz on IFRS, IPSAS, ISAs, Sustainability Disclosure Standards, Managerial Accounting and Financial Management. Only 6 students will be selected, one per area. See your score instantly, download your result card and post it on the NUASA WhatsApp group.',
  'info',
  '/accountancy-challenge.html',
  'Take the quiz',
  true,
  true
);

-- 2) Selection: best score per student in each area (scores are saved automatically when a student submits).
-- Run this whenever you want the ranking. Top row of each area = candidate for that area.
select course_code as area, name, max(pct) as best_pct, max(correct) as best_correct, min(seconds) as fastest_seconds
from public.cbt_scores
where mode = 'challenge'
group by course_code, user_id, name
order by course_code, best_pct desc, fastest_seconds asc;
