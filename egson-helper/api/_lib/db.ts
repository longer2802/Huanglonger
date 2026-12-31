import postgres from "postgres";

let client: ReturnType<typeof postgres> | null = null;

/** 只用 egson_app 專用帳號連線（DATABASE_URL 只放在 Vercel 環境變數）。 */
export function db() {
  if (client) return client;
  const url = process.env.DATABASE_URL;
  if (!url) throw new AppError("系統尚未設定資料庫連線（DATABASE_URL）", 500, "no_db");
  client = postgres(url, {
    prepare: false, // Supabase 交易模式連線池不支援 prepared statements
    max: 3,
    idle_timeout: 20,
    connect_timeout: 10,
    // date / time 欄位保留原字串，避免時區換算造成差一天
    types: {
      date: { to: 1082, from: [1082], serialize: (x: string) => x, parse: (x: string) => x },
      time: { to: 1083, from: [1083], serialize: (x: string) => x, parse: (x: string) => x.slice(0, 5) },
    },
  });
  return client;
}

export class AppError extends Error {
  constructor(message: string, public status = 400, public code = "bad_request") {
    super(message);
  }
}
