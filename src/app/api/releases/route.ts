import { handle } from "../../../lib/public/api";

export async function GET(request: Request) {
  return handle(request, "releases");
}
