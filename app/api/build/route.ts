// Which build is live, in one request.
//
// `/api/version` answers with the API version, which moves when the API's shape moves — not when the
// code ships. That left every "did my change land?" question open. This route answers it: the commit
// the running bundle was built from, the branch, and the build's own timestamp.
//
// The values are put in the bundle by `next.config.ts` (`env`), so they are the build's, not the
// request's. A local run has no CI variables and says `dev`.
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    ok: true,
    commit: process.env.BUILD_COMMIT ?? "dev",
    branch: process.env.BUILD_BRANCH ?? "dev",
    built_at: process.env.BUILT_AT ?? null,
  });
}
