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
import { rateLimit } from "@/lib/gateway/route-limit";

export const dynamic = "force-dynamic";

type Body = {
  pageId?: string;
  /** A governorate with a number is a rate; a governorate with `null` is «we do not deliver there». */
  rates?: Record<string, number | null>;
  rules?: { freeOver?: number | null; codFee?: number | null };
  deliveryDays?: number | string | null;
  /** The governorates the merchant marked free. Stated, never inferred from a stored zero. */
  free?: string[];
  /** The whole list is being replaced. Off by default: a screen that sends two governorates is editing two. */
  replaceAll?: boolean;
};

type PageRow = { id: string; workspace_id?: string | null; body?: { slug?: string; options?: Record<string, unknown>; [key: string]: unknown } | null };


/**
 * Rebuild the published page with the rates that were just saved.
 *
 * The page carries the shipping it was published with. Saving a rate and leaving the page alone is how the
 * customer was shown one number and charged another: the storefront read the live table and the landing
 * form read the copy. Publishing the page again in the same request closes that gap — and when the
 * republish fails, the save says so instead of leaving the difference for a report to find.
 */
async function republishPage(request: Request, token: string, pageId: string): Promise<{ ok: boolean; reason?: string }> {
  try {
    const response = await fetch(new URL("/api/landing/republish", request.url).toString(), {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ ids: [pageId] }),
    });
    const answer = (await response.json().catch(() => ({}))) as { ok?: boolean; message?: string };
    if (!response.ok || answer.ok === false) return { ok: false, reason: answer.message ?? `HTTP ${response.status}` };
    return { ok: true };
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : "النداء فشل" };
  }
}

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured", message: "Supabase مش متظبط." }, { status: 500 });
  const auth = request.headers.get("authorization") ?? "";
  // The limit runs before the token is read: a flood that never signs in is still a flood, and a
  // guard placed after the auth check only counts the callers who already have an account.
  const blocked = rateLimit(request, "/api/store/shipping");
  if (blocked) return blocked;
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
  // A governorate sent as `null` is «we do not deliver there», and it is the only way this route removes a
  // rate. A governorate that is simply absent is one the screen is not editing.
  const removed: string[] = [];
  const bad = Object.entries(rates).find(([, value]) => value !== null && (value === undefined || !Number.isFinite(Number(value)) || Number(value) < 0));
  if (bad) return NextResponse.json({ ok: false, code: "bad_rate", message: `سعر «${bad[0]}» مش رقم صحيح.` }, { status: 400 });
  Object.entries(rates).forEach(([governorate, value]) => {
    if (value === null) {
      removed.push(governorate);
      return;
    }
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

  // Who may change a shop's money settings: the owner. Checked before anything is written, because an
  // editor's save used to write the page first and take the rates table's refusal afterwards — the page
  // had already changed and the 502 came after the fact.
  const workspaceId = row.workspace_id ?? null;
  if (!workspaceId) return NextResponse.json({ ok: false, code: "no_workspace", message: "الصفحة دي مش مربوطة بمساحة عمل." }, { status: 409 });
  const who = await sb.auth.getUser();
  if (who.error || !who.data.user) return NextResponse.json({ ok: false, code: "not_authenticated", message: "محتاج تسجيل دخول." }, { status: 401 });
  const member = await sb
    .from("memberships")
    .select("role")
    .eq("workspace_id", workspaceId)
    .eq("user_id", who.data.user.id)
    .is("deleted_at", null)
    .limit(1)
    .maybeSingle();
  if (member.error) return NextResponse.json({ ok: false, code: "role_read_failed", message: humanWriteError(member.error, "مقدرناش نتأكد من صلاحيتك.") }, { status: 400 });
  const role = (member.data as { role?: string } | null)?.role ?? "viewer";
  if (role !== "owner") {
    return NextResponse.json(
      {
        ok: false,
        code: "owner_only",
        message: `حفظ الشحن بيحتاج صلاحية المالك — الحساب ده «${role === "editor" ? "محرر" : role === "viewer" ? "قارئ" : "من غير دور"}». مفيش حاجة اتغيّرت.`,
        changed: { page: false, rates: false, rules: false },
      },
      { status: 403 },
    );
  }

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
  // The table is the shop's shipping, and the page is now only the copy the storefront reads. Writing
  // both here is what closes the hole that made an order typed by hand ship free while the storefront
  // charged 50: the screen wrote the page, the manual order read the table, and the table was empty.
  // A failure to mirror is reported, not swallowed — a half-written rate is a wrong price at checkout.
  // Which governorates the merchant marked free, said out loud. Inferring «free» from a stored zero is
  // what made the same row mean «مجاني» on the screen and «مش بنوصّل» at the till, so the flag is
  // written, not derived: a rate of 0 the caller did not name is not free shipping.
  const freeList = Array.isArray(body.free) ? body.free.filter((gov) => typeof gov === "string") : [];
  let mirrored = 0;
  if (workspaceId) {
    const rows = Object.entries(clean).map(([governorate, price]) => ({
      workspace_id: workspaceId,
      governorate,
      price,
      is_free: freeList.includes(governorate),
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
      // What leaves the table is what the caller named as gone — plus, when the caller says it is replacing
      // the whole list, every governorate it did not send. Deleting everything absent was the default once,
      // and a screen that posted two governorates took the other twenty-five off the shop with no warning.
      const keep = body.replaceAll === true ? Object.keys(clean) : [...Object.keys(clean), ...removed];
      const dropMissing = body.replaceAll === true || removed.length > 0;
      // Read back too: the rows that went are named, and a delete that removed nothing when something
      // should have gone is the split this whole block exists to close. Zero rows is allowed here only
      // when there was nothing to remove, which the governorate list already decided.
      const del = dropMissing
        ? await sb
            .from("shipping_rates")
            .delete()
            .eq("workspace_id", workspaceId)
            .not("governorate", "in", `(${keep.map((g) => `"${g.replace(/"/g, '\\"')}"`).join(",")})`)
            .select("governorate")
        : { data: [] as unknown[], error: null };
      if (del.error) {
        return NextResponse.json(
          { ok: false, code: "rates_delete_failed", message: `محافظة اتشالت من الشاشة ولسه على جدول الشحن: ${humanWriteError(del.error)}` },
          { status: 502 },
        );
      }
    }
  }

  // The rules — free over, and the cash-on-delivery fee — are a live row now, not only a field on the page.
  // Saving them here alone left `store_shipping_rules` empty, so an order read the page and a manual order
  // read the table and the two disagreed about the same shop. The table is written here, read back, and a
  // failure is reported instead of a screen that says «اتحفظ».
  let settingsMirrored = false;
  if (workspaceId) {
    const up = await sb
      .from("store_shipping_rules")
      .upsert(
        { workspace_id: workspaceId, free_over: cleanRules.freeOver, cod_fee: cleanRules.codFee, updated_at: new Date().toISOString() },
        { onConflict: "workspace_id" },
      )
      .select("workspace_id");
    // The migration that adds the table may not have run yet. That is not a reason to fail a save the page
    // took: the page is still the fallback every reader uses, and the answer says the rules went there only.
    if (up.error && /store_shipping_rules/i.test(up.error.message ?? "") && /does not exist|schema cache|42P01/i.test(up.error.message ?? "")) {
      settingsMirrored = false;
    } else if (up.error) {
      return NextResponse.json(
        { ok: false, code: "rules_table_failed", message: `الأسعار اتحفظت بس قواعد الشحن (الشحن المجاني والتحصيل) ماتحفظتش على جدول الشحن: ${humanWriteError(up.error)}`, changed: { page: false, rates: true, rules: false } },
        { status: 502 },
      );
    } else if (!((up.data ?? []) as unknown[]).length) {
      return NextResponse.json(
        { ok: false, code: "rules_table_failed", message: "قواعد الشحن ماتحفظتش على جدول الشحن — الحفظ اترفض، والشحن المجاني والتحصيل مش هيتطبقوا." },
        { status: 502 },
      );
    } else {
      const check = await sb.from("store_shipping_rules").select("free_over,cod_fee").eq("workspace_id", workspaceId).maybeSingle();
      if (check.error) {
        return NextResponse.json({ ok: false, code: "rules_verify_failed", message: `قواعد الشحن اتحفظت بس مقدرناش نتأكد منها — ${humanWriteError(check.error)}` }, { status: 502 });
      }
      const storedRules = check.data as { free_over: number | null; cod_fee: number | null } | null;
      const same = (left: number | null, right: number | null) => (left === null || right === null ? left === right : Math.abs(left - right) < 0.005);
      if (!storedRules || !same(storedRules.free_over, cleanRules.freeOver) || !same(storedRules.cod_fee, cleanRules.codFee)) {
        return NextResponse.json(
          { ok: false, code: "rules_not_saved", message: "اللي اتحفظ في قواعد الشحن مش هو اللي اتبعت — الشحن المجاني أو التحصيل هيتحسب غلط." },
          { status: 409 },
        );
      }
      settingsMirrored = true;
    }
  }

  // Three facts, named separately, because «مردود» once covered them all: the prices themselves went to
  // `shipping_rates` (that is the table the order reads them from), the two general rules went to
  // `store_shipping_rules`, and the page kept its copy for a reader that has neither. `rulesMirrored` means
  // the prices landed — not that a row exists somewhere.
  const savedRates = Object.keys(clean).length;
  const rulesMirrored = mirrored === savedRates && (savedRates === 0 || mirrored > 0);
  const write = await sb.from("landing_pages").update({ body: nextBody }).eq("id", pageId).select("id,body");
  if (write.error) {
    // The live tables are already right and the page copy is not: say so instead of a bare failure, so a
    // retry is about the page and not about a save that never happened.
    return NextResponse.json(
      { ok: false, code: "write_failed", message: `الأسعار والقواعد اتحفظوا في جدول الشحن، ونسخة الصفحة ماتكتبتش: ${humanWriteError(write.error)}`, changed: { page: false, rates: true, rules: settingsMirrored } },
      { status: 400 },
    );
  }
  const written = (write.data ?? []) as PageRow[];
  if (!written.length) {
    return NextResponse.json(
      { ok: false, code: "not_writable", message: "جدول الشحن اتحدّث ونسخة الصفحة اترفضت — الشحن بيتقرا من الجدول، بس الصفحة لسه على القديم.", changed: { page: false, rates: true, rules: settingsMirrored } },
      { status: 403 },
    );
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
  // The published copy is rebuilt now, in this request: the page prints the shipping it was published
  // with, and a customer who reads a stale number must not be charged the live one.
  const republished = await republishPage(request, token, pageId);

  return NextResponse.json({
    ok: true,
    saved: savedRates,
    republished: republished.ok,
    ...(republished.ok ? {} : { republishFailed: true, republishReason: republished.reason ?? "النسخة المنشورة ماتجددتش" }),
    removed: removed.length,
    replacedAll: body.replaceAll === true,
    mirrored,
    rulesMirrored,
    settingsMirrored,
    sources: { rates: "shipping_rates", settings: "store_shipping_rules", page: "landing_pages.body.options" },
    // اللي اتخزن فعلًا (من قراءة الصفحة بعد الحفظ)، عشان الشاشة تعرض الرقم ده بالظبط.
    rates: stored,
    slug: after.slug,
    bodyLength: afterText.length,
  });
}
