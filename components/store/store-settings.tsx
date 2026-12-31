"use client";
// The two ids a shop's ads report to, and the currency it sells in — the fields that were missing.
//
// `StorePixels` has always known how to inject the script and `app/s/pixels.ts` has always read the ids
// from `landing_pages.body.options.pixels`. Nothing ever wrote them: a merchant had no field, so the
// pixel was null forever and no purchase was ever reported. And the Purchase event reported `EGP`
// because that string was typed into the component — a shop selling in riyals taught the platform a
// pound figure nobody spent.
import { forwardRef, useCallback, useEffect, useImperativeHandle, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Card, Input, Select } from "@/components/ui/kit";
import { humanError, humanWriteError } from "@/lib/ui/error-text";
import { isValidMetaPixel, isValidTikTokPixel } from "@/lib/store/pixels";
import { CURRENCIES, DEFAULT_CURRENCY, isValidCurrency, mergeStoreOptions, readStoreOptions } from "@/lib/store/store-options";

/** What the settings screen's own save button calls: null when it saved, a reason when it did not. */
export type StoreSettingsHandle = { save: () => Promise<string | null>; ready: boolean };

export const StoreSettings = forwardRef<StoreSettingsHandle, { workspaceId: string }>(function StoreSettings({ workspaceId }, ref) {
  const [pageId, setPageId] = useState<string | null>(null);
  const [body, setBody] = useState<Record<string, unknown> | null>(null);
  const [meta, setMeta] = useState("");
  const [tiktok, setTiktok] = useState("");
  const [currency, setCurrency] = useState(DEFAULT_CURRENCY);
  const [state, setState] = useState<"loading" | "ready" | "none" | "error">("loading");
  const [note, setNote] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const load = useCallback(async () => {
    if (!workspaceId) return;
    const read = await supabase()
      .from("landing_pages")
      .select("id,body")
      .eq("workspace_id", workspaceId)
      .not("body->>slug", "is", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (read.error) {
      setNote({ tone: "error", text: humanError(read.error) });
      setState("error");
      return;
    }
    const row = read.data as { id: string; body?: Record<string, unknown> } | null;
    if (!row) {
      setState("none");
      return;
    }
    const options = readStoreOptions((row.body as { options?: unknown } | undefined)?.options);
    setPageId(row.id);
    setBody((row.body as Record<string, unknown>) ?? null);
    setMeta(options.pixels.meta ?? "");
    setTiktok(options.pixels.tiktok ?? "");
    setCurrency(options.currency);
    setState("ready");
  }, [workspaceId]);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async (): Promise<string | null> => {
    // No published store is not a failure: there is nothing to hang a pixel on yet, and the rest of the
    // settings screen must still save.
    if (state === "none") return null;
    if (state === "loading") return "إعدادات المتجر لسه بتتحمّل — جرّبي تاني بعد لحظة.";
    if (!pageId) return "مفيش صفحة متجر منشورة أحفظ عليها — اعمل المتجر الأول.";
    // An empty box is «مفيش بيكسل» and is saved as empty. A box with the wrong shape is named, not
    // dropped: a pixel that silently disappears is a merchant who thinks her ads are being measured.
    const metaValue = meta.trim();
    if (metaValue && !isValidMetaPixel(metaValue)) {
      return "بيكسل ميتا 15 أو 16 رقم — الأرقام اللي في إعدادات الإعلانات في ميتا، من غير حروف ولا مسافات.";
    }
    const tiktokValue = tiktok.trim().toUpperCase();
    if (tiktokValue && !isValidTikTokPixel(tiktokValue)) {
      return "بيكسل تيك توك 20 حرف/رقم إنجليزي كبير — زي اللي في إعدادات الإعلانات في تيك توك.";
    }
    if (!isValidCurrency(currency)) return "اختاري عملة المتجر من القايمة.";
    try {
      const next = mergeStoreOptions(body, {
        pixels: { ...(metaValue ? { meta: metaValue } : {}), ...(tiktokValue ? { tiktok: tiktokValue } : {}) },
        currency,
      });
      // `.select("id")` and a row back: a settings write that reports success over a refused write is the
      // same bug as everywhere else on this screen.
      const write = await supabase().from("landing_pages").update({ body: next }).eq("id", pageId).select("id");
      if (write.error) return humanWriteError(write.error);
      if (!((write.data ?? []) as unknown[]).length) {
        return "إعدادات المتجر ماتحفظتش — مفيش صف رجع من القاعدة. إما مفيش صلاحية تعديل، أو الصفحة اتغيرت.";
      }
      setBody(next);
      return null;
    } catch (caught) {
      return humanError(caught, "إعدادات المتجر ماتحفظتش — جرّبي تاني.");
    }
  };

  useImperativeHandle(ref, () => ({ save, ready: state === "ready" }), [save, state]);

  return (
    <Card
      title="بيكسل الإعلانات والعملة"
      description="البيكسل بيربط المتجر بميتا أو تيك توك عشان الأوردرات تتحسب هناك. والعملة هي اللي البيكسل بيبلّغ بيها القيمة — لو المتجر بيدفع بغير الجنيه، غيّريها."
    >
      {state === "loading" ? <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-muted)" }}>بيتحمّل…</p> : null}
      {state === "none" ? (
        <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-muted)" }}>
          مفيش متجر منشور على المساحة دي لسه — أول ما تنشر المتجر، الحقول دي بتتحفظ عليه.
        </p>
      ) : null}
      {state === "ready" || state === "error" ? (
        <div style={{ display: "grid", gap: 12 }}>
          <Input label="بيكسل ميتا" value={meta} onChange={setMeta} placeholder="123456789012345" help="الرقم اللي في إعدادات الإعلانات في ميتا — 15 أو 16 رقم." />
          <Input label="بيكسل تيك توك" value={tiktok} onChange={setTiktok} placeholder="CABCDEFGHIJKLMNOPQRS" help="الـID اللي في إعدادات الإعلانات في تيك توك — 20 حرف." />
          <Select label="عملة المتجر" value={currency} onChange={setCurrency} options={CURRENCIES.map((row) => ({ value: row.code, label: `${row.label} (${row.code})` }))} help="البيكسل بيبعت القيمة بالعملة دي." />
          <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
            الحقول دي بتتحفظ مع زرار «حفظ الإعدادات» اللي فوق — مفيش زرار تاني للسطور دي.
          </p>
          {note ? (
            <span style={{ fontSize: "var(--text-13)", color: note.tone === "error" ? "var(--danger-text, #b42318)" : "var(--text-secondary)" }}>{note.text}</span>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
});
