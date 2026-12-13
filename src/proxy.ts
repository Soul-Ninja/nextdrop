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
export const config = {matcher:["/((?!api|_next|favicon.ico).*)"]};
