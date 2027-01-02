// صورة المنتج: من موبايل التاجر لمتجرها، بالحد اللي المتجر بيعرضه.
//
// كان الفورم بيرفع الملف زي ما هو على `/api/landing/media`: صورة 1254px طلعت 11٫4 ميجا، والمساحة
// بتدفع تمنها في كل عرض على الموبايل. الراوت ده هو باب المتجر: بيستقبل الملف **بعد التحويل**،
// وبيتحقق بنفسه من اللي وصله بدل ما يثق في هيدر العميل.
//
// تقسيم الشغل مقصود: التحويل (WebP جودة 82، أقصى ضلع 1600) بيحصل في المتصفح — الـWorker مافيهوش
// مُرمِّز صور — والسيرفر هنا بوابة: مين بيسأل، بيتكتب في أنهي متجر، النوع من البايتات، السقف،
// والأبعاد من الهيدر. ملف مش صورة أو فوق السقف بيترفض برسالة عربية بتقول السبب، مش بـ500.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "@/lib/config";
import { callerOf, canEditWorkspace, forbiddenEdit, forbiddenWorkspace } from "@/lib/api/workspace-guard";
import { MEDIA_CEILING_BYTES, imageSize, refusalFor, sniffImage } from "@/lib/store/media-file";

export const dynamic = "force-dynamic";

/** نفس الباكِت اللي الصفحات بتقرا منه، والفولدر الأول هو المساحة — ودي اللي سياسة التخزين بتحرسها. */
const BUCKET = "landing-media";

/** سنة كاملة: الصورة اسمها فريد، فتغييرها بيغيّر الرابط — مفيش سبب نسأل السيرفر تاني كل مرة. */
const CACHE_SECONDS = "31536000";

/** هامش فوق سقف الملف للفورم نفسه؛ الجسم الأكبر من كده بيترفض قبل ما يتقرا. */
const BODY_SLACK_BYTES = 256 * 1024;

function refuse(code: string, message: string, status: number) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

