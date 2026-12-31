import { handleHealth } from "./_lib/handlers.js";
export function GET() {
  return handleHealth();
}
