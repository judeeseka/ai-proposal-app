import { type NextRequest, NextResponse } from "next/server";
import { RETURN_PATH_HEADER } from "@/lib/return-path";

/** Tells the dashboard which page was asked for, so signing in can return there. It checks nothing: Express does that. */
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set(RETURN_PATH_HEADER, request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: "/dashboard/:path*" };
