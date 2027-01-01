// ما ينفع يكون صورة منتج، وما لا ينفع — في مكان واحد يقراه الراوت والتست والشاشة.
//
// التحويل نفسه (WebP جودة ٨٢، أقصى ضلع ١٦٠٠) بيحصل **في المتصفح** قبل الرفع: الـWorker مافيهوش
// مُرمِّز صور — لا `sharp` ولا `canvas` على الحافة — فأي كلام عن تحويل على السيرفر هنا كلام مش
// حقيقي. اللي بيفضل للسيرفر هو البوابة: النوع من **بايتات الملف** مش من هيدر العميل، سقف ١٠ ميجا،
// وأبعاد مقروءة من الهيدر نفسه عشان الرقم اللي بيتقال للتاجر يبقى من الصورة مش من وصفها.
import { humanBytes } from "../landing/media";

/** أقصى ملف يدخل. فوق كده مفيش صورة منتج، فيه ملف غلط. */
export const MEDIA_CEILING_BYTES = 10 * 1024 * 1024;

/** الضلع الأكبر بعد التحويل — الرقم اللي الصفحة بتعرضه، واللي المتصفح بيصغّر عليه. */
export const MEDIA_MAX_SIDE = 1600;

/** جودة الـWebP. ٠٫٨٢ هي اللي الماركت بيسيبها للصورة الأساسية. */
export const WEBP_QUALITY = 0.82;

/**
 * صورة ضلعها أكبر من ده مش صورة منتج: إما مرفوعة من غير تحويل (متصفح قديم) أو مش صورة أصلاً.
 * بتترفض برسالة تقول الأبعاد بدل ما تتخزن ١١ ميجا في مساحة التاجر.
 */
export const MEDIA_SANE_SIDE = 6000;

export type Sniffed = { mime: string; ext: string };
export type Size = { width: number; height: number };
export type Refusal = { code: string; message: string; status: number };

const ascii = (bytes: Uint8Array, at: number, length: number): string => {
  let out = "";
  for (let i = 0; i < length; i += 1) out += String.fromCharCode(bytes[at + i] ?? 0);
  return out;
};

// `>>> 0` مقصود: `0x89504e47` (توقيع PNG) أكبر من `2^31-1`، وبدون التحويل ده بيطلع رقم سالب —
// والتوقيع اللي بيتقارن بالسالب مابيطابقش أبداً، فكل صورة PNG كانت هتترفض كإنها مش صورة.
const be32 = (bytes: Uint8Array, at: number): number =>
  (((bytes[at] ?? 0) << 24) | ((bytes[at + 1] ?? 0) << 16) | ((bytes[at + 2] ?? 0) << 8) | (bytes[at + 3] ?? 0)) >>> 0;

const le16 = (bytes: Uint8Array, at: number): number => (bytes[at] ?? 0) | ((bytes[at + 1] ?? 0) << 8);

const le24 = (bytes: Uint8Array, at: number): number =>
  (bytes[at] ?? 0) | ((bytes[at + 1] ?? 0) << 8) | ((bytes[at + 2] ?? 0) << 16);

