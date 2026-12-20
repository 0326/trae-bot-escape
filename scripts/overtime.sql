-- Apply once before deploying the overtime server. Existing tickets remain classic.
begin;
alter table public.runs add column if not exists overtime boolean not null default false;
create table if not exists public.overtime_scores (
  like public.best_scores including defaults,
  primary key (user_id)
);
alter table public.overtime_scores enable row level security;
create index if not exists overtime_ranking on public.overtime_scores
  (distance desc, perfects desc, tokens desc, updated_at asc);
commit;
