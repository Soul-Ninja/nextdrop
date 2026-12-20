import { z } from "zod";
import { region } from "@/lib/domain/release";
import { calendarZone } from "@/lib/public/calendar";
import { followStates } from "@/lib/public/follow";
import { todayIn } from "@/lib/public/release";

// POST, not GET: the list stays out of URLs, logs and shared caches.
const body = z.object({
  region,
  items: z.array(z.object({type: z.enum(["movie", "tv"]), id: z.int().min(1).max(99_999_999)})).min(1).max(60),
}).strict();

export async function POST(request: Request) {
  const text = await request.text();
  if (text.length > 8_000) return Response.json({error: "Too large"}, {status: 413});
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return Response.json({error: "Invalid JSON"}, {status: 400}); }
  const parsed = body.safeParse(raw);
  if (!parsed.success) return Response.json({error: "Invalid request"}, {status: 400});
  const {region: code, items} = parsed.data;
  const states = await followStates(code, items, todayIn(calendarZone(code)));
  return Response.json({states}, {headers: {"Cache-Control": "no-store"}});
}
