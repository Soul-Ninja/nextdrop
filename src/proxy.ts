import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (/^\/[a-z]{2}(?:\/watchlist|\/titles\/[0-9a-f-]{36})?$/i.test(path) && path !== path.toLowerCase()) {
    const canonical = request.nextUrl.clone();
    canonical.pathname = path.toLowerCase();
    return NextResponse.redirect(canonical,308);
  }
  // The homepage and platforms page outside India render per visit (see [region]/now); the address bar keeps /us.
  const home = /^\/([a-z]{2})(\/platforms)?$/.exec(path);
  if (home && home[1] !== "in") {
    const live = request.nextUrl.clone();
    live.pathname = `/${home[1]}/now${home[2] ?? ""}`;
    return NextResponse.rewrite(live);
  }
  return NextResponse.next();
}
// Run only on paths that need a redirect or rewrite, so ordinary visits (and all of India) skip the proxy (it bills per call).
export const config = {matcher:["/((?:[A-Z][A-Za-z]|[a-z][A-Z])(?:/.*)?)", "/([A-Za-z]{2}/titles/[^/]*[A-F][^/]*)", "/((?!in/|in$)[a-z]{2}(?:/platforms)?)"]};
