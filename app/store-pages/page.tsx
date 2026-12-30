"use client";
// صفحات المتجر: «من نحن» و«تواصل»، بالكلمات اللي الميرشنت يكتبها أو بالنص الافتراضي المبني على
// بيانات المتجر نفسها (اسم البراند، عدد المنتجات، جدول الشحن). الشاشة بتقول أي نص هو الافتراضي
// وأي نص مكتوب بيد الميرشنت، لأن الفرق بين الاتنين هو الفرق بين صفحة صادقة وصفحة عامة.
import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { Shell } from "../../components/shell";
import { supabase } from "@/lib/supabase";
import { POLICY_KEYS, policyText, policyTitle, type PolicyKey } from "@/lib/store/policies";

type Body = {
  slug?: string;
  options?: { contact?: { phone?: string; whatsapp?: string }; pixels?: { meta?: string; tiktok?: string } };
  pages?: { about?: string; contact?: string };
  policies?: Record<string, string>;
};
type Page = { id: string; headline: string | null; body?: Body };

const AREA: CSSProperties = { width: "100%", boxSizing: "border-box", border: "1px solid var(--hairline, #e8e7e4)", borderRadius: 10, padding: "10px 12px", fontSize: 13.5, lineHeight: 1.9, minHeight: 120, fontFamily: "inherit" };
const FIELD: CSSProperties = { width: "100%", boxSizing: "border-box", border: "1px solid var(--hairline, #e8e7e4)", borderRadius: 10, padding: "9px 12px", fontSize: 13.5 };

