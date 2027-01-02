"use client";
// رفع صورة من الشاشة: تحويل، رفع، ورسالة واحدة تقول اللي حصل.
//
// الـ`fetch` مابيعرفش يقول نسبة من الرفع، فالصورة اللي وزنها ٥ ميجا كانت بتقعد على «بيرفع…» بلا
// رقم، والتاجر مايعرفش بقى ناقص كتير ولا واقف. الـXHR بيعرف، والنسبة بتتقال.
//
// والقرارات كلها من السيرفر: ٤١٣ و٤١٥ و٤٠٣ بترجع برسالة عربية جاهزة، والشاشة بتنقلها زي ما هي
// بدل ما تخترع سبب من عندها.
import { toWebp, toWebp390, toWebpSmall } from "./encode-image";

export type UploadStage = "converting" | "uploading";
export type UploadProgress = { stage: UploadStage; percent: number };
export type UploadedPhoto = { url: string; /** نسخة ٨٠٠px لو اترفعت — `null` يعني الأصل هو اللي بيتعرض. */ url800: string | null; /** نسخة ٣٩٠px لسلوت الكارت الصغير — `null` يعني مفيش نسخة، والـsrcset بيسقط على ٨٠٠ أو الأصل. */ url390: string | null; bytes: number; width: number | null; height: number | null; type: string };

/** اللي بيتقال تحت الحقل في كل خطوة. النسبة لاتينية زي باقي أرقام الشاشة. */
export function progressLabel(progress: UploadProgress | null): string {
  if (!progress) return "";
  if (progress.stage === "converting") return "بتحوّل الصورة…";
  const percent = Math.max(0, Math.min(100, Math.round(progress.percent)));
  if (percent <= 0 || percent >= 100) return "بترفع…";
  return `بترفع… ${percent}%`;
}

/** رفض من السيرفر: الكود والحالة والرسالة العربية اللي بتتعرض زي ما هي. */
export class UploadRefused extends Error {
  code: string;
  status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = "UploadRefused";
    this.code = code;
    this.status = status;
  }
}

type Reply = {
  ok?: boolean;
  url?: string;
  url800?: string | null;
  url390?: string | null;
  bytes?: number;
  width?: number | null;
  height?: number | null;
  type?: string;
  code?: string;
  message?: string;
};

/**
 * الصورة كـURL جاهز. أي رفض بيطلع كـ`UploadRefused` برسالة السيرفر، وأي انقطاع شبكة برسالة
 * واحدة تقول «جرّب تاني» — والشاشة مابتسيبهاش على «بيرفع» للأبد.
 */
export async function uploadPhoto(input: {
  file: File;
  token: string;
  workspaceId?: string | null;
  onProgress?: (progress: UploadProgress) => void;
}): Promise<UploadedPhoto> {
  const { file, token, workspaceId, onProgress } = input;
  onProgress?.({ stage: "converting", percent: 0 });
  const photo = await toWebp(file);
  onProgress?.({ stage: "uploading", percent: 0 });

  // نسخة ٨٠٠px مع الأصل في نفس الرفع: الهيرو بيقراها في `srcset`، فشاشة الموبايل ماتنزّلش ١٦٠٠px.
  // الصورة اللي أصلها أضيق من ٨٠٠ مالهاش نسخة — الأصل هو الأنسب.
  const small = await toWebpSmall(file);
  // النسخة الصغيرة (٣٩٠): الكارت في الشبكة بيتعرض في ٥٦–١٩٠px، ونزول ١٢٥٤px لكل كارت هو اللي بيخلي
  // الصفحة تتقل. نفس فكرة ٨٠٠ بس لمقاس أصغر.
  const tiny = await toWebp390(file);

  const form = new FormData();
  form.append("file", photo);
  form.append("kind", "image");
  if (small) form.append("file800", small);
  if (tiny) form.append("file390", tiny);
  if (workspaceId) form.append("workspace", workspaceId);

  return await new Promise<UploadedPhoto>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", "/api/store/media");
    request.setRequestHeader("authorization", `Bearer ${token}`);
    if (workspaceId) request.setRequestHeader("x-workspace-id", workspaceId);
    request.timeout = 60_000;
    request.upload.onprogress = (event) => {
      if (!event.lengthComputable || event.total <= 0) return;
      onProgress?.({ stage: "uploading", percent: (event.loaded / event.total) * 100 });
    };
    request.onload = () => {
      let body: Reply = {};
      try {
        body = JSON.parse(request.responseText) as Reply;
      } catch {
        // رد مش JSON: الحالة هي اللي بتحكم، والرسالة الافتراضية هي اللي بتتقال.
      }
      if (request.status >= 200 && request.status < 300 && body.ok && body.url) {
        resolve({
          url: body.url,
          url800: typeof body.url800 === "string" && body.url800 ? body.url800 : null,
          url390: typeof body.url390 === "string" && body.url390 ? body.url390 : null,
          bytes: Number(body.bytes ?? 0),
          width: body.width ?? null,
          height: body.height ?? null,
          type: String(body.type ?? ""),
        });
        return;
      }
      reject(
        new UploadRefused(
          String(body.code ?? "upload_failed"),
          body.message || "الصورة ماترفعتش — جرّب ترفعها تاني.",
          request.status,
        ),
      );
    };
    request.onerror = () => reject(new UploadRefused("network", "مقدرناش نرفع الصورة — اتأكد من النت وجرّب تاني.", 0));
    request.ontimeout = () => reject(new UploadRefused("network", "الرفع واخد وقت — جرّب تاني.", 0));
    request.send(form);
  });
}
