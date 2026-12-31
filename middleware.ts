// The gateway in front of the API, off unless it is turned on.
//
// The owner approved applying the limit and the version to every API route, on one condition: a smoke
// test first proves that no route changed behaviour. So this file is inert until GATEWAY_GUARD=on:
// with the variable unset it calls next() and nothing else, which means the deploy that adds it cannot
// change a single response. Turning it on is a config change after the smoke passes; turning it off
// again is the same change, and if the smoke shows any route differing, the guard stays off.
import { NextResponse, type NextRequest } from "next/server";
import { guard } from "./lib/gateway/guard";

export const config = { matcher: ["/api/:path*", "/s/:path*"] };

export function middleware(request: NextRequest) {
  // A store page that does not exist is a real 404, and Next answers a 404 through the not-found
  // boundary — which receives no route params. The shop's slug rides along in a header so that page can
  // still carry her name and her colours instead of a nameless grey apology.
  const pathname = new URL(request.url).pathname;
  if (pathname.startsWith("/s/")) {
    const headers = new Headers(request.headers);
    headers.set("x-store-slug", decodeURIComponent(pathname.split("/")[2] ?? ""));
    return NextResponse.next({ request: { headers } });
  }

  if ((process.env.GATEWAY_GUARD ?? "").trim().toLowerCase() !== "on") return NextResponse.next();

  const token = (request.headers.get("authorization") ?? "").replace(/^bearer\s+/i, "").trim();
  // The caller is the token when there is one, so one person's burst cannot spend another's window.
  const caller = token || request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "anonymous";
  const route = `${request.method} ${new URL(request.url).pathname}`;
  const gate = guard(request, route, caller);
  if (!gate.ok) return gate.response;

  const response = NextResponse.next();
  for (const [key, value] of Object.entries(gate.headers)) response.headers.set(key, value);
  return response;
}
