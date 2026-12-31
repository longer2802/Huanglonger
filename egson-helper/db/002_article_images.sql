-- 艾格森の小約定、獎勵活動的圖片（手機端先壓縮成 JPEG，單張 ≤ 1 MB）
create table public.egson_article_images (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.egson_articles(id) on delete cascade,
  sort int not null default 0,
  mime text not null check (mime in ('image/jpeg','image/png','image/webp')),
  data bytea not null check (octet_length(data) <= 1048576),
  width int not null check (width between 1 and 10000),
  height int not null check (height between 1 and 20000),
  created_at timestamptz not null default now()
);
create index on public.egson_article_images (article_id, sort);
alter table public.egson_article_images enable row level security;
alter table public.egson_article_images force row level security;
revoke all on public.egson_article_images from anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'egson_app') then
    grant select, insert, update, delete on public.egson_article_images to egson_app;
    create policy egson_app_all on public.egson_article_images for all to egson_app using (true) with check (true);
  end if;
end $$;

-- 文章排序（也是「多頁訊息」卡片的順序）
alter table public.egson_articles add column if not exists sort int not null default 0;
