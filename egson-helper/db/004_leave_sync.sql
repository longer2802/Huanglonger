-- 艾格森小幫手：假單同步到 Firebase 排班系統事件的狀態
-- ''＝沒有同步、'ok'＝已寫入、'removed'＝已刪除、'error:…'＝失敗原因
alter table egson_leaves add column if not exists schedule_sync text not null default '';
