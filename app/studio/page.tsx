"use client";
// The theme editor: sections on one side with their settings, a live phone-sized preview on the
// other, and a publish button that only works when every gate passes.
import { useEffect, useMemo, useState } from "react";

type Opt = { key: string; label: string };

const THEMES: Opt[] = [
  { key: "a", label: "A نظيف كحلي" },
  { key: "b", label: "B بلوكات جريئة" },
  { key: "c", label: "C ناعم فخم" },
];
const FONTS: Opt[] = [
  { key: "cairo", label: "Cairo" },
  { key: "tajawal", label: "Tajawal" },
  { key: "almarai", label: "Almarai" },
  { key: "plex", label: "IBM Plex Sans Arabic" },
  { key: "kufi", label: "Noto Kufi Arabic" },
];
const HEROES: Opt[] = [
  { key: "full", label: "صورة كاملة" },
  { key: "split", label: "جنب بعض" },
  { key: "stacked", label: "فوق بعض" },
];
const GALLERIES: Opt[] = [
  { key: "thumbs", label: "مصغّرات" },
  { key: "large", label: "كبيرة" },
  { key: "grid", label: "شبكة" },
];
const CHECKOUTS: Opt[] = [
  { key: "one", label: "خطوة واحدة" },
  { key: "bundleTop", label: "الباقة فوق الفورم" },
  { key: "two", label: "خطوتين" },
  { key: "coupon", label: "مع كود خصم" },
];
const POLICIES: Opt[] = [
  { key: "accordion", label: "أكورديون" },
  { key: "aside", label: "سطور قصيرة" },
  { key: "footer", label: "روابط في الفوتر" },
];
const PALETTES: Opt[] = [
  { key: "navy", label: "كحلي المتجر" },
  { key: "navy-soft", label: "كحلي على كريمي" },
  { key: "navy-grey", label: "كحلي على رمادي" },
  { key: "navy-gold", label: "لمسة دهبي" },
  { key: "navy-rose", label: "لمسة وردي" },
  { key: "navy-teal", label: "لمسة تركواز" },
];
const SECTIONS: Array<{ key: string; label: string }> = [
  { key: "hero", label: "الهيرو" },
  { key: "features", label: "المميزات" },
  { key: "box", label: "إيه في العلبة" },
  { key: "specs", label: "المواصفات" },
  { key: "proof", label: "التقييمات" },
  { key: "trust", label: "الضمان والثقة" },
  { key: "order", label: "الفورم" },
  { key: "faq", label: "الأسئلة" },
  { key: "policy", label: "السياسات" },
];

const DEFAULTS = {
  theme: "b",
  font: "cairo",
  hero: "full",
  gallery: "thumbs",
  features: "cards",
  proof: "rating",
  faq: "accordion",
  cta: "sticky",
  footer: "wide",
  checkout: "one",
  buttonSize: "lg",
  buttonRadius: "soft",
  buttonTone: "solid",
  policy: "accordion",
  palette: "navy",
  headlineIndex: 0,
  subheadIndex: 0,
  ctaIndex: 0,
};

type State = typeof DEFAULTS & { order: string[] };

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label style={{ display: "block", margin: "10px 0", fontSize: 13, fontWeight: 700 }}>
      {label}
      <div style={{ marginTop: 4 }}>{children}</div>
    </label>
  );
}

function Select({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: Opt[] }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} style={{ width: "100%", padding: 8, borderRadius: 8, border: "1px solid #cfd6e4", font: "inherit" }}>
      {options.map((o) => (
        <option key={o.key} value={o.key}>{o.label}</option>
      ))}
    </select>
  );
}