export default function StorePagesScreen() {
  const [page, setPage] = useState<Page | null>(null);
  const [about, setAbout] = useState("");
  const [contact, setContact] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  // One box per policy the storefront links. Empty means «use the standing text», and the standing
  // text is shown underneath so the merchant knows what the customer reads right now.
  const [policies, setPolicies] = useState<Record<string, string>>({});
  const [brand, setBrand] = useState("");
  const [metaPixel, setMetaPixel] = useState("");
  const [tiktokPixel, setTiktokPixel] = useState("");
  const [name, setName] = useState("");
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      // The live page is the one with a slug: editing a draft would write words nobody sees.
      const read = await supabase()
        .from("landing_pages")
        .select("id,headline,body")
        .order("created_at", { ascending: false })
        .limit(60);
      if (read.error) {
        setError(read.error.message);
        setState("error");
        return;
      }
      const pages = (read.data ?? []) as Page[];
      const chosen = pages.find((row) => Boolean(row.body?.slug)) ?? null;
      setPage(chosen);
      setAbout(chosen?.body?.pages?.about ?? "");
      setContact(chosen?.body?.pages?.contact ?? "");
      setPhone(chosen?.body?.options?.contact?.phone ?? "");
      setWhatsapp(chosen?.body?.options?.contact?.whatsapp ?? "");
      setPolicies((chosen?.body?.policies ?? {}) as Record<string, string>);
      setMetaPixel(chosen?.body?.options?.pixels?.meta ?? "");
      setTiktokPixel(chosen?.body?.options?.pixels?.tiktok ?? "");
      const facts = (chosen?.body as { facts?: { brandName?: string } } | undefined)?.facts;
      setBrand(facts?.brandName?.trim() || "");
      setName(facts?.brandName?.trim() || "");
      setState("ready");
    })();
  }, []);

  const save = async () => {
    if (!page) return;
    setBusy(true);
    setNote(null);
    const session = await supabase().auth.getSession();
    const token = session.data.session?.access_token ?? "";
    if (!token) {
      setNote("الجلسة انتهت — سجّلي دخول تاني.");
      setBusy(false);
      return;
    }
    const response = await fetch("/api/store/page-content", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ pageId: page.id, pages: { about, contact }, contact: { phone, whatsapp }, policies, brandName: name, pixels: { meta: metaPixel, tiktok: tiktokPixel } }),
    });
    const data = (await response.json()) as { ok?: boolean; message?: string; savedPages?: string[]; savedPolicies?: string[] };
    if (!response.ok || data.ok !== true) {
      setNote(`الحفظ فشل: ${data.message ?? "الخادم رفض التعديل."}`);
      setBusy(false);
      return;
    }
    const savedPixels = { ...(metaPixel.trim() ? { meta: metaPixel.trim() } : {}), ...(tiktokPixel.trim() ? { tiktok: tiktokPixel.trim() } : {}) };
    setPage({ ...page, body: { ...(page.body ?? {}), pages: { about, contact }, options: { ...(page.body?.options ?? {}), contact: { phone, whatsapp }, pixels: savedPixels }, policies } });
    setBrand(name.trim());
    const written = (data.savedPolicies ?? []).length;
    setNote(`اتحفظ — الصفحات بتقرا الكلام ده على طول. (${(data.savedPages ?? []).length} صفحة · ${written} سياسة مكتوبة بيدك)`);
    setBusy(false);
  };

  const slug = page?.body?.slug ?? "";

  return (
    <Shell title="صفحات المتجر">
      <div style={{ display: "grid", gap: 16 }}>
        <p style={{ margin: 0, fontSize: 12.5, color: "#6b7280", lineHeight: 1.8, background: "#f9fafb", border: "1px solid var(--hairline, #e8e7e4)", borderRadius: 12, padding: "10px 12px" }}>
          لو سبتي الخانة فاضية، الصفحة بتتكتب من بيانات المتجر نفسها (اسم البراند · عدد المنتجات · جدول الشحن) — مفيش كلام مخترع.
          أي كلمة تكتبيها هنا هي اللي تظهر بدل الافتراضي.
          {slug ? <> · الصفحات على <a href={`/s/${slug}/pages/about`} target="_blank" rel="noreferrer" style={{ color: "#111827", fontWeight: 700 }}>المتجر الحقيقي</a>.</> : null}
        </p>
        {state === "loading" ? <p style={{ color: "#6b7280", fontSize: 13 }}>بنقرا…</p> : null}
        {state === "error" ? <p style={{ color: "#a11", fontWeight: 700 }}>قراية الصفحة فشلت: {error}</p> : null}
        {state === "ready" && !page ? <p style={{ color: "#a11", fontWeight: 700 }}>مفيش صفحة متجر منشورة بعد — انشري المتجر الأول.</p> : null}

        {page ? (
          <>
            <section style={{ display: "grid", gap: 8 }}>
              <strong style={{ fontSize: 14 }}>اسم المتجر</strong>
              <input value={name} onChange={(event) => setName(event.target.value)} style={{ ...FIELD, maxWidth: 420 }} placeholder="اسم متجرك زي ما يتكتب في الهيدر والفواتير" />
              <span style={{ fontSize: 12, color: "#6b7280" }}>
                الاسم ده بيظهر في هيدر المتجر، وفي نص السياسات الافتراضي، وفي عنوان الصفحة. لو الاسم لاتيني، اتجاهه بيتظبط لوحده جوه الجملة العربي.
              </span>
            </section>

            <section style={{ display: "grid", gap: 8 }}>
              <strong style={{ fontSize: 14 }}>من نحن</strong>
              <textarea value={about} onChange={(event) => setAbout(event.target.value)} style={AREA} placeholder="سيبيه فاضي ليكتب نفسه من بيانات المتجر" />
            </section>

            <section style={{ display: "grid", gap: 8 }}>
              <strong style={{ fontSize: 14 }}>تواصل</strong>
              <textarea value={contact} onChange={(event) => setContact(event.target.value)} style={AREA} placeholder="سيبيه فاضي ليكتب نفسه من بيانات المتجر" />
              <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
                <label style={{ display: "grid", gap: 6, fontSize: 12.5, color: "#374151" }}>
                  رقم الموبايل
                  <input value={phone} onChange={(event) => setPhone(event.target.value)} style={FIELD} placeholder="01xxxxxxxxx" inputMode="tel" />
                </label>
                <label style={{ display: "grid", gap: 6, fontSize: 12.5, color: "#374151" }}>
                  واتساب
                  <input value={whatsapp} onChange={(event) => setWhatsapp(event.target.value)} style={FIELD} placeholder="01xxxxxxxxx" inputMode="tel" />
                </label>
              </div>
              <span style={{ fontSize: 12, color: "#6b7280" }}>الرقم بيظهر على صفحة «تواصل» بس — مش في الفوتر ولا في الهيرو.</span>
            </section>

            <section style={{ display: "grid", gap: 10 }}>
              <strong style={{ fontSize: 14 }}>سياسات المتجر</strong>
              <span style={{ fontSize: 13, color: "#4b5563", lineHeight: 1.9 }}>
                أربع صفحات بيوصلها العميل من فوتر المتجر. لو سبتي الخانة فاضية، العميل بيقرا النص اللي جواها. وأي كلمة تكتبيها بتحل مكانه.
              </span>
              {POLICY_KEYS.map((key) => (
                <label key={key} style={{ display: "grid", gap: 6 }}>
                  <span style={{ fontSize: 13, fontWeight: 700 }}>{policyTitle(key as PolicyKey)}</span>
                  <textarea
                    value={policies[key] ?? ""}
                    onChange={(event) => setPolicies({ ...policies, [key]: event.target.value })}
                    style={AREA}
                    placeholder={policyText(key as PolicyKey, null, brand).split(/\n{2,}/)[0]?.slice(0, 160) ?? ""}
                  />
                  <span style={{ fontSize: 11.5, color: policies[key]?.trim() ? "#065f46" : "#9ca3af" }}>
                    {policies[key]?.trim() ? "مكتوبة بيدك — دي اللي بتظهر." : "الافتراضي شغال دلوقتي (زي اللي في الخانة)"}
                  </span>
                </label>
              ))}
            </section>

            <section style={{ display: "grid", gap: 10 }}>
              <strong style={{ fontSize: 14 }}>التتبع والإعلانات</strong>
              <span style={{ fontSize: 13, color: "#4b5563", lineHeight: 1.9 }}>
                بيكسل ميتا وتيك توك بيتحمّلوا على صفحة المتجر وصفحة المنتج وصفحة الشكر. سيبيه فاضي لو مش عايزة بيكسل —
                المعرّف الغلط بيترفض برسالة، مش بيتحفظ بصمت.
              </span>
              <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
                <label style={{ display: "grid", gap: 6, fontSize: 12.5, color: "#374151" }}>
                  معرّف بيكسل ميتا
                  <input value={metaPixel} onChange={(event) => setMetaPixel(event.target.value)} style={FIELD} placeholder="15 أو 16 رقم" inputMode="numeric" />
                </label>
                <label style={{ display: "grid", gap: 6, fontSize: 12.5, color: "#374151" }}>
                  معرّف بيكسل تيك توك
                  <input value={tiktokPixel} onChange={(event) => setTiktokPixel(event.target.value)} style={FIELD} placeholder="20 حرف/رقم لاتيني" />
                </label>
              </div>
              <span style={{ fontSize: 11.5, color: metaPixel.trim() || tiktokPixel.trim() ? "#065f46" : "#9ca3af" }}>
                {metaPixel.trim() || tiktokPixel.trim() ? "مكتوب — بيتحمّل بعد ما تحفظي، وبيظهر في كود الصفحة على طول." : "مفيش بيكسل متسجل — الصفحات بتفتح من غير أي سكربت إعلانات."}
              </span>
            </section>

            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <button type="button" onClick={() => void save()} disabled={busy} style={{ border: "1px solid #111827", background: busy ? "#9ca3af" : "#111827", color: "#fff", borderRadius: 10, padding: "10px 18px", fontSize: 13.5, fontWeight: 700, cursor: busy ? "default" : "pointer" }}>
                {busy ? "بيحفظ…" : "احفظي الصفحات"}
              </button>
              {note ? <span style={{ fontSize: 12.5, color: note.startsWith("الحفظ فشل") ? "#a11" : "#065f46", fontWeight: 700 }}>{note}</span> : null}
            </div>
          </>
        ) : null}
      </div>
    </Shell>
  );
}
