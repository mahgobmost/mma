"use client";
// The front door: whoever opens the root is sent to the dashboard or the login, and sees a plain
// splash for the moment it takes. Nothing here is a screen — no nav, no auth guard, no data.
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { isConfigured, APP_NAME, APP_TAGLINE_AR } from "@/lib/config";

export default function Home() {
  const router = useRouter();
  useEffect(() => {
    if (!isConfigured) return;
    void supabase().auth.getSession().then(({ data }) => {
      router.replace(data.session ? "/dashboard/" : "/login/");
    });
  }, [router]);

  return (
    <main
      style={{
        margin: "0 auto",
        display: "flex",
        minHeight: "100dvh",
        maxWidth: 620,
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "var(--space-3)",
        padding: "var(--space-6)",
        textAlign: "center",
      }}
    >
      <h1 style={{ margin: 0, fontSize: "var(--text-2xl)", fontWeight: "var(--weight-title)" as unknown as number, color: "var(--text-primary)" }}>{APP_NAME}</h1>
      <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--text-muted)", lineHeight: 1.8 }}>{APP_TAGLINE_AR}</p>
      {isConfigured ? (
        <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-muted)" }}>بنجهّز الشاشة…</p>
      ) : (
        <p
          style={{
            margin: 0,
            padding: "10px 14px",
            borderRadius: "var(--radius-field)",
            border: "1px solid var(--border-hair)",
            background: "var(--surface-sunken)",
            fontSize: "var(--text-13)",
            color: "var(--error)",
          }}
        >
          إعدادات الاتصال ناقصة — مفيش حاجة تفتح قبل ما تتظبط.
        </p>
      )}
    </main>
  );
}
