import { handleStocks } from "./_lib/sources.js";
export function GET() {
  return handleStocks();
}
