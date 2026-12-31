import { handleImg } from "./_lib/img.js";
export function GET(req: Request) {
  return handleImg(req);
}
