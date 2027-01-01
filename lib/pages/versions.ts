// «رجّع اللي قبلها»: كل «حفظ» في المحرر بيعدّي على trigger في القاعدة بيسجّل **الجسم القديم** في
// `landing_page_versions`. يعني آخر صف هناك هو الحالة اللي كانت قبل آخر حفظ.
// الشاشة كانت مالهاش أي طريق للرجوع: الحفظ اللي بيمسح سطر أو بيكسر قسم كان نهائي.
//
// الحفظ العادي هو اللي بيكتب النسخة (trigger)، فمفيش كتابة إضافية هنا؛ الرجوع نفسه كتابة على
// `landing_pages` — ومعاها `.select("id")` عشان نعرف إن الصف اتغير فعلًا (RLS بترفض بصفر صفوف من غير خطأ).

export type PageVersion = {
  id: string;
  body: unknown;
  headline: string | null;
  written_by: string | null;
  written_at: string;
  source: string | null;
};

type Answer = PromiseLike<{ data: unknown; error: { message: string } | null }>;
type VersionQuery = Answer & { order?: (column: string, options: { ascending: boolean }) => VersionQuery; limit?: (n: number) => VersionQuery };
type VersionReader = {
  from: (table: string) => {
    select: (columns: string) => {
      eq: (column: string, value: string) => VersionQuery;
    };
  };
};

/** آخر نسخة محفوظة للصفحة — الحالة اللي قبل آخر حفظ. */
export async function latestVersion(sb: VersionReader, pageId: string): Promise<{ version: PageVersion | null; error: string | null }> {
  if (!pageId) return { version: null, error: null };
  let query = sb.from("landing_page_versions").select("id,body,headline,written_by,written_at,source").eq("page_id", pageId);
  if (typeof query.order === "function") query = query.order("written_at", { ascending: false });
  if (typeof query.limit === "function") query = query.limit(1);
  const read = await query;
  if (read.error) return { version: null, error: read.error.message };
  const rows = (read.data ?? []) as PageVersion[];
  const first = rows[0] ?? null;
  return { version: first && first.body ? first : null, error: null };
}

type RpcClient = {
  rpc: (name: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
};

/**
 * يرجّع الصفحة لنسخة، عن طريق دالة القاعدة `restore_landing_page`.
 *
 * ليه RPC مش كتابة مباشرة: الـslug جوه الجسم نفسه (`body->>'slug'`) وعليه فهرس فريد على
 * `lower(btrim(body->>'slug'))`. الكتابة المباشرة بجسم فيه slug متاخد بتفشل المعاملة كلها
 * (`duplicate key ... landing_pages_slug_uniq`) — فالدالة هي اللي بتشيل الـslug من الجسم وتصفّر العمود
 * لو متاخد، وبترجّع `slug_freed` عشان الشاشة تقول للمستخدم يختار رابط جديد بدل ما الرجوع يفشل كله.
 */
export async function restoreVersion(
  sb: RpcClient,
  pageId: string,
  versionId: string,
): Promise<{ ok: boolean; message: string; slugFreed: boolean }> {
  if (!pageId || !versionId) return { ok: false, message: "مفيش نسخة أرجّع لها.", slugFreed: false };
  const call = await sb.rpc("restore_landing_page", { p_page: pageId, p_version: versionId });
  if (call.error) {
    // الدالة لسه ماتعملتش على الحي: الحالة بتتقال بالاسم بدل خطأ قاعدة خام.
    if (/could not find the function|does not exist|schema cache/i.test(call.error.message)) {
      return { ok: false, message: "الرجوع محتاج تحديث القاعدة (`restore_landing_page`) — لسه ماتطبقش على المتجر ده.", slugFreed: false };
    }
    return { ok: false, message: `الرجوع مامشيش — ${call.error.message}`, slugFreed: false };
  }
  const body = (call.data ?? {}) as { ok?: boolean; written_at?: string; slug_freed?: boolean; changed?: boolean; message?: string };
  if (!body.ok) return { ok: false, message: body.message ?? "الرجوع مامشيش — جرّب تاني.", slugFreed: false };
  // `changed: false` معناها النسخة دي مطابقة للصفحة: الدالة كتبت نفس القيمة. «تم» هنا كذب مهذّب —
  // التاجر بيعمل reload ويلاقي كل حاجة زي ما هي ويفتكر إن الرجوع اشتغل.
  if (body.changed === false) {
    return { ok: false, message: "النسخة دي مطابقة للصفحة — مفيش حاجة ترجع. جرّب نسخة أقدم من «النسخ».", slugFreed: false };
  }
  const slugFreed = body.slug_freed === true;
  const when = body.written_at ? clockOf(body.written_at) : "";
  if (slugFreed) {
    return { ok: true, message: `رجعت لنسخة ${when} — بس رابطها القديم بقى مستخدم، اختار رابط جديد قبل النشر.`, slugFreed: true };
  }
  return { ok: true, message: when ? `رجعت لنسخة ${when}` : "رجعت للنسخة اللي قبلها.", slugFreed: false };
}

/** الساعة والدقيقة بتوقيت القاهرة، زي ما الشاشة بتقولها. */
export function clockOf(iso: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "قديمة";
  return new Intl.DateTimeFormat("ar-EG", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Cairo", hour12: false }).format(at);
}

/**
 * نفس الجسم؟ مقارنة مستقرة على ترتيب المفاتيح.
 *
 * الرجوع لازم يتأكد من الصفحة بعد النداء: الدالة على الحي بترجّع `ok: true` والصف ما بيتغيّرش،
 * فالشاشة كانت بتقول «رجعت لنسخة ٠٤:٠٧» والتاجر بيعمل reload ويلاقي المحتوى زي ما هو. الرد بتاع الدالة
 * مش دليل — الصف هو الدليل.
 */
export function sameBody(a: unknown, b: unknown): boolean {
  return stable(a) === stable(b);
}

function stable(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value ?? null) ?? "null";
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>).sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0));
  return `{${entries.map(([key, inner]) => `${JSON.stringify(key)}:${stable(inner)}`).join(",")}}`;
}
