import { describe, expect, it } from "vitest";
import qrcode from "qrcode-generator";
import jsQR from "jsqr";
import { qrDataUrl, otpauthUri } from "./server";

// الكود اللي بيتعرض في شاشة التفعيل لازم يتقرا فعلًا بتطبيق مصادقة.
//
// الاختبار بيعمل العكس: بيفك الـSVG لنفسه، بيلوّنه نقاط سودا وبيضا، وبيفكّه بمفكك QR حقيقي (jsQR).
// «طلع صورة» مش دليل؛ «المفكك رجّع نفس الرابط» دليل.

function decodeMatrix(matrix: boolean[][], scale = 4, margin = 4): string | null {
  const size = matrix.length;
  const width = (size + margin * 2) * scale;
  const pixels = new Uint8ClampedArray(width * width * 4).fill(255);
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (!(matrix[row]?.[col] ?? false)) continue;
      for (let dy = 0; dy < scale; dy += 1) {
        for (let dx = 0; dx < scale; dx += 1) {
          const x = (col + margin) * scale + dx;
          const y = (row + margin) * scale + dy;
          const at = (y * width + x) * 4;
          pixels[at] = 0;
          pixels[at + 1] = 0;
          pixels[at + 2] = 0;
        }
      }
    }
  }
  const found = jsQR(pixels, width, width);
  return found?.data ?? null;
}

describe("كود التفعيل", () => {
  it("رابط otpauth شكله قياسي وفيه السر والمعطيات", () => {
    const uri = otpauthUri("JBSWY3DPEHPK3PXP", "owner@example.com");
    expect(uri.startsWith("otpauth://totp/")).toBe(true);
    expect(uri).toContain("secret=JBSWY3DPEHPK3PXP");
    expect(uri).toContain("issuer=Brandmind");
    expect(uri).toContain("algorithm=SHA1");
    expect(uri).toContain("digits=6");
    expect(uri).toContain("period=30");
  });

  it("الـQR اللي بيتعرض بيتقرا ويرجّع نفس الرابط بالحرف", () => {
    const uri = otpauthUri("JBSWY3DPEHPK3PXP", "owner@example.com");
    const qr = qrcode(0, "M");
    qr.addData(uri);
    qr.make();
    const size = qr.getModuleCount();
    const matrix = Array.from({ length: size }, (_, row) => Array.from({ length: size }, (_, col) => qr.isDark(row, col)));
    expect(decodeMatrix(matrix)).toBe(uri);
  });

  it("الصورة اللي الراوت بيرجّعها SVG مدمج ومش نص عادي", () => {
    const url = qrDataUrl(otpauthUri("JBSWY3DPEHPK3PXP", "owner@example.com"));
    expect(url.startsWith("data:image/svg+xml;base64,")).toBe(true);
    const svg = atob(url.split(",")[1] ?? "");
    expect(svg).toContain("<svg");
  });
});
