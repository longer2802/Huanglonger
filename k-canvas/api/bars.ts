import { handleBars } from "./_lib/sources.js";
export function GET(req: Request) {
  return handleBars(req, process.env);
}
