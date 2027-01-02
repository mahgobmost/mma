import { describe, expect, it } from "vitest";
import { GRAPHQL_ENDPOINT, parseUsage, readUsage, todayBounds, usageQuery } from "./cf-usage";

const accountId = "0123456789abcdef0123456789abcdef";

describe("استعلام تحليلات Cloudflare", () => {
  it("بيتحقن بالقيم الصح", () => {
    const { query } = usageQuery({
      accountId,
      scriptName: "mma",
      fromIso: "2027-01-02T00:00:00.000Z",
      toIso: "2027-01-02T03:10:00.000Z",
    });
    expect(query).toContain(`accountTag: "${accountId}"`);
    expect(query).toContain('scriptName: "mma"');
    expect(query).toContain('datetime_geq: "2027-01-02T00:00:00.000Z"');
    expect(query).toContain("sum { requests errors subrequests }");
  });

  it("أي قيمة مش على شكلها بترجع خطأ بدل ما تتحقن", () => {
    const base = { accountId, scriptName: "mma", fromIso: "2027-01-02T00:00:00.000Z", toIso: "2027-01-02T01:00:00.000Z" };
    expect(() => usageQuery({ ...base, accountId: 'x" } } evil' })).toThrow();
    expect(() => usageQuery({ ...base, scriptName: 'mma" }' })).toThrow();
    expect(() => usageQuery({ ...base, fromIso: "2027-01-02" })).toThrow();
  });

  it("اليوم بيبدأ من منتصف الليل UTC — توقيت المنصة", () => {
    const bounds = todayBounds(new Date("2027-01-02T23:59:00.000Z"));
    expect(bounds.fromIso).toBe("2027-01-02T00:00:00.000Z");
    expect(bounds.toIso).toBe("2027-01-02T23:59:00.000Z");
  });
});

describe("تجميع الرد", () => {
  const row = (requests: number, errors = 0, p99 = 4) => ({
    sum: { requests, errors, subrequests: 2 },
    quantiles: { cpuTimeP50: 2, cpuTimeP99: p99 },
    dimensions: { datetime: "2027-01-02T00:00:00Z", scriptName: "mma", status: "success" },
  });

  it("بيجمع كل الصفوف مش بياخد أول واحد", () => {
    const usage = parseUsage({
      data: { viewer: { accounts: [{ workersInvocationsAdaptive: [row(1000), row(2500, 3, 9)] }] } },
      errors: null,
    });
    expect(usage?.requests).toBe(3500);
    expect(usage?.errors).toBe(3);
    expect(usage?.subrequests).toBe(4);
    expect(usage?.cpuP99).toBe(9);
    expect(usage?.buckets).toBe(2);
  });

  it("أخطاء GraphQL = مش عارف، مش صفر", () => {
    expect(parseUsage({ errors: [{ message: "auth" }], data: null })).toBeNull();
  });

  it("شكل مش متوقع = مش عارف", () => {
    expect(parseUsage(null)).toBeNull();
    expect(parseUsage({})).toBeNull();
    expect(parseUsage({ data: { viewer: { accounts: [] } } })).toBeNull();
    expect(parseUsage({ data: { viewer: { accounts: [{ workersInvocationsAdaptive: [] }] } } })).toBeNull();
    expect(parseUsage({ data: { viewer: { accounts: [{}] } } })).toBeNull();
  });

  it("النداء الفاشل بيرجع null مش رقم", async () => {
    const cfg = { accountId, token: "t", scriptName: "mma" };
    const now = new Date("2027-01-02T03:00:00.000Z");
    const ok = await readUsage(cfg, now, async () => ({
      data: { viewer: { accounts: [{ workersInvocationsAdaptive: [row(42)] }] } },
    }));
    expect(ok?.requests).toBe(42);

    const thrown = await readUsage(cfg, now, async () => {
      throw new Error("network");
    });
    expect(thrown).toBeNull();

    const unauthorized = await readUsage(cfg, now, async () => ({ errors: [{ message: "not authorized" }] }));
    expect(unauthorized).toBeNull();
  });

  it("النداء بيروح على endpoint التحليلات بالتوكن", async () => {
    let seen: { url: string; init: { method: string; headers: Record<string, string>; body: string } } | null = null;
    await readUsage({ accountId, token: "secret-token", scriptName: "mma" }, new Date("2027-01-02T03:00:00.000Z"), async (url, init) => {
      seen = { url, init };
      return { data: { viewer: { accounts: [{ workersInvocationsAdaptive: [row(1)] }] } } };
    });
    expect(seen!.url).toBe(GRAPHQL_ENDPOINT);
    expect(seen!.init.method).toBe("POST");
    expect(seen!.init.headers.authorization).toBe("Bearer secret-token");
    expect(seen!.init.body).toContain("workersInvocationsAdaptive");
  });
});
