-- Apply once before deploying the overtime server. Existing tickets remain classic.
-- 注意：不要给这些表开 row level security。服务端用的是托管数据库运行时 token，
-- 它既不是表所有者也没有 policy 可匹配，开 RLS 会让写入直接 403。
begin;
alter table public.runs add column if not exists overtime boolean not null default false;
create table if not exists public.overtime_scores (
  like public.best_scores including defaults,
  primary key (user_id)
);
create index if not exists overtime_ranking on public.overtime_scores
  (distance desc, perfects desc, tokens desc, updated_at asc);
commit;
