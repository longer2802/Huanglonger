import { handleApp } from "./_lib/handlers.js";
export function POST(req: Request) {
  return handleApp(req);
}
