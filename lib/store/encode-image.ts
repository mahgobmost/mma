"use client";
// صورة المنتج بتتحوّل في المتصفح قبل ما تسيب الموبايل.
//
// الصورة اللي بتخرج من كاميرا الموبايل ٣–٨ ميجا؛ اللي المتجر بيعرضه ٦٠٠ كيلو. التحويل هنا مش
// تفضيل: الـWorker مافيهوش مُرمِّز صور، فلو الملف طلع زي ما هو، اللي بيتخزن هو اللي اتشحن — وده
// اللي حصل مع صورة ١٢٥٤px وزنها ١١٫٤ ميجا.
//
// القاعدة: WebP جودة ٨٢، أقصى ضلع ١٦٠٠، ومفيش تكبير لصورة أصغر (تكبير ٧٠٠px لـ١٦٠٠px ملف أكبر
// بنفس التفاصيل). ومتصفح مالوش `canvas` أو مالوش WebP بيرجّع الملف زي ما هو — والسيرفر بعدها
// بيقول لأ بالرسالة اللي تخصه، مش بيفضل ساكت.
import { fitWithin } from "@/lib/landing/optimize";
import { MEDIA_MAX_SIDE, WEBP_QUALITY } from "@/lib/store/media-file";

/** الاسم بيتغيّر مع الصيغة الجديدة، عشان الملف اللي بيتحفظ يبقى اللي بيتقرا. */
function renamed(name: string, ext: string): string {
  const base = (name || "صورة").replace(/\.[^.]+$/, "");
  return `${base}.${ext}`;
}

function drawable(): boolean {
  return typeof document !== "undefined" && typeof document.createElement === "function";
}

/**
 * الصورة كـWebP بحجم العرض. بترجّع الملف الأصلي لو المتصفح مش قادر يحوّل — النداء اللي بعدها
 * (الرفع) هو اللي بيقرر، والرسالة بتوصل للتاجر من هناك.
 */
export async function toWebp(file: File, maxSide: number = MEDIA_MAX_SIDE, quality: number = WEBP_QUALITY): Promise<File> {
  if (!drawable()) return file;
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement | null>((resolve) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => resolve(null);
      element.src = url;
    });
    if (!image || !image.naturalWidth || !image.naturalHeight) return file;
    const size = fitWithin(image.naturalWidth, image.naturalHeight, maxSide);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, size.width, size.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality));
    if (!blob) return file;
    // متصفح قديم بيرجّع PNG وهو مطلوب منه WebP؛ بنقبل اللي رجع ونسمّيه باسمه.
    const type = blob.type || "image/webp";
    const ext = type === "image/webp" ? "webp" : type === "image/png" ? "png" : "jpg";
    // ملف أصغر من اللي دخل مش بيترمي: لو التحويل طلع أكبر (صورة صغيرة أصلاً) الأصل هو الأنسب.
    if (blob.size >= file.size && size.width === image.naturalWidth) return file;
    return new File([blob], renamed(file.name, ext), { type, lastModified: Date.now() });
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(url);
  }
}
