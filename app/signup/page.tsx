"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { PRODUCT_NAME, EMAIL_CONFIRMATION_ENABLED, isConfigured } from "@/lib/config";
import { ThemeToggle } from "@/components/theme-toggle";
import { humanError } from "@/lib/ui/error-text";

export default function SignupPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null); setMsg(null);
    const { data, error } = await supabase().auth.signUp({ email, password });
    setBusy(false);
    if (error) setError(humanError(error, "مقدرناش ننشئ الحساب: "));
    else if (data.session) router.replace("/onboarding/");
    else setMsg("تم إنشاء الحساب. محتاج تأكيد الإيميل قبل الدخول.");
  }

  return (
    <main className="app-frame"><div className="app-workspace"><div className="container-page auth-grid">
      <section className="auth-form order-1 lg:order-2">
        <div className="mb-6 flex items-center justify-between"><p className="wordmark">{PRODUCT_NAME}</p><ThemeToggle variant="inline" /></div>
        <p className="mb-8 text-sm text-muted lg:hidden">برين واحد لكل قرار تسويقي — بحث وتموضع ورسائل ومحتوى من نفس السياق.</p>
        <form onSubmit={submit} className="flex flex-col gap-5">
          <div>
            <label className="field-label" htmlFor="email">الإيميل</label>
            <input id="email" className="field-input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" autoComplete="email" />
          </div>
          <div>
            <label className="field-label" htmlFor="password">كلمة السر (8 حروف على الأقل)</label>
            <input id="password" className="field-input" type="password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} dir="ltr" autoComplete="new-password" />
          </div>
          {!isConfigured && <p className="text-sm" style={{ color: "var(--destructive)" }}>إعدادات الاتصال ناقصة.</p>}
          {error && <p className="text-sm" style={{ color: "var(--destructive)" }}>{error}</p>}
          {msg && <p className="text-sm" style={{ color: "var(--success)" }}>{msg}</p>}
          <button disabled={busy || !isConfigured} className="btn btn-primary w-full !py-2.5">
            {busy ? "بينشئ…" : "إنشاء الحساب"}
          </button>
        </form>
        <p className="mt-6 text-sm text-muted">
          عندك حساب؟ <Link className="font-medium underline underline-offset-4" href="/login/" style={{ color: "var(--primary)" }}>دخول</Link>
        </p>
        {!EMAIL_CONFIRMATION_ENABLED && (
          <p className="mt-8 text-xs leading-relaxed text-muted">
            تأكيد الإيميل مقفول حاليًا، فالحساب الجديد بيدخل على طول من غير رسالة تحقق.
          </p>
        )}
      </section>

      <section className="order-2 hidden lg:order-1 lg:block">
        <h1 className="max-w-lg text-4xl leading-tight">
          ابدأ بمنتج وبلد.
          <span className="mt-3 block text-xl font-normal text-muted">
            الباقي اختياري — والوكلاء بيبنوا البحث والتموضع والرسائل من نفس البراند برين.
          </span>
        </h1>
      </section>
      </div>
      </div>
    </main>
  );
}
