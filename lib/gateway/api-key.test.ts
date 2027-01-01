// المفتاح اللي بيتعمل ومش بيتحقق منه = واجهة بتوهم إن فيه ميزة. الاختبار ده بيثبت إن الأربع حاجات
// اللي البند بيطلبها بتحصل: التحقق، الرفض برسالة مفهومة، آخر استخدام، ونطاق المساحة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { KEY_HEADER, checkApiKey, looksLikeKey, rejectionResponse, type KeyRow } from "./api-key";
import { hashKey, keyPrefix } from "@/lib/org/settings";

const root = process.cwd();
const request = (headers: Record<string, string>) => new Request("https://mma.test/api/orders", { headers });

/** A verify that answers whatever the test wants, and records what it was asked. */
function verifier(answer: KeyRow | null) {
  const asked: Array<{ hash: string; workspace: string | null }> = [];
  const verify = async (hash: string, workspace: string | null) => {
    asked.push({ hash, workspace });
    return answer;
  };
  return { verify, asked };
}

const KEY = "bm_abcdefgh12345678";

describe("قراية الهيدر", () => {
  it("مفيش هيدر → مفيش مفتاح، والطلب بيكمّل زي ما هو", async () => {
    const { verify, asked } = verifier(null);
    const verdict = await checkApiKey(request({}), verify);
    expect(verdict).toEqual({ kind: "none" });
    expect(asked).toHaveLength(0);
  });

  it("شكل المفتاح معروف، وأي حاجة تانية مش مفتاح", () => {
    expect(looksLikeKey(KEY)).toBe(true);
    expect(looksLikeKey("sk_live_12345678")).toBe(false);
    expect(looksLikeKey("bm_short")).toBe(false);
    expect(looksLikeKey("")).toBe(false);
  });

  it("مفتاح مش على الشكل → 401 من غير ما يسأل القاعدة", async () => {
    const { verify, asked } = verifier(null);
    const verdict = await checkApiKey(request({ [KEY_HEADER]: "wrong-key" }), verify);
    expect(verdict.kind).toBe("rejected");
    if (verdict.kind === "rejected") expect(verdict.status).toBe(401);
    expect(asked).toHaveLength(0);
  });
});

describe("التحقق", () => {
  it("بيدوّر بالهاش مش بالمفتاح، وبيرجّع المنظمة", async () => {
    const { verify, asked } = verifier({ key_id: "k1", organization_id: "org-a" });
    const verdict = await checkApiKey(request({ [KEY_HEADER]: KEY }), verify);
    expect(asked[0]?.hash).toBe(await hashKey(KEY));
    expect(asked[0]?.hash).not.toContain(KEY);
    expect(verdict).toMatchObject({ kind: "ok", keyId: "k1", organizationId: "org-a", prefix: keyPrefix(KEY) });
  });

  it("مفتاح ملغي أو من مساحة تانية → القاعدة مابترجّعش صف → 401 برسالة عربية", async () => {
    const { verify } = verifier(null);
    const verdict = await checkApiKey(request({ [KEY_HEADER]: KEY }), verify);
    expect(verdict.kind).toBe("rejected");
    if (verdict.kind !== "rejected") return;
    expect(verdict.status).toBe(401);
    expect(verdict.message).toContain("مش صالح");
    // The body never repeats the key it refused.
    expect(verdict.message).not.toContain(KEY);
  });

  it("المساحة اللي الطلب بيطلبها بتوصل للقاعدة، عشان ترفض لو مش من نفس المنظمة", async () => {
    const { verify, asked } = verifier({ key_id: "k1", organization_id: "org-a" });
    await checkApiKey(request({ [KEY_HEADER]: KEY, "x-workspace-id": "ws-b" }), verify);
    expect(asked[0]?.workspace).toBe("ws-b");
  });
});

describe("الرد", () => {
  it("كل رفض بيطلع بنفس الشكل وبحالة 401", async () => {
    const { verify } = verifier(null);
    const verdict = await checkApiKey(request({ [KEY_HEADER]: KEY }), verify);
    if (verdict.kind !== "rejected") throw new Error("expected a rejection");
    const response = rejectionResponse(verdict);
    expect(response.status).toBe(401);
    const body = (await response.json()) as { ok: boolean; code: string; message: string };
    expect(body.ok).toBe(false);
    expect(body.code).toBe("api_key_rejected");
    expect(body.message.length).toBeGreaterThan(10);
  });
});

describe("المفتاح مابيوصلش للوج", () => {
  it("الموديول مابيطبعش المفتاح ولا الهاش", () => {
    const source = readFileSync(join(root, "lib/gateway/api-key.ts"), "utf8");
    expect(source).not.toContain("console.log");
    expect(source).not.toContain("console.error");
    // The only thing the module exposes about a key is the prefix, which the screen already shows.
    expect(source).toContain("keyPrefix");
  });
});

describe("القاعدة: دالة واحدة بتجاوب السؤال كله", () => {
  const sql = readFileSync(join(root, "supabase/migrations/0333_verify_api_key.sql"), "utf8");

  it("بترفض الملغي وبتحصر المساحة في منظمتها", () => {
    expect(sql).toContain("k.revoked_at is null");
    expect(sql).toMatch(/w.organization_id = matched.organization_id/);
  });

  it("بتكتب آخر استخدام مرة واحدة، وبصلاحية مقفولة", () => {
    expect(sql).toContain("last_used_at = now()");
    expect(sql).toContain("and last_used_at is null");
    expect(sql).toContain("security definer");
    expect(sql).toContain("set search_path = public");
    expect(sql).toContain("grant execute on function public.verify_api_key(text, uuid) to anon, authenticated");
  });
});
