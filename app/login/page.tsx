"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { APP_TAGLINE_AR, EMAIL_CONFIRMATION_ENABLED, PRODUCT_NAME, isConfigured } from "@/lib/config";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const { error } = await supabase().auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) setError("الإيميل أو كلمة السر غير صحيحة.");
    else router.replace("/dashboard/");
  }

  return (
    <main className="app-frame"><div className="app-workspace"><div className="container-page auth-grid">
      <section className="auth-form order-1 lg:order-2">
        <p className="wordmark mb-6">{PRODUCT_NAME}</p>
        <p className="mb-8 text-sm text-muted lg:hidden">برين واحد لكل قرار تسويقي — بحث وتموضع ورسائل ومحتوى من نفس السياق.</p>
        <form onSubmit={submit} className="flex flex-col gap-5">
          <div>
            <label className="field-label" htmlFor="email">الإيميل</label>
            <input id="email" className="field-input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" autoComplete="email" />
          </div>
          <div>
            <label className="field-label" htmlFor="password">كلمة السر</label>
            <input id="password" className="field-input" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} dir="ltr" autoComplete="current-password" />
          </div>
          {!isConfigured && <p className="text-sm" style={{ color: "var(--danger)" }}>إعدادات الاتصال ناقصة.</p>}
          {error && <p className="text-sm" style={{ color: "var(--danger)" }}>{error}</p>}
          <button disabled={busy || !isConfigured} className="btn btn-primary w-full !py-2.5">
            {busy ? "بيدخل…" : "دخول"}
          </button>
        </form>
        <p className="mt-6 text-sm text-muted">
          مفيش حساب؟ <Link className="font-medium underline underline-offset-4" href="/signup/" style={{ color: "var(--primary)" }}>إنشاء حساب</Link>
        </p>
        {!EMAIL_CONFIRMATION_ENABLED && (
          <p className="mt-8 text-xs leading-relaxed text-muted">
            تأكيد الإيميل مقفول حاليًا، فالحساب الجديد بيدخل على طول من غير رسالة تحقق.
          </p>
        )}
      </section>

      <section className="order-2 hidden lg:order-1 lg:block">
        <h1 className="max-w-lg text-4xl leading-tight">
          برين واحد لكل قرار تسويقي.
          <span className="mt-3 block text-xl font-normal text-muted">
            بحث وتموضع ورسائل ووسائط ومحتوى، كلها من نفس السياق — وكل رقم فيها معاه مصدره.
          </span>
        </h1>
        <p className="mt-8 max-w-md text-sm text-muted">{APP_TAGLINE_AR}</p>
      </section>
      </div>
      </div>
    </main>
  );
}
