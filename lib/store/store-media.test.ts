// صورة المنتج: النوع من البايتات، الأبعاد من الهيدر، والسقف من رقم واحد.
//
// الاختبارات دي بتحرس الحاجة اللي الراوت بيعتمد عليها فعلاً: إن ملف نصي متسمّى `.png` مابيعدّيش،
// إن الأبعاد بتتقرا من الصورة نفسها، وإن الشاشة بتحوّل قبل ما ترفع — لأن التحويل في المتصفح هو
// المكان الوحيد اللي فيه مُرمِّز صور.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { progressLabel } from "./upload-photo";
import {
  MEDIA_CEILING_BYTES,
  MEDIA_MAX_SIDE,
  WEBP_QUALITY,
  imageSize,
  refusalFor,
  sniffImage,
} from "./media-file";

const root = process.cwd();

const png = (width: number, height: number): Uint8Array => {
  const bytes = new Uint8Array(40);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  bytes.set([0x00, 0x00, 0x00, 0x0d], 8);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
};

const jpeg = (width: number, height: number): Uint8Array => {
  const bytes = new Uint8Array(40);
  bytes.set([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10], 0);
  bytes.set([0x4a, 0x46, 0x49, 0x46, 0x00, 0x01], 6);
  bytes.set([0xff, 0xc0, 0x00, 0x11, 0x08], 20);
  bytes[25] = (height >> 8) & 0xff;
  bytes[26] = height & 0xff;
  bytes[27] = (width >> 8) & 0xff;
  bytes[28] = width & 0xff;
  return bytes;
};

const webp = (width: number, height: number): Uint8Array => {
  const bytes = new Uint8Array(40);
  bytes.set([0x52, 0x49, 0x46, 0x46], 0);
  bytes.set([0x57, 0x45, 0x42, 0x50], 8);
  bytes.set([0x56, 0x50, 0x38, 0x58], 12);
  const w = width - 1;
  const h = height - 1;
  bytes[24] = w & 0xff;
  bytes[25] = (w >> 8) & 0xff;
  bytes[26] = (w >> 16) & 0xff;
  bytes[27] = h & 0xff;
  bytes[28] = (h >> 8) & 0xff;
  bytes[29] = (h >> 16) & 0xff;
  return bytes;
};

const avif = (width: number, height: number): Uint8Array => {
  const bytes = new Uint8Array(64);
  bytes.set([0x66, 0x74, 0x79, 0x70], 4);
  bytes.set([0x61, 0x76, 0x69, 0x66], 8);
  bytes.set([0x69, 0x73, 0x70, 0x65], 24);
  const view = new DataView(bytes.buffer);
  view.setUint32(32, width);
  view.setUint32(36, height);
  return bytes;
};

const text = (size: number): Uint8Array => {
  const bytes = new Uint8Array(size);
  bytes.set([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37], 0); // «%PDF-1.7»
  return bytes;
};

describe("نوع الصورة من بايتاتها، مش من الهيدر", () => {
  it("JPG وPNG وWebP وAVIF معروفين", () => {
    expect(sniffImage(jpeg(640, 480))?.mime).toBe("image/jpeg");
    expect(sniffImage(png(640, 480))?.mime).toBe("image/png");
    expect(sniffImage(webp(640, 480))?.mime).toBe("image/webp");
    expect(sniffImage(avif(640, 480))?.mime).toBe("image/avif");
  });

  it("ملف مش صورة مابيعدّيش حتى لو اسمه .png", () => {
    expect(sniffImage(text(64))).toBeNull();
    expect(refusalFor(text(64))?.code).toBe("not_an_image");
  });
});

describe("الأبعاد من الهيدر نفسه", () => {
  it("PNG: العرض والطول من IHDR", () => {
    expect(imageSize(png(800, 600))).toEqual({ width: 800, height: 600 });
  });

  it("JPEG: العرض والطول من أول SOF", () => {
    expect(imageSize(jpeg(640, 500))).toEqual({ width: 640, height: 500 });
  });

  it("WebP: العرض والطول من VP8X", () => {
    expect(imageSize(webp(1200, 900))).toEqual({ width: 1200, height: 900 });
  });

  it("AVIF: العرض والطول من ispe", () => {
    expect(imageSize(avif(1080, 1350))).toEqual({ width: 1080, height: 1350 });
  });
});

describe("السقف والرفض", () => {
  it("السقف ١٠ ميجا، والضلع الأكبر ١٦٠٠، والجودة ٠٫٨٢", () => {
    expect(MEDIA_CEILING_BYTES).toBe(10 * 1024 * 1024);
    expect(MEDIA_MAX_SIDE).toBe(1600);
    expect(WEBP_QUALITY).toBe(0.82);
  });

  it("ملف فوق ١٠ ميجا بيترجع 413 برسالة، مش 500", () => {
    const heavy = new Uint8Array(MEDIA_CEILING_BYTES + 1);
    heavy.set([0xff, 0xd8, 0xff], 0);
    const refusal = refusalFor(heavy);
    expect(refusal?.code).toBe("too_large");
    expect(refusal?.status).toBe(413);
    expect(refusal?.message).toContain("ميجا");
  });

  it("صورة ضلعها أكبر من ٦٠٠٠px بتترفض بأبعادها", () => {
    const refusal = refusalFor(png(8000, 600));
    expect(refusal?.code).toBe("too_big_side");
    expect(refusal?.message).toContain("8000");
  });

  it("صورة عادية بتعدّي", () => {
    expect(refusalFor(png(1600, 1200))).toBeNull();
  });
});

