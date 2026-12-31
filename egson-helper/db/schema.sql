-- 艾格森小幫手資料表（已套用到 Supabase workflow-board 專案，migration: egson_helper_init）
-- 全部以 egson_ 開頭、開啟 RLS 並收回 anon/authenticated 權限：只有後台的 egson_app 帳號能讀寫。
create table public.egson_stores (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text not null default '',
  lat double precision,
  lng double precision,
  radius_m integer not null default 100 check (radius_m between 20 and 1000),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.egson_shifts (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.egson_stores(id) on delete cascade,
  name text not null,
  start_time time not null,
  end_time time not null,
  grace_min integer not null default 5 check (grace_min between 0 and 120),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.egson_employees (
  id uuid primary key default gen_random_uuid(),
  line_user_id text not null unique,
  line_name text not null default '',
  name text not null,
  phone text not null default '',
  role text not null default 'staff' check (role in ('owner','manager','staff')),
  status text not null default 'pending' check (status in ('pending','active','inactive')),
  store_id uuid references public.egson_stores(id) on delete set null,
  shift_id uuid references public.egson_shifts(id) on delete set null,
  created_at timestamptz not null default now()
);
create table public.egson_attendance (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.egson_employees(id) on delete restrict,
  store_id uuid references public.egson_stores(id) on delete set null,
  kind text not null check (kind in ('in','out')),
  at timestamptz not null default now(),
  work_date date not null,
  lat double precision,
  lng double precision,
  accuracy_m double precision,
  distance_m double precision,
  flag text not null default 'ok' check (flag in ('ok','late','early','manual')),
  note text not null default '',
  created_by uuid references public.egson_employees(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.egson_attendance (employee_id, work_date);
create index on public.egson_attendance (work_date);
create table public.egson_leave_types (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  sort integer not null default 0,
  active boolean not null default true
);
create table public.egson_leaves (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.egson_employees(id) on delete restrict,
  type_id uuid not null references public.egson_leave_types(id) on delete restrict,
  start_date date not null,
  end_date date not null,
  start_time time,
  end_time time,
  reason text not null default '',
  urgent boolean not null default false,
  status text not null default 'pending' check (status in ('pending','approved','rejected','cancelled')),
  reviewer_id uuid references public.egson_employees(id) on delete set null,
  reviewed_at timestamptz,
  review_note text not null default '',
  created_by uuid references public.egson_employees(id) on delete set null,
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);
create index on public.egson_leaves (status, start_date);
create index on public.egson_leaves (employee_id, start_date);
create table public.egson_articles (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('rules','rewards')),
  title text not null,
  body text not null default '',
  pinned boolean not null default false,
  published boolean not null default true,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create table public.egson_settings (
  key text primary key,
  value jsonb not null
);

do $$ declare t text; begin
  foreach t in array array['egson_stores','egson_shifts','egson_employees','egson_attendance','egson_leave_types','egson_leaves','egson_articles','egson_settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

insert into public.egson_leave_types (name, sort) values
 ('事假',1),('病假',2),('特休',3),('補休',4),('婚假',5),('喪假',6),('公假',7),('生理假',8),('產假／陪產假',9);
insert into public.egson_settings (key, value) values ('leave_notice_days', '7'::jsonb);
