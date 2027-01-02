// تنبيهات المنصة للشاشة — قراءة بس، ولأدمن المنصة فقط.
//
// التنبيهات مش تبع مساحة، فمش ممكن تتقري بتوكن عادي: الراوت بيسأل `is_platform_admin()` بتوكن المتصل
// نفسه، والدالة دي في القاعدة (ميجريشن `0103`) وبتقرا من `role_permissions`. مفيش دور مكتوب في الكود،
// ومفيش مفتاح خدمة هنا — القراءة بحساب اللي فاتح الشاشة.
//
// `open` هي اللي محتاجة تصرف، و`recent` سجل آخر ٥٠ تنبيه اتقفل أو اتعلّم — عشان «امتى وقف» يبقى سؤال
// ليه جواب من الشاشة مش من اللوج.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "@/lib/config";
import { humanWriteError } from "@/lib/ui/error-text";

export const dynamic = "force-dynamic";

function bearer(request: Request): string {
  const header = request.headers.get("authorization") ?? "";
  return header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
}

export async function GET(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const token = bearer(request);
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const me = await sb.auth.getUser();
  if (me.error || !me.data.user) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });

  // الدور من القاعدة، مش من الكود: نفس المصدر اللي بيحكم على باقي شاشات المنصة.
  const admin = await sb.rpc("is_platform_admin");
  if (admin.error) {
    return NextResponse.json({ ok: false, code: "admin_check_failed", message: humanWriteError(admin.error, "مقدرناش نتأكد من صلاحية الأدمن دلوقتي.") }, { status: 500 });
  }
  if (admin.data !== true) {
    return NextResponse.json(
      { ok: false, code: "not_platform_admin", message: "الشاشة دي لأدمن المنصة — الحساب ده مش أدمن." },
      { status: 403 },
    );
  }

  const [open, recent] = await Promise.all([
    sb
      .from("ops_alerts")
      .select("id,key,severity,title,action,metrics,status,count,first_seen_at,last_seen_at")
      .eq("status", "open")
      .order("last_seen_at", { ascending: false })
      .limit(100),
    sb
      .from("ops_alerts")
      .select("id,key,severity,title,status,count,first_seen_at,last_seen_at")
      .neq("status", "open")
      .order("last_seen_at", { ascending: false })
      .limit(50),
  ]);

  const first = open.error ?? recent.error;
  if (first) return NextResponse.json({ ok: false, code: "read_failed", message: first.message }, { status: 500 });

  return NextResponse.json(
    { ok: true, open: open.data ?? [], recent: recent.data ?? [] },
    { headers: { "cache-control": "no-store" } },
  );
}