/** النوع الحقيقي من أول بايتات الملف. العميل بيكتب أي حاجة في `file.type`؛ البايتات مابتكذبش. */
export function sniffImage(bytes: Uint8Array): Sniffed | null {
  if (bytes.length < 12) return null;
  if ((bytes[0] ?? 0) === 0xff && (bytes[1] ?? 0) === 0xd8 && (bytes[2] ?? 0) === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (be32(bytes, 0) === 0x89504e47) return { mime: "image/png", ext: "png" };
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") return { mime: "image/webp", ext: "webp" };
  if (ascii(bytes, 4, 4) === "ftyp") {
    const brand = ascii(bytes, 8, 4);
    if (brand === "avif" || brand === "avis") return { mime: "image/avif", ext: "avif" };
  }
  return null;
}

/** الأبعاد من هيدر الملف. `null` لما الصيغة مش مفهومة — والراوت بيتعامل مع ده كـ«مش عارف»، مش كخطأ. */
export function imageSize(bytes: Uint8Array): Size | null {
  const kind = sniffImage(bytes);
  if (!kind) return null;
  if (kind.mime === "image/png") {
    if (bytes.length < 24) return null;
    const width = be32(bytes, 16);
    const height = be32(bytes, 20);
    return width > 0 && height > 0 ? { width, height } : null;
  }
  if (kind.mime === "image/jpeg") {
    // مشي على الماركرات لحد أول SOF: فيه الطول والعرض.
    let at = 2;
    while (at + 9 < bytes.length) {
      if ((bytes[at] ?? 0) !== 0xff) {
        at += 1;
        continue;
      }
      const marker = bytes[at + 1] ?? 0;
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        at += 2;
        continue;
      }
      const length = ((bytes[at + 2] ?? 0) << 8) | (bytes[at + 3] ?? 0);
      const isSof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
      if (isSof) {
        const height = ((bytes[at + 5] ?? 0) << 8) | (bytes[at + 6] ?? 0);
        const width = ((bytes[at + 7] ?? 0) << 8) | (bytes[at + 8] ?? 0);
        return width > 0 && height > 0 ? { width, height } : null;
      }
      if (length < 2) return null;
      at += 2 + length;
    }
    return null;
  }
  if (kind.mime === "image/webp") {
    const chunk = ascii(bytes, 12, 4);
    if (chunk === "VP8X" && bytes.length >= 30) {
      return { width: le24(bytes, 24) + 1, height: le24(bytes, 27) + 1 };
    }
    if (chunk === "VP8L" && bytes.length >= 25) {
      const bits = ((bytes[21] ?? 0) | ((bytes[22] ?? 0) << 8) | ((bytes[23] ?? 0) << 16) | ((bytes[24] ?? 0) << 24)) >>> 0;
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
    if (chunk === "VP8 " && bytes.length >= 30) {
      const width = le16(bytes, 26) & 0x3fff;
      const height = le16(bytes, 28) & 0x3fff;
      return width > 0 && height > 0 ? { width, height } : null;
    }
    return null;
  }
  if (kind.mime === "image/avif") {
    // صندوق `ispe`: العرض والطول بعد ٤ بايت نسخة/أعلام.
    const limit = Math.min(bytes.length, 4096);
    for (let at = 4; at + 16 < limit; at += 1) {
      if (ascii(bytes, at, 4) !== "ispe") continue;
      const width = be32(bytes, at + 8);
      const height = be32(bytes, at + 12);
      return width > 0 && height > 0 ? { width, height } : null;
    }
    return null;
  }
  return null;
}

/** الرفض برسالة واحدة، أو `null` لما الملف يعدّي. */
export function refusalFor(bytes: Uint8Array): Refusal | null {
  if (!bytes.length) return { code: "empty_file", message: "الملف فاضي — اختاري صورة تانية.", status: 400 };
  if (bytes.length > MEDIA_CEILING_BYTES) {
    return {
      code: "too_large",
      message: `الصورة ${humanBytes(bytes.length)} — الحد ${humanBytes(MEDIA_CEILING_BYTES)}. صغّرها من الموبايل أو ارفع صورة تانية.`,
      status: 413,
    };
  }
  const kind = sniffImage(bytes);
  if (!kind) {
    return { code: "not_an_image", message: "الملف ده مش صورة — المسموح JPG أو PNG أو WebP أو AVIF.", status: 415 };
  }
  const size = imageSize(bytes);
  if (size && Math.max(size.width, size.height) > MEDIA_SANE_SIDE) {
    return {
      code: "too_big_side",
      message: `الصورة ${size.width}×${size.height} — كبيرة قوي للمتجر. صغّرها لأقصى ضلع ${MEDIA_MAX_SIDE} وارفعها تاني.`,
      status: 413,
    };
  }
  return null;
}
