// The built-in template library, as data.
//
// The list lives in `lib/landing/templates.ts`, which imports the renderer's option types. The
// browser is not allowed to pull the renderer in (see lib/repo-invariants.test.ts), so the screens
// that only need the names and the options read them here, from the server.
import { NextResponse } from "next/server";
import { TEMPLATES } from "../../../../lib/landing/templates";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ ok: true, count: TEMPLATES.length, templates: TEMPLATES });
}
