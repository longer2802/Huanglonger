import { handleBars } from "./_lib/sources";
export function GET(req: Request) {
  return handleBars(req, process.env);
}
