"use client";
// Shipping: the rates the published page actually carries, governorate by governorate.
//
// The rate a customer is charged comes from the page's own options, so this screen reads that same
// place, with the signed-in session. A governorate with no rate is listed as missing rather than shown
// at zero — an order to it is refused, and the merchant should see why before a customer does.
import { useEffect, useState } from "react";
import { Shell } from "../../components/shell";
import { supabase } from "@/lib/supabase";

const GOVERNORATES = [
  "القاهرة", "الجيزة", "الإسكندرية", "القليوبية", "الدقهلية", "الشرقية", "الغربية", "المنوفية",
  "البحيرة", "كفر الشيخ", "دمياط", "بورسعيد", "الإسماعيلية", "السويس", "شمال سيناء", "جنوب سيناء",
  "الفيوم", "بني سويف", "المنيا", "أسيوط", "سوهاج", "قنا", "الأقصر", "أسوان", "البحر الأحمر",
  "الوادي الجديد", "مطروح",
];

export default function ShippingPage() {
  const [rates, setRates] = useState<Record<string, number>>({});
  const [pageName, setPageName] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      // The newest page is not always the one carrying rates: a page published without shipping
      // options would make the screen say «صفر محافظة بسعر» while an older page has them all. Read a
      // few and show the one that actually carries rates, naming it.
      const read = await supabase()
        .from("landing_pages")
        .select("headline,body")
        .order("created_at", { ascending: false })
        .limit(5);
      if (read.error) {
        setError(read.error.message);
        setState("error");
        return;
      }
      const pages = (read.data ?? []) as Array<{ headline: string | null; body?: { options?: { shipping?: Record<string, number> } } }>;
      const withRates = pages.find((page) => {
        const shipping = page.body?.options?.shipping ?? {};
        return Object.values(shipping).some((value) => Number.isFinite(value));
      });
      setRates(withRates?.body?.options?.shipping ?? {});
      setPageName(withRates?.headline ?? pages[0]?.headline ?? null);
      setState("ready");
    })();
  }, []);

  const priced = Object.entries(rates).filter(([, value]) => Number.isFinite(value));
  return (
    <Shell title="الشحن والمحافظات">
      <div style={{ display: "grid", gap: 14 }}>
        <section style={{ display: "flex", gap: 10, flexWrap: "wrap", fontSize: 13, color: "#4b5563" }}>
          <strong style={{ color: "#111827" }}>{state === "loading" ? "بنقرا…" : `${priced.length} محافظة بسعر`}</strong>
          {state === "ready" ? <span>· {GOVERNORATES.length - priced.length} محافظة بلا سعر</span> : null}
          {pageName ? <span>· الأسعار من صفحة «{pageName}»</span> : null}
        </section>
        {state === "error" ? <p style={{ color: "#a11", fontWeight: 700 }}>قراية الأسعار فشلت: {error}</p> : null}
        {state === "ready" && !priced.length ? <p style={{ fontSize: 14, color: "#4b5563" }}>مفيش أسعار شحن مسجّلة على الصفحة المنشورة.</p> : null}
        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 8 }}>
          {GOVERNORATES.map((gov) => {
            const rate = rates[gov];
            const has = rate !== undefined && Number.isFinite(rate);
            return (
              <li key={gov} style={{ display: "flex", justifyContent: "space-between", gap: 8, background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: "10px 12px", fontSize: 13 }}>
                <span style={{ fontWeight: 700 }}>{gov}</span>
                <span style={{ color: has ? "#111827" : "#a11", fontWeight: 700 }}>{has ? `${Math.round(rate)} ج` : "بلا سعر"}</span>
              </li>
            );
          })}
        </ul>
        <p style={{ fontSize: 12, color: "#6b7280" }}>السعر بيتغيّر من إعدادات الشحن في المحرر، والأوردر لمحافظة بلا سعر بيترفض برسالة اسمها المحافظة.</p>
      </div>
    </Shell>
  );
}
