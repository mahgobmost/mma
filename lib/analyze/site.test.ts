// The audit reads the page and quotes it. These fixtures are the two shapes that matter: a page
// that says the things a buyer needs, and one that says none of them.
import { describe, expect, it } from "vitest";
import { auditSite, parseHtml } from "./site";

const good = `<!doctype html><html lang="ar"><head>
<title>ساعة T Ultra — بطارية ٣ أيام</title>
<meta name="description" content="ساعة ببطارية تعيش ٣ أيام، دفع عند الاستلام، ضمان سنة.">
<script>fbq('init','1');</script><script src="https://www.googletagmanager.com/gtag/js"></script>
</head><body>
<h1>ساعة T Ultra</h1>
<p>السعر 699 جنيه فقط والتوصيل مجاني.</p>
<p>ضمان سنة كاملة ضد عيوب الصناعة واسترجاع خلال 14 يوم.</p>
<p>الشحن بيوصل في 2–5 أيام عمل لكل المحافظات.</p>
<p>الدفع عند الاستلام متاح في كل المحافظات.</p>
<p>تقييم العملاء 4.8 من 5 من 312 عميل.</p>
<p>هل الساعة مقاومة للماء؟ نعم، مقاومة للرشاش.</p>
<a href="#order">اطلب دلوقتي</a>
<footer>حقوق محفوظة 2026 — سياسة الاستبدال متاحة.</footer>
</body></html>`;

const bare = `<!doctype html><html><head><title>منتج</title></head><body><h1>منتج</h1><p>كلمنا على واتساب.</p></body></html>`;

describe("reading the page", () => {
  it("pulls the price, the currency and the quote it came from", () => {
    const facts = parseHtml(good, "https://example.test/");
    expect(facts.prices[0]?.amount).toBe(699);
    expect(facts.prices[0]?.quote).toContain("699");
  });

  it("finds the guarantee, the shipping and the cash-on-delivery sentences", () => {
    const facts = parseHtml(good, "https://example.test/");
    expect(facts.guarantee.length).toBeGreaterThan(0);
    expect(facts.shipping.length).toBeGreaterThan(0);
    expect(facts.cashOnDelivery.length).toBeGreaterThan(0);
  });

  it("reads the tracking that is actually in the markup", () => {
    const facts = parseHtml(good, "https://example.test/");
    expect(facts.tech.pixel).toBe(true);
    expect(facts.tech.ga).toBe(true);
  });
});

describe("the findings", () => {
  it("praises what the page does and proves it with its own sentence", () => {
    const audit = auditSite(parseHtml(good, "https://example.test/"));
    const guarantee = audit.findings.find((f) => f.id === "guarantee");
    expect(guarantee?.kind).toBe("pro");
    expect(guarantee?.evidence[0]?.quote).toContain("ضمان");
  });

  it("turns a missing thing into a finding with a fix, and says where it looked", () => {
    const audit = auditSite(parseHtml(bare, "https://bare.test/"));
    const ids = audit.findings.map((f) => f.id);
    expect(ids).toContain("no_guarantee");
    expect(ids).toContain("no_price");
    expect(ids).toContain("no_pixel");
    const finding = audit.findings.find((f) => f.id === "no_cod");
    expect(finding?.fix).toBeTruthy();
    expect(finding?.evidence[0]?.where).toContain("الصفحة");
  });

  it("never prints a finding without evidence", () => {
    for (const audit of [auditSite(parseHtml(good, "https://a.test/")), auditSite(parseHtml(bare, "https://b.test/"))]) {
      for (const finding of audit.findings) expect(finding.evidence.length, finding.id).toBeGreaterThan(0);
    }
  });

  it("names what no public page can answer instead of estimating it", () => {
    const audit = auditSite(parseHtml(good, "https://example.test/"));
    expect(audit.unavailable.join(" ")).toContain("الزيارات");
    expect(audit.unavailable.join(" ")).toContain("الإنفاق الإعلاني");
    expect(audit.needsModel.join(" ")).toContain("نبرة الصوت");
  });
});
