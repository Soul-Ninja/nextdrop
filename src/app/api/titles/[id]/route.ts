import { handle } from "../../../../lib/public/api";

export async function GET(request: Request, { params }: { params: Promise<{id:string}> }) {
  return handle(request, "titles", (await params).id);
}
