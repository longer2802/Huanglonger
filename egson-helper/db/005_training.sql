-- 艾格森小幫手：新人培訓學習進度與工作站認證
-- egson_training：每位夥伴在每個工作站的自評（checks：培訓項目序號 → 0 還不會／1 練習中／2 會了）與目前等級
-- egson_training_reviews：夥伴送出的認證申請，由店長審核（核准後更新 egson_training.level）
create table if not exists public.egson_training (
  employee_id uuid not null references public.egson_employees(id) on delete cascade,
  station text not null,
  checks jsonb not null default '{}'::jsonb,
  days int not null default 0 check (days between 0 and 999),
  note text not null default '',
  level text not null default 'learner' check (level in ('learner','skilled','coach')),
  updated_at timestamptz not null default now(),
  primary key (employee_id, station)
);
create table if not exists public.egson_training_reviews (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.egson_employees(id) on delete cascade,
  station text not null,
  request_level text not null check (request_level in ('skilled','coach')),
  snapshot jsonb not null default '{}'::jsonb,
  days int not null default 0,
  note text not null default '',
  status text not null default 'pending' check (status in ('pending','approved','returned')),
  reviewer_id uuid references public.egson_employees(id) on delete set null,
  review_note text not null default '',
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists egson_training_reviews_status on public.egson_training_reviews (status, created_at);
create unique index if not exists egson_training_reviews_one_pending on public.egson_training_reviews (employee_id, station) where status = 'pending';
do $$ declare t text; begin
  foreach t in array array['egson_training','egson_training_reviews'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    if exists (select 1 from pg_roles where rolname = 'egson_app') then
      execute format('grant select, insert, update, delete on public.%I to egson_app', t);
      execute format('drop policy if exists egson_app_all on public.%I', t);
      execute format('create policy egson_app_all on public.%I for all to egson_app using (true) with check (true)', t);
    end if;
  end loop;
end $$;
