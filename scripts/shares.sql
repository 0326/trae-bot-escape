-- Apply once before deploying the share feature.
-- 与 overtime.sql 一样：不要开启 row level security，服务端 token 不是表所有者，
-- 开 RLS 且没有 policy 时 PostgREST 会直接返回 403。
begin;
alter table public.runs
  add column if not exists distance integer,
  add column if not exists tokens integer,
  add column if not exists perfects integer,
  add column if not exists stages integer,
  add column if not exists elapsed integer,
  add column if not exists character text,
  add column if not exists finished_at timestamptz;
create table if not exists public.shares (
  share_id text primary key,
  user_id text not null,
  kind text not null,
  mode text not null,
  run_id text,
  rank integer,
  nickname text,
  snapshot jsonb not null,
  created_at timestamptz not null default now()
);
-- 同一账号同一局只保留一条快照，重复分享复用同一链接
create unique index if not exists shares_user_kind_run on public.shares (user_id, kind, run_id);
-- 分享频次限制按账号与时间倒序查询
create index if not exists shares_user_recent on public.shares (user_id, created_at desc);
commit;
