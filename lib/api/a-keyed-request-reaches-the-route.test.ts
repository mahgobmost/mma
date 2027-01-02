// المفتاح اللي بيثبت إن البوابة شافته وبعدين يموت على باب الراوت = مفتاح مالوش لازمة.
//
// الاختبار ده بيقفل الطريق كله من النص للطرف: الميدل وير بيكتب الهاش والمنظمة على الطلب بعد ما المفتاح
// يعدّي، والهيدرين بيتشالوا من أي طلب جاي من الشبكة (ميدل وير + الحافة)، والراود اللي تحت `/api/v1`
// بيقروا الهيدرين دول بس. من غير التلاتة مع بعض، أي واحد فيهم لوحده بيبقى ثقب: هيدر قابل للطبع = مفتاح
// في الإيد.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("الهيدر اللي الميدل وير بيكتبه", () => {
  it("بيتشال قبل ما يتكتب، فاللي جاي من الشبكة مايعدّيش", () => {
    const source = read("middleware.ts");
    const stripAt = source.indexOf("requestHeaders.delete(KEY_HASH_HEADER)");
    const setAt = source.indexOf("requestHeaders.set(KEY_HASH_HEADER, keyed.hash)");
    expect(stripAt).toBeGreaterThan(-1);
    expect(setAt).toBeGreaterThan(-1);
    // الترتيب هو الحكاية: لو الكتابة قبل الشيل، هيدر المستخدم بيفضل.
    expect(stripAt).toBeLessThan(setAt);
    expect(source).toContain("requestHeaders.delete(KEY_ORG_HEADER)");
  });

  it("بيتكتب بعد ما المفتاح يعدّي، مش قبلها", () => {
    const source = read("middleware.ts");
    const checkAt = source.indexOf("await guardApiKey(request)");
    const setAt = source.indexOf("requestHeaders.set(KEY_HASH_HEADER");
    expect(checkAt).toBeGreaterThan(-1);
    expect(setAt).toBeGreaterThan(checkAt);
    // والرفض بيرجع قبل الكتابة: مفتاح مش صالح ما بيوصّلش هيدر للراوت.
    expect(source).toContain('if (keyed && "response" in keyed) return hardened(keyed.response, mode, nonce);');
  });

  it("الحافة بتشيل الهيدرين من كل طلب جاي من الشبكة", () => {
    const source = read("worker.mjs");
    expect(source).toContain('headers.delete("x-mma-key-hash")');
    expect(source).toContain('headers.delete("x-mma-key-org")');
  });
});

describe("راود الـv1", () => {
  const routes = ["app/api/v1/me/route.ts", "app/api/v1/orders/route.ts", "app/api/v1/products/route.ts"];

  it("الثلاثة موجودين، وكلهم بيمرّوا على نفس القراية", () => {
    for (const route of routes) {
      expect(existsSync(join(root, route))).toBe(true);
      const source = read(route);
      expect(source).toContain("readResource(request");
      // مفيش قراية جدول من الراوت: التحقق والقراية في الدالة، والراوت مابيلمسش القاعدة.
      expect(source).not.toContain(".from(");
      expect(source).not.toContain("service_role");
    }
  });

  it("القراية بتسأل الدالة بالهاش، وبترفض من غير مفتاح", () => {
    const source = read("lib/gateway/key-read.ts");
    expect(source).toContain('rpc("api_v1_read"');
    expect(source).toContain("p_hash: keyed.call.hash");
    // التوكن مش بديل: مفيش قراية لجلسة في المسار ده.
    expect(source).not.toContain("auth.getUser");
    expect(source).not.toContain("Authorization");
  });
});
