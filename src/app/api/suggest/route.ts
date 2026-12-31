import { suggestions } from "@/lib/public/browse";

// Suggestions for the header search. GET so the browser and the CDN can cache each typed prefix;
// the query is what the visitor typed into a public search box, the same as the search page URL.
export async function GET(request: Request) {
  const typed = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 60);
  if (typed.length < 2) return Response.json({items: []});
  const found = await suggestions(typed).catch(() => null);
  if (!found) return Response.json({error: "Suggestions unavailable"}, {status: 503, headers: {"Cache-Control": "no-store"}});
  // A list missing one of its sources is shown but not cached, so the next visitor gets the whole answer.
  return Response.json({items: found.items}, {headers: found.complete
    ? {"Cache-Control": "public, max-age=300", "Vercel-CDN-Cache-Control": "max-age=3600, stale-while-revalidate=86400"}
    : {"Cache-Control": "no-store"}});
}
