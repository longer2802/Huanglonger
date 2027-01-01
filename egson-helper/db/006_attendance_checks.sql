-- 店長確認「打卡異常但沒問題」的紀錄（一人一天一筆）
create table if not exists public.egson_attendance_checks (
  employee_id uuid not null references public.egson_employees(id) on delete cascade,
  work_date date not null,
  checked_by uuid references public.egson_employees(id) on delete set null,
  note text not null default '',
  created_at timestamptz not null default now(),
  primary key (employee_id, work_date)
);
do $$ declare t text := 'egson_attendance_checks'; begin
  execute format('alter table public.%I enable row level security', t);
  execute format('alter table public.%I force row level security', t);
  execute format('revoke all on public.%I from anon, authenticated', t);
  if exists (select 1 from pg_roles where rolname = 'egson_app') then
    execute format('grant select, insert, update, delete on public.%I to egson_app', t);
    execute format('drop policy if exists egson_app_all on public.%I', t);
    execute format('create policy egson_app_all on public.%I for all to egson_app using (true) with check (true)', t);
  end if;
end $$;
