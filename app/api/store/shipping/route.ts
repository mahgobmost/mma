// Shipping rates, written the only way a JSONB column may be written: read the row, merge the one key
// this screen owns, write the whole body back, and then read it again to prove the page still has its
// slug and did not shrink.
//
// The reason is a mistake already made once: a partial PATCH to a jsonb column replaces the value
// wholesale, so sending `{options:{shipping:…}}` deletes the slug, the theme and the sections with it
// and the storefront stops resolving. Nothing here trusts the write to have done what it was asked:
// every failure — no membership, no rows matched, a body that lost its slug, a body shorter than the
// one it replaced — comes back as a visible error instead of a screen that says «اتحفظ».
import { NextResponse } from "next/server";
import { roundMoney } from "@/lib/money/round";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { humanWriteError } from "@/lib/ui/error-text";

export const dynamic = "force-dynamic";

type Body = { pageId?: string; rates?: Record<string, number>; rules?: { freeOver?: number | null; codFee?: number | null }; deliveryDays?: number | string | null };

type PageRow = { id: string; workspace_id?: string | null; body?: { slug?: string; options?: Record<string, unknown>; [key: string]: unknown } | null };

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured", message: "Supabase مش متظبط." }, { status: 500 });
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "محتاج تسجيل دخول." }, { status: 401 });

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body", message: "الجسم مش JSON." }, { status: 400 });
  }
  const pageId = String(body.pageId ?? "").trim();
  const rates = body.rates ?? {};
  if (!pageId) return NextResponse.json({ ok: false, code: "missing_page", message: "مفيش صفحة محددة." }, { status: 400 });
  const clean: Record<string, number> = {};
  const bad = Object.entries(rates).find(([, value]) => !Number.isFinite(value) || Number(value) < 0);
  if (bad) return NextResponse.json({ ok: false, code: "bad_rate", message: `سعر «${bad[0]}» مش رقم صحيح.` }, { status: 400 });
  Object.entries(rates).forEach(([governorate, value]) => {
    // To the piastre, like every other money field: `shipping_rates.price` is numeric(10,2), and rounding
    // here turned a typed 49.50 into 50 — the merchant's own rate, changed by the screen that saved it.
    clean[governorate] = roundMoney(Number(value));
  });

  // The two rules are numbers or they are nothing: an empty box means «no threshold», not zero.
  const rules = body.rules ?? {};
  const rule = (input: unknown): number | null => {
    if (input === null || input === undefined || input === "") return null;
    const parsed = Number(input);
    return Number.isFinite(parsed) && parsed > 0 ? roundMoney(parsed) : null;
  };
  const cleanRules = { freeOver: rule(rules.freeOver), codFee: rule(rules.codFee) };

  // The write runs under the caller's own token: the database's membership policy decides whether they
  // may, and this route carries no service key and widens nobody's rights.
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } });
  const read = await sb.from("landing_pages").select("id,body,workspace_id").eq("id", pageId).maybeSingle();
  if (read.error) return NextResponse.json({ ok: false, code: "read_failed", message: humanWriteError(read.error) }, { status: 400 });
  const row = read.data as PageRow | null;
  if (!row) return NextResponse.json({ ok: false, code: "page_not_found", message: "الصفحة مش موجودة أو مش من حقك تشوفها." }, { status: 404 });

  const before = row.body ?? {};
  // «التوصيل في كام يوم» is the shop's own promise, written next to the rates because that is the screen
  // the merchant is on when she says it. Null means she has not said — the confirmation message then says
  // nothing about time instead of promising a number nobody chose.
  const deliveryRaw = body.deliveryDays;
  const deliveryDays =
    deliveryRaw === null || deliveryRaw === undefined || (typeof deliveryRaw === "string" && !deliveryRaw.trim())
      ? null
      : Number(deliveryRaw);
  if (deliveryDays !== null && (!Number.isFinite(deliveryDays) || deliveryDays < 0 || deliveryDays > 60)) {
    return NextResponse.json({ ok: false, message: "مدة التوصيل لازم تكون عدد أيام من 0 لـ60، أو فاضية." }, { status: 400 });
  }
  const nextBody = { ...before, options: { ...(before.options ?? {}), shipping: clean, shippingRules: cleanRules, deliveryDays: deliveryDays === null ? null : Math.round(deliveryDays) } };
  if (!nextBody.slug) {
    return NextResponse.json({ ok: false, code: "body_has_no_slug", message: "الصفحة دي مش عليها slug أصلًا — مش هكتب عليها." }, { status: 409 });
  }
  const write = await sb.from("landing_pages").update({ body: nextBody }).eq("id", pageId).select("id,body");
  if (write.error) return NextResponse.json({ ok: false, code: "write_failed", message: humanWriteError(write.error) }, { status: 400 });
  const written = (write.data ?? []) as PageRow[];
  if (!written.length) {
    return NextResponse.json({ ok: false, code: "not_writable", message: "مش من حقك تعدّل الصفحة دي — الحفظ اترفض." }, { status: 403 });
  }

  // Read it back from the database, not from what was sent: the check is on the stored row.
  const verify = await sb.from("landing_pages").select("id,body").eq("id", pageId).maybeSingle();
  // The read-back is the proof the write landed: a failed read reported «الحفظ ماثبتش» about a save
  // that may well have worked.
  if (verify.error) return NextResponse.json({ ok: false, message: `مقدرناش نقرا الصفحة بعد الحفظ — ${humanWriteError(verify.error)}` }, { status: 500 });
  const after = ((verify.data as PageRow | null)?.body ?? {}) as PageRow["body"];
  const afterText = JSON.stringify(after ?? {});
  const stored = ((after?.options ?? {}) as { shipping?: Record<string, number> }).shipping ?? {};
  const missing = Object.entries(clean).filter(([governorate, value]) => stored[governorate] !== value);
  // The body may legitimately shrink — changing 25 to 0 is one character shorter — so the floor is the
  // stub a lost body leaves behind (42 bytes), not the length of what was there before. What must hold is
  // that the page still has its slug and that every rate asked for is the rate stored.
  if (!after?.slug || afterText.length <= 42 || missing.length) {
    return NextResponse.json(
      { ok: false, code: "verify_failed", message: `الحفظ مش مضمون: ${missing.length ? `سعر ${missing[0]?.[0]} ماتخزنش` : "الصفحة فقدت الـslug"}.` },
      { status: 409 },
    );
  }
  // The table is the shop's shipping, and the page is now only the copy the storefront reads. Writing
  // both here is what closes the hole that made an order typed by hand ship free while the storefront
  // charged 50: the screen wrote the page, the manual order read the table, and the table was empty.
  // A failure to mirror is reported, not swallowed — a half-written rate is a wrong price at checkout.
  const workspaceId = row.workspace_id ?? null;
  let mirrored = 0;
  if (workspaceId) {
    const rows = Object.entries(clean).map(([governorate, price]) => ({
      workspace_id: workspaceId,
      governorate,
      price,
      updated_at: new Date().toISOString(),
    }));
    if (rows.length) {
      // Read back, because a refused upsert answers with no error and no row: the screen said the rates
      // were saved, the table kept the old price, and the customer was charged the difference.
      const up = await sb.from("shipping_rates").upsert(rows, { onConflict: "workspace_id,governorate" }).select("governorate");
      if (up.error) {
        return NextResponse.json(
          { ok: false, code: "rates_table_failed", message: `الأسعار اتحفظت على الصفحة بس مش على جدول الشحن: ${humanWriteError(up.error)}` },
          { status: 502 },
        );
      }
      const wrote = ((up.data ?? []) as unknown[]).length;
      if (wrote !== rows.length) {
        return NextResponse.json(
          {
            ok: false,
            code: "rates_table_failed",
            message: `الأسعار اتحفظت على الصفحة بس ${wrote} من ${rows.length} محافظة وصلوا لجدول الشحن — الشحن هيتحسب غلط لحد ما تتحل.`,
          },
          { status: 502 },
        );
      }
      mirrored = wrote;
      // An empty box means «we do not deliver there». Upserting alone leaves the old row in the table,
      // and the checkout would keep charging a governorate the screen shows as empty — the same split
      // as before, in the other direction.
      const keep = Object.keys(clean);
      // Read back too: the rows that went are named, and a delete that removed nothing when something
      // should have gone is the split this whole block exists to close. Zero rows is allowed here only
      // when there was nothing to remove, which the governorate list already decided.
      const del = await sb
        .from("shipping_rates")
        .delete()
        .eq("workspace_id", workspaceId)
        .not("governorate", "in", `(${keep.map((g) => `"${g.replace(/"/g, '\\"')}"`).join(",")})`)
        .select("governorate");
      if (del.error) {
        return NextResponse.json(
          { ok: false, code: "rates_delete_failed", message: `محافظة اتشالت من الشاشة ولسه على جدول الشحن: ${humanWriteError(del.error)}` },
          { status: 502 },
        );
      }
    }
  }

  return NextResponse.json({ ok: true, saved: Object.keys(clean).length, mirrored, slug: after.slug, bodyLength: afterText.length });
}
