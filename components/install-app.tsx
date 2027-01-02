"use client";
// «ثبّت التطبيق» — الضغطة اللي بتحط النظام على الشاشة الرئيسية.
//
// مكانها جنب مفتاح الإشعارات، لأن الاتنين بيجاوبوا على نفس السؤال: الجهاز ده بيعمل إيه ليّا.
// ومابتقولش إن تثبيت حصل وهو ماحصلش: لو المتصفح ماعرضش تثبيت، الزرار مش موجود.
import { useEffect, useState } from "react";
import { askInstall, canInstall, isStandalone, needsShareSheet, onInstallChange } from "./pwa-boot";

export function InstallApp() {
  // مجهول لحد ما نسأل المتصفح: رسم تخمين بيخلّي السطر الغلط يلمع أول ما الصفحة تفتح.
  const [ready, setReady] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [available, setAvailable] = useState(false);
  const [shareSheet, setShareSheet] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const read = () => {
      setInstalled(isStandalone());
      setAvailable(canInstall());
      setShareSheet(needsShareSheet());
      setReady(true);
    };
    read();
    return onInstallChange(read);
  }, []);

  async function install() {
    setBusy(true);
    setNote(null);
    try {
      const outcome = await askInstall();
      if (outcome === "accepted") {
        setInstalled(true);
        setNote("التطبيق اتثبت على الجهاز.");
      } else if (outcome === "dismissed") {
        setNote("التثبيت ماتمش. الزرار هيفضل هنا لو غيرت رأيك.");
      } else {
        setNote("المتصفح ماعرضش التثبيت دلوقتي — افتح القايمة بتاعته واختار «إضافة إلى الشاشة الرئيسية».");
      }
    } catch (thrown) {
      setNote(`التثبيت ماتمش — ${thrown instanceof Error ? thrown.message : "جرّب تاني."}`);
    } finally {
      setBusy(false);
      setAvailable(canInstall());
    }
  }

  if (!ready) return null;

  if (installed) {
    return <span className="text-xs text-muted">التطبيق متثبت على الجهاز ده.</span>;
  }

  // السبب بيتغيّر مع الحالة: قبل التثبيت مفيش قفل أصلًا، وأثناءه الزرار بيقول إنه شغّال.
  const why = busy ? "بيثبّت التطبيق دلوقتي — استنى ثانية." : undefined;

  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      {available ? (
        <button
          type="button"
          onClick={() => void install()}
          disabled={busy}
          data-why={why}
          className="rounded-xl px-3 py-2 text-sm font-bold"
          style={{
            background: "var(--accent-solid)",
            color: "var(--text-on-accent)",
            border: "1px solid var(--accent-solid)",
            opacity: busy ? 0.6 : 1,
            cursor: busy ? "default" : "pointer",
          }}
        >
          {busy ? "بنثبّت…" : "ثبّت التطبيق على الشاشة"}
        </button>
      ) : null}
      {!available && shareSheet ? (
        <span className="text-xs text-muted">على الآيفون: زرار المشاركة فوق ← «إضافة إلى الشاشة الرئيسية».</span>
      ) : null}
      {note ? <span className="text-xs text-muted">{note}</span> : null}
    </div>
  );
}
