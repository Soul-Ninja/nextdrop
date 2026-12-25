import { z } from "zod";
import { recommend } from "@/lib/public/recommend";

// POST, not GET: the library stays out of URLs, logs and shared caches. It is used for this answer only.
const body = z.object({
  items: z.array(z.object({type: z.enum(["movie", "tv"]), id: z.int().min(1).max(99_999_999),
    status: z.enum(["plan", "watching", "watched"]), fav: z.boolean()})).min(1).max(200),
}).strict();

export async function POST(request: Request) {
  const text = await request.text();
  if (text.length > 20_000) return Response.json({error: "Too large"}, {status: 413});
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return Response.json({error: "Invalid JSON"}, {status: 400}); }
  const parsed = body.safeParse(raw);
  if (!parsed.success) return Response.json({error: "Invalid request"}, {status: 400});
  const result = await recommend(parsed.data.items).catch(() => null);
  if (!result) return Response.json({error: "Recommendations unavailable"}, {status: 503});
  return Response.json(result, {headers: {"Cache-Control": "no-store"}});
}
