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
  // The customer's own note, and the delivery amount that was added into `total`. Both are optional;
  // an order that did not carry them keeps null rather than a zero that would read as "free".
  const notes = String(body.notes ?? "").trim().slice(0, 500);
  const shippingRaw = Number(body.shipping);
  const shipping = body.shipping != null && Number.isFinite(shippingRaw) && shippingRaw >= 0 ? Math.round(shippingRaw) : null;
  if (!name || !phone || !governorate || !address) {
    return NextResponse.json({ ok: false, code: "missing_fields", message: "الاسم والموبايل والمحافظة والعنوان مطلوبين." }, { status: 400 });
  }
  if (!/^0?1[0-9]{9}$/.test(phone.replace(/\s|-/g, ""))) {
    return NextResponse.json({ ok: false, code: "bad_phone", message: "رقم الموبايل مش مظبوط." }, { status: 400 });
  }

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

  // Whose order is this? The page it came from owns it, and the page's own workspace is the answer —
  // read here, server-side, because the browser could say anything. Without it the row would be
  // stored with no owner and the scoped read policy (0061) would hide it from everyone, so the
  // response says `unscoped: true` instead of pretending the order landed in someone's list.
  let workspaceId: string | null = null;
  if (landingId) {
    const page = await sb.from("landing_pages").select("workspace_id").eq("id", landingId).maybeSingle();
    if (page.error) {
      // The order still gets stored: losing a real customer's order over a failed lookup is worse than
      // an unattributed row that can be attributed later.
      return await store(null, page.error.message);
    }
    workspaceId = (page.data as { workspace_id?: string } | null)?.workspace_id ?? null;
  }

  async function store(owner: string | null, warning?: string) {
    // No returning clause: reading the row back needs a select policy, and a visitor placing an order
    // has no business reading orders. The insert alone is the proof the order landed.
    const written = await sb.from("landing_orders").insert({
      ...(orderId ? { id: orderId } : {}),
      landing_id: landingId || null,
      workspace_id: owner,
      name,
      phone,
      governorate,
      address,
      bundle,
      total: Number.isFinite(total) ? Math.round(total) : null,
      ...(notes ? { notes } : {}),
      ...(shipping === null ? {} : { shipping }),
    });
    if (written.error) return NextResponse.json({ ok: false, code: "store_failed", message: written.error.message }, { status: 400 });
    return NextResponse.json({
      ok: true,
      orderId: orderId || null,
      ...(owner ? {} : { unscoped: true, message: warning ?? "الأوردر اتسجل من غير لينك لاندنج معروف، فمش هيظهر في قايمة حد لحد ما يتربط بمشروع." }),
    });
  }

  return await store(workspaceId);
}
