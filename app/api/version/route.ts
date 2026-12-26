// What a caller may rely on: the version, the versions, and the limits per route.
import { NextResponse } from "next/server";
import { CURRENT_VERSION, SUPPORTED_VERSIONS, versionHeaders } from "../../../lib/gateway/version";
import { ROUTE_LIMITS } from "../../../lib/gateway/rate-limit";
import { WEBHOOK_EVENTS } from "../../../lib/gateway/webhooks";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(
    {
      ok: true,
      version: CURRENT_VERSION,
      versions: SUPPORTED_VERSIONS,
      limits: ROUTE_LIMITS,
      webhook_events: WEBHOOK_EVENTS,
    },
    { headers: versionHeaders(CURRENT_VERSION) },
  );
}
