// The copy batch as a job: created once, advanced a few copies at a time, resumable.
//
// Why a job and not one long request: a hundred copies do not fit in one call. The platform answers
// 503 after a few back-to-back rounds, and a request that long is a request that loses everything on
// the last second. Here the row in `jobs` carries the target and the progress, each step writes a few
// copies through the same /api/copy path (so the guard, the library and the duplicate rule all still
// apply), and a closed tab pauses the work instead of throwing it away.
//
// One copy job per project at a time (a partial unique index enforces it): a second press joins the
// running job rather than starting a second writer on the same rows.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { advanceCopyJob, copyJobOf, createCopyJob, type CopyJobPayload } from "../../../../lib/copy/job";

export const dynamic = "force-dynamic";

/** How many copies one step asks for: small enough to finish inside a request, big enough to move. */
const STEP = 4;

function clientFor(token: string) {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

export async function GET(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "not_configured" }, { status: 500 });
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated" }, { status: 401 });
  const projectId = new URL(request.url).searchParams.get("projectId") ?? "";
  if (!projectId) return NextResponse.json({ ok: false, code: "missing_project" }, { status: 400 });
  const job = await copyJobOf(clientFor(token), projectId);
  return NextResponse.json({ ok: true, job });
}

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "not_configured" }, { status: 500 });
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated" }, { status: 401 });

  let body: { projectId?: string; want?: number; step?: boolean };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body" }, { status: 400 });
  }
  const projectId = (body.projectId ?? "").trim();
  if (!projectId) return NextResponse.json({ ok: false, code: "missing_project" }, { status: 400 });

  const sb = clientFor(token);

  // A step: take the running job forward by one small batch. The token belongs to the caller, so the
  // writes stay under her own policies — nothing here runs with more power than she has.
  if (body.step) {
    const current = await copyJobOf(sb, projectId);
    if (!current) return NextResponse.json({ ok: false, code: "no_job" }, { status: 404 });
    const result = await advanceCopyJob({
      sb,
      job: current,
      step: STEP,
      generate: async (count) => {
        const res = await fetch(new URL("/api/copy", request.url), {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
          body: JSON.stringify({ projectId, count }),
        });
        const text = await res.text();
        try {
          return { status: res.status, body: JSON.parse(text) as { ok?: boolean; code?: string; message?: string; generated?: number; duplicates_dropped?: number; failed?: number } };
        } catch {
          return { status: res.status, body: null };
        }
      },
    });
    return NextResponse.json({ ok: true, job: result });
  }

  const want = Math.max(1, Math.min(500, Math.floor(Number(body.want) || 10)));
  const job = await createCopyJob(sb, projectId, want);
  if (!job) return NextResponse.json({ ok: false, code: "job_not_created", message: "الطابور مش متاح دلوقتي." }, { status: 500 });
  return NextResponse.json({ ok: true, job: job as CopyJobPayload & { id: string } });
}
