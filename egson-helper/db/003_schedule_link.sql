-- 艾格森小幫手：員工對應到 Firebase 排班系統（schedule-shift）裡的員工 id
alter table egson_employees add column if not exists schedule_emp_id text;
create unique index if not exists egson_employees_schedule_emp_id_key on egson_employees (schedule_emp_id) where schedule_emp_id is not null;
