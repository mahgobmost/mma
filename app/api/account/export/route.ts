// «نزّل بياناتي» — كل اللي إنت صاحبه، في ملف واحد، ومكتوب فيه فين وقف.
//
// النسخة الأولى كانت بتصدّر المساحات والمنتجات والأوردرات بس. الشاشة بتوعد بحق الوصول، والملف اللي
// بيسيب بنود الأوردر والمرتجعات والتقييمات والسلال والفريق بره هو تصدير ناقص بيتقرا كأنه كامل.
//
// اللي اتغير: خطة أقسام واحدة (`lib/exports/account.ts`) بسقف لكل جدول، وكل قسم بيرجّع حصيلته —
// كام صف، والسقف كام، وهل اتقصّ، ولو فشل: فشل. أي قسم فشل = الملف مابينزلش ناقص (نفس قاعدة الأول).
//
// القراءة بتتم بترتيب، مش كلها مرة واحدة: عشرة استعلامات متوازية على Worker ذاكرته ١٢٨ ميجا وحد
// subrequests ٥٠ في الطلب — الترتيب أرخص وأسلم، والتصدير مش مسار تفاعلي.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { auditRow } from "../../../../lib/audit/events";
import { EXPORT_SECTIONS, sectionResult, summariseSections, type SectionResult } from "../../../../lib/exports/account";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const me = await sb.auth.getUser();
  if (me.error || !me.data.user) return NextResponse.json({ ok: false, code: "not_authenticated", message: "الجلسة مش صالحة." }, { status: 401 });

  const memberships = await sb.from("memberships").select("workspace_id,role,created_at").eq("user_id", me.data.user.id).is("deleted_at", null);
  if (memberships.error) {
    return NextResponse.json({ ok: false, code: "export_read_failed", message: "مقدرناش نقرا مساحاتك، فالملف مش هينزل ناقص." }, { status: 500 });
  }
  // الدور كان بيتقرا ومش بيتستخدم: أي حساب — حتى المشاهد — كان بينزّل أوردرات المتجر وسلاله وتقييمات
  // عملائه وسجل تدقيقه كامل. الملف ده حق الوصول لبياناتك، وبيانات المتجر مش حق المشاهد. الأقسام اللي
  // مربوطة بمساحة بتنزل للمالك والمحرّر بس؛ المشاهد بياخد اللي يخصه هو (اسمه وعضوياته).
  const rows = (memberships.data ?? []) as { workspace_id: string; role: string | null }[];
  const editorSpaceIds = rows
    .filter((row) => row.role === "owner" || row.role === "editor")
    .map((row) => row.workspace_id)
    .filter((id) => typeof id === "string" && id.length > 0);
  const spaceIds = editorSpaceIds;

  const sections: Record<string, unknown[]> = {};
  const results: SectionResult[] = [];

  for (const section of EXPORT_SECTIONS) {
    if (section.workspaceColumn && spaceIds.length === 0) {
      sections[section.key] = [];
      results.push(sectionResult(section, 0));
      continue;
    }
    let query = sb.from(section.table).select("*").limit(section.cap);
    // المشاهد مابياخدش فريق المساحة: أسماء وإيميلات ناس تانيين مش بياناته. بياخد صفه هو بس.
    if (section.key === "team" && editorSpaceIds.length === 0) query = query.eq("user_id", me.data.user.id);
    if (section.workspaceColumn) query = query.in(section.workspaceColumn, spaceIds);
    if (section.parentKey) {
      // جدول بلا عمود مساحة (بنود المرتجع): الفلتر على مفتاح الأب من القسم اللي قبله، مش على المساحة.
      const parents = (sections[section.parentKey === "return_id" ? "returns" : section.parentKey] ?? []) as Array<{ id?: string }>;
      const ids = parents.map((row) => row.id).filter((id): id is string => typeof id === "string");
      if (ids.length === 0) {
        sections[section.key] = [];
        results.push(sectionResult(section, 0));
        continue;
      }
      query = query.in(section.parentKey, ids);
    }
    const read = await query;
    if (read.error) {
      results.push(sectionResult(section, 0, read.error.message));
      continue;
    }
    const rows = (read.data ?? []) as unknown[];
    sections[section.key] = rows;
    results.push(sectionResult(section, rows.length));
  }

  const summary = summariseSections(results);
  // قسم فشل = ملف ناقص. مابننزّلش ملف بيقول «كل حاجة» وهو سايب قسم.
  if (summary.failed.length > 0) {
    return NextResponse.json(
      {
        ok: false,
        code: "export_read_failed",
        message: "مقدرناش نقرا كل بياناتك، فالملف مش هينزل ناقص.",
        failed: summary.failed,
      },
      { status: 500 },
    );
  }

  const payload = {
    exported_at: new Date().toISOString(),
    account: { id: me.data.user.id, email: me.data.user.email ?? null },
    counts: { sections: summary.sections, capped: summary.capped },
    // الحصيلة لكل قسم: اللي اتقصّ معروف بالاسم، واللي مقصوص بيتقال — مش بيتخمّن.
    report: results,
    memberships: memberships.data ?? [],
    ...sections,
  };

  // التصدير بيتسجل في سجل التدقيق قبل ما الملف ينزل.
  //
  // «نزّل بياناتي» قراية كاملة لحساب: أوردرات وعملاء وسلال وتقييمات وسجل تدقيق. من غير صف في السجل،
  // السؤال اللي البند بيسأله — مين قرأ أو صدّر بيانات العملاء وامتى — مالوش جواب، والتصدير نفسه بيبقى
  // الحاجة الوحيدة اللي مالهاش أثر. الصف بيتكتب الأول: ملف بينزل بلا سطر في السجل = تصدير مجهول.
  // فشل الكتابة **مابيوقّفش** التصدير (حق الوصول مش رهينة السجل)، بس بيتكتب بصوت عالي — والرد بيقول
  // `audited:false` بدل ما يدّعي إنه مسجّل.
  const auditSpace = (rows.find((row) => typeof row.workspace_id === "string" && row.workspace_id.length > 0) ?? null)?.workspace_id ?? null;
  let audited = false;
  if (auditSpace) {
    const audit = await sb
      .from("audit_log")
      .insert(
        auditRow({
          action: "account.export",
          entity: "account",
          entityId: me.data.user.id,
          after: {
            sections: summary.sections,
            capped: summary.capped,
            rows: results.reduce((total, result) => total + (typeof result.rows === "number" ? result.rows : 0), 0),
          },
          actorId: me.data.user.id,
          workspaceId: auditSpace,
        }),
      )
      .select("id");
    audited = !audit.error && Array.isArray(audit.data) && audit.data.length > 0;
    if (!audited) console.error(`[account/export] audit_not_written: ${audit.error?.message ?? "no row"}`);
  } else {
    console.error("[account/export] audit_not_written: no_workspace");
  }

  // الملف نفسه مايتغيّرش عشان سطر السجل: الملف بيانات المستخدم، وحالة التسجيل بتتقال في هيدر.
  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="my-data-${new Date().toISOString().slice(0, 10)}.json"`,
      "cache-control": "no-store",
      "x-mma-audited": audited ? "true" : "false",
    },
  });
}
