"use client";
// صفحات المتجر: «من نحن» و«تواصل»، بالكلمات اللي الميرشنت يكتبها أو بالنص الافتراضي المبني على
// بيانات المتجر نفسها (اسم البراند، عدد المنتجات، جدول الشحن). الشاشة بتقول أي نص هو الافتراضي
// وأي نص مكتوب بيد الميرشنت، لأن الفرق بين الاتنين هو الفرق بين صفحة صادقة وصفحة عامة.
import { useEffect, useState } from "react";
import { Shell } from "../../components/shell";
import { supabase } from "@/lib/supabase";
import { POLICY_KEYS, policyText, policyTitle, type PolicyKey } from "@/lib/store/policies";
import { Badge, Banner, Button, Card, Field, Input, PageHeader, Textarea } from "@/components/ui/kit";
import { humanError } from "@/lib/ui/error-text";

type Body = {
  slug?: string;
  options?: { contact?: { phone?: string; whatsapp?: string }; pixels?: { meta?: string; tiktok?: string } };
  pages?: { about?: string; contact?: string };
  policies?: Record<string, string>;
};
type Page = { id: string; headline: string | null; body?: Body };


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
        setError(humanError(read.error));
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
      <PageHeader
        eyebrow="المحتوى"
        title="صفحات المتجر"
        description="«من نحن» و«تواصل» والسياسات، بالكلمات اللي تكتبيها أو بالنص الافتراضي المبني على بيانات المتجر نفسها."
        actions={
          <>
            <Button onClick={() => void save()} disabled={busy || !page} loading={busy}>
              {busy ? "بيحفظ…" : "احفظي الصفحات"}
            </Button>
            {note ? <Badge tone={note.startsWith("الحفظ فشل") ? "error" : "success"}>{note}</Badge> : null}
            {slug ? (
              <a href={`/s/${slug}/pages/about`} target="_blank" rel="noreferrer" style={{ display: "inline-flex", alignItems: "center", height: 36, padding: "0 14px", borderRadius: "var(--radius-field)", border: "1px solid var(--border-default)", background: "var(--surface-card)", color: "var(--text-primary)", fontSize: "var(--text-13)", fontWeight: 600, textDecoration: "none" }}>
                شوفيها على المتجر
              </a>
            ) : null}
          </>
        }
      />

      <div style={{ display: "grid", gap: "var(--space-4)", minWidth: 0 }}>
        <Banner tone="info">
          لو سبتي الخانة فاضية، الصفحة بتتكتب من بيانات المتجر نفسها (اسم البراند · عدد المنتجات · جدول الشحن) — مفيش كلام مخترع. أي كلمة تكتبيها هنا هي اللي تظهر بدل الافتراضي.
        </Banner>

        {state === "loading" ? <p style={{ fontSize: "var(--text-13)", color: "var(--text-muted)" }}>بنقرا…</p> : null}
        {state === "error" ? <Banner tone="error" title="قراية الصفحة فشلت">{error}</Banner> : null}
        {state === "ready" && !page ? <Banner tone="error" title="مفيش صفحة متجر منشورة بعد">انشري المتجر الأول.</Banner> : null}

        {page ? (
          <>
            <Card title="اسم المتجر" description="بيظهر في هيدر المتجر، وفي نص السياسات الافتراضي، وفي عنوان الصفحة.">
              <Input
                label="اسم المتجر"
                value={name}
                onChange={setName}
                placeholder="اسم متجرك زي ما يتكتب في الهيدر والفواتير"
                help="لو الاسم لاتيني، اتجاهه بيتظبط لوحده جوه الجملة العربي."
              />
            </Card>

            <Card title="من نحن" description="سيبيه فاضي ليكتب نفسه من بيانات المتجر.">
              <Textarea label="من نحن" value={about} onChange={setAbout} rows={5} />
            </Card>

            <Card title="تواصل" description="الرقم بيظهر على صفحة «تواصل» بس — مش في الفوتر ولا في الهيرو.">
              <div style={{ display: "grid", gap: "var(--space-4)" }}>
                <Textarea label="تواصل" value={contact} onChange={setContact} rows={4} />
                <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
                  <Input label="رقم الموبايل" value={phone} onChange={setPhone} placeholder="01xxxxxxxxx" inputMode="tel" />
                  <Input label="واتساب" value={whatsapp} onChange={setWhatsapp} placeholder="01xxxxxxxxx" inputMode="tel" />
                </div>
              </div>
            </Card>

            <Card title="سياسات المتجر" description="أربع صفحات بيوصلها العميل من فوتر المتجر. لو سبتي الخانة فاضية، العميل بيقرا النص اللي جواها.">
              <div style={{ display: "grid", gap: "var(--space-4)" }}>
                {POLICY_KEYS.map((key) => (
                  <Field
                    key={key}
                    label={policyTitle(key as PolicyKey)}
                    help={
                      policies[key]?.trim()
                        ? "مكتوبة بيدك — دي اللي بتظهر."
                        : "الافتراضي شغال دلوقتي (زي اللي في الخانة)."
                    }
                  >
                    <textarea
                      value={policies[key] ?? ""}
                      onChange={(event) => setPolicies({ ...policies, [key]: event.target.value })}
                      rows={4}
                      placeholder={policyText(key as PolicyKey, null, brand).split(/\n{2,}/)[0]?.slice(0, 160) ?? ""}
                      style={{ width: "100%", boxSizing: "border-box", border: "1px solid var(--border-default)", borderRadius: "var(--radius-field)", padding: "10px 12px", fontSize: "var(--text-13)", lineHeight: 1.9, minHeight: 110, fontFamily: "inherit", background: "var(--surface-card)", color: "var(--text-primary)" }}
                    />
                  </Field>
                ))}
              </div>
            </Card>

            <Card title="التتبع والإعلانات" description="بيكسل ميتا وتيك توك بيتحمّلوا على صفحة المتجر وصفحة المنتج وصفحة الشكر. سيبيه فاضي لو مش عايزة بيكسل.">
              <div style={{ display: "grid", gap: "var(--space-4)" }}>
                <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
                  <Input label="معرّف بيكسل ميتا" value={metaPixel} onChange={setMetaPixel} placeholder="15 أو 16 رقم" inputMode="numeric" />
                  <Input label="معرّف بيكسل تيك توك" value={tiktokPixel} onChange={setTiktokPixel} placeholder="20 حرف/رقم لاتيني" />
                </div>
                <p style={{ margin: 0, fontSize: "var(--text-xs)", lineHeight: 1.7, color: metaPixel.trim() || tiktokPixel.trim() ? "var(--success)" : "var(--text-muted)" }}>
                  {metaPixel.trim() || tiktokPixel.trim() ? "مكتوب — بيتحمّل بعد ما تحفظي." : "مفيش بيكسل متسجل — الصفحات بتفتح من غير أي سكربت إعلانات."}
                </p>
              </div>
            </Card>
          </>
        ) : null}
      </div>
    </Shell>
  );
}

