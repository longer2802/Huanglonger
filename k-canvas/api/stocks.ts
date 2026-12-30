import { handleStocks } from "./_lib/sources";
export function GET() {
  return handleStocks();
}