describe("الراوت: الحارس والتخزين", () => {
  const route = readFileSync(join(root, "app/api/store/media/route.ts"), "utf8");

  it("بيتحقق من المتصل ومن صلاحية التعديل قبل أي رفع", () => {
    expect(route).toContain("callerOf(request)");
    expect(route).toContain("canEditWorkspace(guard.caller, workspaceId)");
    expect(route).toContain("forbiddenEdit()");
    expect(route).toContain("forbiddenWorkspace()");
    expect(route.indexOf("canEditWorkspace")).toBeLessThan(route.indexOf(".upload("));
  });

  it("بيرفع في فولدر المساحة بس، وبكاش سنة", () => {
    expect(route).toContain('const BUCKET = "landing-media"');
    expect(route).toContain("`${workspaceId}/${Date.now().toString(36)}");
    expect(route).toContain('const CACHE_SECONDS = "31536000"');
    expect(route).toContain("cacheControl: CACHE_SECONDS");
  });

  it("بمفتاح الجلسة مش بمفتاح الخدمة — السياسة هي اللي بتحرس الفولدر", () => {
    expect(route).not.toContain("SERVICE_ROLE");
    expect(route).toContain("Authorization: request.headers.get(\"authorization\")");
  });

  it("بيرجّع رابط جاهز مع الوزن والأبعاد", () => {
    expect(route).toContain("getPublicUrl(name)");
    expect(route).toContain("url: pub.data.publicUrl");
    expect(route).toContain("width: size?.width ?? null");
  });
});

describe("الشاشة بتحوّل قبل ما ترفع", () => {
  const form = readFileSync(join(root, "app/products/product-form.tsx"), "utf8");
  const editor = readFileSync(join(root, "app/pages/edit/page.tsx"), "utf8");
  const uploader = readFileSync(join(root, "lib/store/upload-photo.ts"), "utf8");

  it("فورم المنتج بيرفع بالـuploader المشترك، مش بـfetch مباشر", () => {
    expect(form).toContain("uploadPhoto({");
    expect(form).not.toContain('fetch("/api/store/media"');
    expect(form).not.toContain('fetch("/api/landing/media"');
    // الصورة الأساسية وصور الإضافية الاتنين بيمروا على نفس الطريق.
    expect(form.match(/await uploadPhoto\(/g)?.length).toBe(2);
  });

  it("محرر اللاندنج بيمر على نفس الطريق", () => {
    expect(editor).toContain("uploadPhoto({");
    expect(editor).not.toContain('fetch("/api/landing/media"');
  });

  it("التحويل بيحصل جوه الـuploader قبل الرفع، مش بعده", () => {
    expect(uploader.indexOf("await toWebp(file)")).toBeLessThan(uploader.indexOf('request.open("POST", "/api/store/media")'));
  });

  it("الرفع بيبعت الجلسة والمتجر، والنسبة بتتقري من الـXHR", () => {
    expect(uploader).toContain("new XMLHttpRequest()");
    expect(uploader).toContain('request.setRequestHeader("authorization"');
    expect(uploader).toContain('request.setRequestHeader("x-workspace-id"');
    expect(uploader).toContain("request.upload.onprogress");
  });

  it("رسالة الرفض بتيجي من السيرفر زي ما هي، ومابتدورش سبب من عندها", () => {
    expect(uploader).toContain("new UploadRefused(");
    expect(uploader).toContain("body.message ||");
    expect(form).toContain("failure instanceof UploadRefused ? failure.message");
    expect(editor).toContain("failure instanceof UploadRefused ? failure.message");
  });
});

describe("السطر اللي تحت الحقل", () => {
  it("بيقول بتحوّل، ثم النسبة، وبعد كده بيسكت", () => {
    expect(progressLabel(null)).toBe("");
    expect(progressLabel({ stage: "converting", percent: 0 })).toBe("بتحوّل الصورة…");
    expect(progressLabel({ stage: "uploading", percent: 0 })).toBe("بترفع…");
    expect(progressLabel({ stage: "uploading", percent: 40.4 })).toBe("بترفع… 40%");
    expect(progressLabel({ stage: "uploading", percent: 100 })).toBe("بترفع…");
    // رقم بره المدى مابيكسرش السطر
    expect(progressLabel({ stage: "uploading", percent: 250 })).toBe("بترفع…");
  });
});
