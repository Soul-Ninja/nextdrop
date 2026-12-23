import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (/^\/[a-z]{2}(?:\/watchlist|\/titles\/[0-9a-f-]{36})?$/i.test(path) && path !== path.toLowerCase()) {
    const canonical = request.nextUrl.clone();
    canonical.pathname = path.toLowerCase();
    return NextResponse.redirect(canonical,308);
  }
  return NextResponse.next();
}
// Run only on paths that can need the lowercase redirect, so ordinary visits skip the proxy (it bills per call).
export const config = {matcher:["/((?:[A-Z][A-Za-z]|[a-z][A-Z])(?:/.*)?)", "/([A-Za-z]{2}/titles/[^/]*[A-F][^/]*)"]};
