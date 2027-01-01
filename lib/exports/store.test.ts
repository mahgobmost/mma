import { describe, expect, it } from "vitest";
import { EXPORT_BUCKET, LINK_SECONDS, exportEnabled, exportKey, serviceKey, signExport, storeExport } from "./store";

describe("off until asked for", () => {
  it("needs exactly on", () => {
    expect(exportEnabled({})).toBe(false);
    expect(exportEnabled({ EXPORT_ENABLED: "true" })).toBe(false);
    expect(exportEnabled({ EXPORT_ENABLED: "on" })).toBe(true);
  });
});

describe("the key", () => {
  it("puts the file under workspace then project", () => {
    expect(exportKey("ws-1", "p-1", new Date("2026-12-26T03:04:05Z"))).toBe("ws-1/p-1/export-2026-12-26T03-04-05-000Z.json");
  });
  it("makes a different key for a different minute", () => {
    expect(exportKey("w", "p", new Date("2026-12-26T03:04:05Z"))).not.toBe(exportKey("w", "p", new Date("2026-12-26T03:05:05Z")));
  });
});

describe("the service key", () => {
  it("is read by name and refuses when unset", () => {
    expect(serviceKey({}).ok).toBe(false);
    const found = serviceKey({ SUPABASE_SERVICE_KEY: "k" });
    expect(found.ok).toBe(true);
    if (found.ok) expect(found.key).toBe("k");
  });
  it("treats a blank value as unset", () => {
    expect(serviceKey({ SUPABASE_SERVICE_KEY: "   " }).ok).toBe(false);
  });
});

const fakeStorage = (fail: string | null = null) => ({
  storage: {
    from: (bucket: string) => ({
      async upload(path: string) {
        expect(bucket).toBe(EXPORT_BUCKET);
        expect(path).toContain("export-");
        return { error: fail ? { message: fail } : null };
      },
      async createSignedUrl(_path: string, expiresIn: number) {
        expect(expiresIn).toBe(LINK_SECONDS);
        return fail ? { data: null, error: { message: fail } } : { data: { signedUrl: "https://signed.example/x" }, error: null };
      },
    }),
  },
});

describe("storing and signing", () => {
  it("uploads to the exports bucket", async () => {
    expect(await storeExport(fakeStorage(), "w/p/export-x.json", "{}")).toEqual({ ok: true, error: null });
  });
  it("reports an upload failure instead of throwing", async () => {
    expect(await storeExport(fakeStorage("nope"), "w/p/export-x.json", "{}")).toEqual({ ok: false, error: "nope" });
  });
  it("returns the signed url", async () => {
    expect(await signExport(fakeStorage(), "w/p/export-x.json")).toEqual({ ok: true, url: "https://signed.example/x", error: null });
  });
  it("reports a signing failure", async () => {
    expect(await signExport(fakeStorage("nope"), "k")).toEqual({ ok: false, url: null, error: "nope" });
  });
  it("keeps the link short", () => {
    expect(LINK_SECONDS).toBe(3600);
  });
});

// مفتاح الخدمة بيتخطى RLS الـbucket، فمفتاح مبني من ريكوست كان هيوقّع ملف تصدير مساحة تانية. التحقق من
// إن المفتاح تابع للمساحة قبل التوقيع، مش بعده.
describe("التوقيع لمين", () => {
  it("بيرفض مفتاح مش تابع للمساحة", async () => {
    const out = await signExport(fakeStorage(), "other-ws/p/export-x.json", 3600, "my-ws");
    expect(out.ok).toBe(false);
    expect(out.error).toContain("export_key_foreign");
  });

  it("وبيوافق على مفتاح تابع ليها", async () => {
    const out = await signExport(fakeStorage(), "my-ws/p/export-x.json", 3600, "my-ws");
    expect(out.ok).toBe(true);
  });
});
