// The order form's endpoint. A form that looks like it works and stores nothing is worse than no
// form, so this writes the order and says plainly when it could not.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body" }, { status: 400 });
  }
  const name = String(body.name ?? "").trim();
  const phone = String(body.phone ?? "").trim();
  const governorate = String(body.governorate ?? "").trim();
  const address = String(body.address ?? "").trim();
  const bundle = String(body.bundle ?? "").trim();
  const landingId = String(body.landingId ?? "").trim();
  const orderId = String(body.orderId ?? "").trim();
  const total = Number(body.total ?? 0);
  if (!name || !phone || !governorate || !address) {
    return NextResponse.json({ ok: false, code: "missing_fields", message: "الاسم والموبايل والمحافظة والعنوان مطلوبين." }, { status: 400 });
  }
  if (!/^0?1[0-9]{9}$/.test(phone.replace(/\s|-/g, ""))) {
    return NextResponse.json({ ok: false, code: "bad_phone", message: "رقم الموبايل مش مظبوط." }, { status: 400 });
  }

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  // No returning clause: reading the row back needs a select policy, and a visitor placing an order
  // has no business reading orders. The insert alone is the proof the order landed.
  const written = await sb.from("landing_orders").insert({
    ...(orderId ? { id: orderId } : {}),
    landing_id: landingId || null,
    name,
    phone,
    governorate,
    address,
    bundle,
    total: Number.isFinite(total) ? Math.round(total) : null,
  });
  if (written.error) return NextResponse.json({ ok: false, code: "store_failed", message: written.error.message }, { status: 400 });
  return NextResponse.json({ ok: true, orderId: orderId || null });
}
