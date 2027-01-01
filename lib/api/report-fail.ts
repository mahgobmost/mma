// رفض التقارير: جملة عربية للشاشة، ونص القاعدة الخام للّي بيصلّح.
//
// السبب اللي الملف ده موجود: `variants_read_failed` رجعت لوحدها والشاشة قالت «مقدرناش نقرا
// الخيارات»، والسبب الحقيقي كان «Request headers too large» — URL طويل. الساعة اللي ضاعت في تخمين
// السبب (الصفحات؟ الموجة؟ الفهرس؟) كانت هتبقى دقيقة لو الرد كان فيه النص الخام.
//
// فالقاعدة: **كل رفض بيحمل `detail`** بنص القاعدة زي ما رجع. الشاشة مش بتعرضه (بتعرض الجملة
// العربية)، واللي بيصلّح بيلاقيه في الرد وفي اللوج.
import { NextResponse } from "next/server";

/** نص الخطأ الخام من أي شكل: نص، أو `{ message }`، أو `Error`. */
export function rawDetail(error: unknown): string | null {
  if (!error) return null;
  if (typeof error === "string") return error.trim() || null;
  const message = (error as { message?: unknown }).message;
  if (typeof message === "string" && message.trim()) return message;
  return null;
}

export function fail(status: number, code: string, message: string, error?: unknown) {
  const detail = rawDetail(error);
  if (typeof console !== "undefined" && detail) console.error(`[report] ${code}`, detail);
  return NextResponse.json({ ok: false, code, message, ...(detail ? { detail } : {}) }, { status });
}
