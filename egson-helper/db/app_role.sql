-- 後台專用帳號：只能讀寫 egson_ 資料表，碰不到同專案的其他資料。
-- 密碼另外設定（不寫在程式碼裡）。
create role egson_app login noinherit;
grant usage on schema public to egson_app;
do $$ declare t text; begin
  foreach t in array array['egson_stores','egson_shifts','egson_employees','egson_attendance','egson_leave_types','egson_leaves','egson_articles','egson_settings'] loop
    execute format('grant select, insert, update, delete on public.%I to egson_app', t);
    execute format('alter table public.%I force row level security', t);
    execute format('drop policy if exists egson_app_all on public.%I', t);
    execute format('create policy egson_app_all on public.%I for all to egson_app using (true) with check (true)', t);
  end loop;
end $$;