export default function StudioPage() {
  const [sourceId, setSourceId] = useState("d14b6f96-738b-4dbe-969e-9fb017851bad");
  const [state, setState] = useState<State>({ ...DEFAULTS, order: SECTIONS.map((s) => s.key) });
  const [open, setOpen] = useState<string>("hero");
  const [width, setWidth] = useState(390);
  const [publishing, setPublishing] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; url?: string; failed?: string[]; gates?: Array<{ gate: string; ok: boolean; note: string }> } | null>(null);
  const [nonce, setNonce] = useState(0);

  const set = (patch: Partial<State>) => setState((s) => ({ ...s, ...patch }));

  const query = useMemo(() => {
    const params = new URLSearchParams({ id: sourceId, ...state, order: state.order.join(",") } as unknown as Record<string, string>);
    return params.toString();
  }, [sourceId, state]);

  useEffect(() => {
    const timer = setTimeout(() => setNonce((n) => n + 1), 350);
    return () => clearTimeout(timer);
  }, [query]);

  const move = (index: number, delta: number) => {
    const next = [...state.order];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target]!, next[index]!];
    set({ order: next });
  };

  const publish = async () => {
    setPublishing(true);
    setResult(null);
    try {
      const { supabase } = await import("@/lib/supabase");
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token;
      if (!token) {
        setResult({ ok: false, failed: ["محتاج تسجيل دخول"] });
        return;
      }
      const res = await fetch("/api/landing/publish", {
        method: "POST",
        headers: { "content-type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ sourceId, options: state }),
      });
      const json = await res.json();
      setResult(json);
    } catch (error) {
      setResult({ ok: false, failed: [String(error)] });
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div style={{ display: "grid", gridTemplateColumns: "320px 1fr", gap: 16, padding: 16, direction: "rtl", fontFamily: "Cairo, system-ui, sans-serif", minHeight: "100vh", background: "#f4f6fa" }}>
      <aside style={{ background: "#fff", borderRadius: 14, padding: 14, height: "fit-content", maxHeight: "92vh", overflow: "auto" }}>
        <h1 style={{ fontSize: 18, margin: "0 0 6px" }}>محرر اللاندنج</h1>
        <p style={{ fontSize: 12, color: "#5a6472", margin: "0 0 12px" }}>كل تغيير بيظهر في المعاينة على طول. النشر بيقف لو أي بوابة فشلت.</p>

        <Row label="الصفحة المصدر (منها الكوبي والحقائق)">
          <input value={sourceId} onChange={(e) => setSourceId(e.target.value)} style={{ width: "100%", padding: 8, borderRadius: 8, border: "1px solid #cfd6e4", direction: "ltr", fontSize: 11 }} />
        </Row>

        <Row label="ستايل الثيم"><Select value={state.theme} onChange={(v) => set({ theme: v })} options={THEMES} /></Row>
        <Row label="الخط"><Select value={state.font} onChange={(v) => set({ font: v })} options={FONTS} /></Row>
        <Row label="الألوان"><Select value={state.palette} onChange={(v) => set({ palette: v })} options={PALETTES} /></Row>
        <Row label="شكل الهيرو"><Select value={state.hero} onChange={(v) => set({ hero: v })} options={HEROES} /></Row>
        <Row label="شكل الصور"><Select value={state.gallery} onChange={(v) => set({ gallery: v })} options={GALLERIES} /></Row>
        <Row label="التشيك أوت"><Select value={state.checkout} onChange={(v) => set({ checkout: v })} options={CHECKOUTS} /></Row>
        <Row label="السياسات"><Select value={state.policy} onChange={(v) => set({ policy: v })} options={POLICIES} /></Row>

        <Row label={`حجم الزرار: ${state.buttonSize}`}>
          <input type="range" min={0} max={2} value={["md", "lg", "xl"].indexOf(state.buttonSize)} onChange={(e) => set({ buttonSize: ["md", "lg", "xl"][Number(e.target.value)]! })} style={{ width: "100%" }} />
        </Row>
        <Row label={`حواف الزرار: ${state.buttonRadius}`}>
          <input type="range" min={0} max={2} value={["sharp", "soft", "pill"].indexOf(state.buttonRadius)} onChange={(e) => set({ buttonRadius: ["sharp", "soft", "pill"][Number(e.target.value)]! })} style={{ width: "100%" }} />
        </Row>
        <Row label="لون الزرار">
          <Select value={state.buttonTone} onChange={(v) => set({ buttonTone: v })} options={[{ key: "solid", label: "مملي" }, { key: "outline", label: "إطار" }]} />
        </Row>

        <div style={{ margin: "14px 0 6px", fontWeight: 800, fontSize: 13 }}>الكوبي</div>
        {([["headlineIndex", "الهيدلاين"], ["subheadIndex", "السطر الفرعي"], ["ctaIndex", "نص الزرار"]] as const).map(([key, label]) => (
          <Row key={key} label={`${label} (نسخة ${state[key] + 1} من ٦)`}>
            <input type="range" min={0} max={5} value={state[key]} onChange={(e) => set({ [key]: Number(e.target.value) } as Partial<State>)} style={{ width: "100%" }} />
          </Row>
        ))}

        <div style={{ margin: "14px 0 6px", fontWeight: 800, fontSize: 13 }}>الأقسام والترتيب</div>
        {state.order.map((key, i) => {
          const meta = SECTIONS.find((s) => s.key === key);
          return (
            <div key={key} style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 0", borderBottom: "1px solid #eef1f6" }}>
              <button onClick={() => move(i, -1)} style={{ border: "1px solid #cfd6e4", background: "#fff", borderRadius: 6, width: 26, cursor: "pointer" }}>↑</button>
              <button onClick={() => move(i, 1)} style={{ border: "1px solid #cfd6e4", background: "#fff", borderRadius: 6, width: 26, cursor: "pointer" }}>↓</button>
              <button onClick={() => setOpen(open === key ? "" : key)} style={{ flex: 1, textAlign: "right", background: "none", border: "none", font: "inherit", cursor: "pointer" }}>{meta?.label ?? key}</button>
            </div>
          );
        })}

        <button onClick={publish} disabled={publishing} style={{ width: "100%", marginTop: 16, padding: "12px 16px", borderRadius: 12, border: "none", background: "#00163A", color: "#fff", font: "inherit", fontWeight: 800, cursor: "pointer" }}>
          {publishing ? "بنشر…" : "انشر وطلّع لينك"}
        </button>
        {result && (
          <div style={{ marginTop: 10, fontSize: 12, color: result.ok ? "#0b7a3b" : "#a11" }}>
            {result.ok ? (
              <a href={result.url} target="_blank" rel="noopener" style={{ color: "#0b7a3b", fontWeight: 800 }}>الصفحة اتنشرت: {result.url}</a>
            ) : (
              <>متنشرتش — البوابات اللي فشلت: {(result.failed ?? []).join(" · ")}</>
            )}
          </div>
        )}
        {result?.gates && (
          <ul style={{ fontSize: 11, color: "#5a6472", paddingInlineStart: 16, marginTop: 8 }}>
            {result.gates.map((g) => (
              <li key={g.gate} style={{ color: g.ok ? "#0b7a3b" : "#a11" }}>{g.gate}: {g.note}</li>
            ))}
          </ul>
        )}
      </aside>

      <main>
        <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
          <button onClick={() => setWidth(390)} style={{ padding: "6px 14px", borderRadius: 8, border: "1px solid #cfd6e4", background: width === 390 ? "#00163A" : "#fff", color: width === 390 ? "#fff" : "#00163A", cursor: "pointer" }}>موبايل</button>
          <button onClick={() => setWidth(1280)} style={{ padding: "6px 14px", borderRadius: 8, border: "1px solid #cfd6e4", background: width === 1280 ? "#00163A" : "#fff", color: width === 1280 ? "#fff" : "#00163A", cursor: "pointer" }}>ديسكتوب</button>
          <a href={`/api/landing/preview?${query}`} target="_blank" rel="noopener" style={{ marginInlineStart: "auto", fontSize: 13, alignSelf: "center", color: "#00163A" }}>افتح المعاينة في تاب</a>
        </div>
        <div style={{ background: "#fff", borderRadius: 14, padding: 10, overflow: "auto" }}>
          <iframe
            key={nonce}
            src={`/api/landing/preview?${query}`}
            title="معاينة"
            style={{ width, height: "82vh", border: "1px solid #e5e8ee", borderRadius: 10, background: "#fff", display: "block", margin: "0 auto" }}
          />
        </div>
      </main>
    </div>
  );
}
