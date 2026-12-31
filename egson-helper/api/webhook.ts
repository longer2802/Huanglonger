import { handleWebhook } from "./_lib/handlers.js";
export function POST(req: Request) {
  return handleWebhook(req);
}
export function GET() {
  return new Response("ok");
}