export async function POST(request: Request) {
  if (!isConfigured) return refuse("not_configured", "التخزين مش متظبط في البيئة.", 500);

  const guard = await callerOf(request);
  if (!guard.ok) return guard.response;

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(declared) && declared > MEDIA_CEILING_BYTES + BODY_SLACK_BYTES) {
    return refuse("too_large", "الصورة أكبر من 10 ميجا — صغّرها وارفعها تاني.", 413);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return refuse("bad_body", "الطلب مش فورم — ارفعي الصورة من الخانة.", 400);
  }

  // المتجر: اللي الشاشة بتقول عليه، وإلا اللي في الكوكي، وإلا الوحيد اللي بيتصلح فيه. واحد بس مش
  // تخمين — متجرين من غير تحديد معناها كتابة في المكان الغلط.
  const asked = String(form.get("workspace") ?? request.headers.get("x-workspace-id") ?? "").trim();
  const editable = guard.caller.editorWorkspaceIds ?? [];
  const workspaceId = asked || (editable.length === 1 ? editable[0] : "");
  if (!workspaceId) return refuse("workspace_required", "اختاري المتجر اللي الصورة هتتحفظ فيه الأول.", 400);
  if (!(guard.caller.workspaceIds ?? []).includes(workspaceId)) return forbiddenWorkspace();
  if (!canEditWorkspace(guard.caller, workspaceId)) return forbiddenEdit();

  const file = form.get("file");
  if (!(file instanceof File)) return refuse("no_file", "مفيش صورة في الطلب — اختاري صورة الأول.", 400);

  const bytes = new Uint8Array(await file.arrayBuffer());
  const bad = refusalFor(bytes);
  if (bad) return refuse(bad.code, bad.message, bad.status);
  const kind = sniffImage(bytes);
  if (!kind) return refuse("not_an_image", "الملف ده مش صورة — المسموح JPG أو PNG أو WebP أو AVIF.", 415);
  const size = imageSize(bytes);

  // اسم فريد تحت فولدر المساحة: نفس الاسم على صورة تانية معناه صورة تاجر بتشيل صورة تاجر.
  const name = `${workspaceId}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${kind.ext}`;
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: request.headers.get("authorization") ?? "" } },
  });
  const put = await sb.storage.from(BUCKET).upload(name, file, {
    contentType: kind.mime,
    cacheControl: CACHE_SECONDS,
    upsert: false,
  });
  if (put.error) {
    const refused = /row-level security|permission denied|not authorized|42501/i.test(put.error.message);
    const overBucket = /size|too large|exceeded|maximum/i.test(put.error.message);
    return refuse(
      refused ? "upload_forbidden" : overBucket ? "too_large" : "upload_failed",
      refused
        ? "مالكش صلاحية الرفع — المحرر أو المالك بس. اطلب من صاحب المساحة صلاحية تعديل."
        : overBucket
          ? "الملف أكبر من سقف التخزين — صغّره وارفع تاني."
          : "الصورة ماترفعتش — جرّبي تاني.",
      refused ? 403 : overBucket ? 413 : 400,
    );
  }

  const pub = sb.storage.from(BUCKET).getPublicUrl(name);

  // نسخة 800px اختيارية (`file800`): الاستوديو بيبعت مع الصورة الأصلية نسخة مصغّرة جاهزة،
  // والهيرو بيقراها في `srcset` فالشاشة الصغيرة ماتنزّلش 1600px. نفس الفحص ونفس القيود — ملف
  // تاني، مش استثناء. لو النسخة فشلت، الأصل بيرجع عادي والرد بيقول إن مفيش نسخة.
  const thumb = form.get("file800");
  let url800: string | null = null;
  let thumbNote: string | null = null;
  if (thumb instanceof File) {
    const thumbBytes = new Uint8Array(await thumb.arrayBuffer());
    const badThumb = refusalFor(thumbBytes);
    const thumbKind = badThumb ? null : sniffImage(thumbBytes);
    if (badThumb || !thumbKind) {
      thumbNote = "نسخة 800px مرفوضة — الأصل اتحفظ، والنسخة المصغّرة لأ.";
    } else {
      const thumbName = name.replace(/(\.[a-z0-9]+)$/i, "-800$1");
      const putThumb = await sb.storage.from(BUCKET).upload(thumbName, thumb, {
        contentType: thumbKind.mime,
        cacheControl: CACHE_SECONDS,
        upsert: false,
      });
      if (putThumb.error) {
        thumbNote = "نسخة 800px ماترفعتش — الأصل اتحفظ، والنسخة المصغّرة لأ.";
      } else {
        url800 = sb.storage.from(BUCKET).getPublicUrl(thumbName).data.publicUrl;
      }
    }
  }

  // نسخة ٣٩٠px (`file390`): سلوت الكارت الصغير. نفس الفحص ونفس القيود — ملف تالت، مش استثناء.
  const tiny = form.get("file390");
  let url390: string | null = null;
  if (tiny instanceof File) {
    const tinyBytes = new Uint8Array(await tiny.arrayBuffer());
    const badTiny = refusalFor(tinyBytes);
    const tinyKind = badTiny ? null : sniffImage(tinyBytes);
    if (!badTiny && tinyKind) {
      const tinyName = name.replace(/(\.[a-z0-9]+)$/i, "-390$1");
      const putTiny = await sb.storage.from(BUCKET).upload(tinyName, tiny, {
        contentType: tinyKind.mime,
        cacheControl: CACHE_SECONDS,
        upsert: false,
      });
      if (!putTiny.error) url390 = sb.storage.from(BUCKET).getPublicUrl(tinyName).data.publicUrl;
    }
  }

  return NextResponse.json({
    ok: true,
    url: pub.data.publicUrl,
    url800,
    url390,
    path: name,
    bytes: bytes.length,
    width: size?.width ?? null,
    height: size?.height ?? null,
    type: kind.mime,
    ...(thumbNote ? { note: thumbNote } : {}),
  });
}
