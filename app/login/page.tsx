"use client";
// The first screen anyone sees. It answers in Arabic, under the field, before anything is sent — and a
// wrong password keeps one answer for both halves, because «الإيميل مش موجود» is a gift to whoever is
// guessing addresses.
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { APP_TAGLINE_AR, PRODUCT_NAME, isConfigured } from "@/lib/config";
import { ThemeToggle } from "@/components/theme-toggle";
import { emailProblem, passwordProblem } from "@/lib/auth/validate";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [problems, setProblems] = useState<{ email?: string | null; password?: string | null }>({});
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const next = { email: emailProblem(email), password: passwordProblem(password, "signIn") };
    setProblems(next);
    setError(null);
    if (next.email || next.password) return;

    setBusy(true);
    const { error: failure } = await supabase().auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    // One sentence for a wrong email and a wrong password alike.
    if (failure) setError("الإيميل أو كلمة السر غير صحيحة.");
    else router.replace("/dashboard/");
  }

  return (
    <main className="app-frame"><div className="app-workspace"><div className="container-page auth-grid">
      <section className="auth-form order-1 lg:order-2">
        <div className="mb-6 flex items-center justify-between"><p className="wordmark">{PRODUCT_NAME}</p><ThemeToggle variant="inline" /></div>
        <p className="mb-8 text-sm text-muted lg:hidden">برين واحد لكل قرار تسويقي — بحث وتموضع ورسائل ومحتوى من نفس السياق.</p>
        <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
          <div>
            <label className="field-label" htmlFor="email">الإيميل</label>
            <input
              id="email"
              className="field-input"
              type="email"
              value={email}
              onChange={(e) => { setEmail(e.target.value); if (problems.email) setProblems((p) => ({ ...p, email: null })); }}
              dir="ltr"
              autoComplete="email"
              aria-invalid={Boolean(problems.email)}
              aria-describedby={problems.email ? "email-error" : undefined}
            />
            {problems.email ? <p id="email-error" className="mt-1 text-sm" style={{ color: "var(--danger)" }}>{problems.email}</p> : null}
          </div>
          <div>
            <label className="field-label" htmlFor="password">كلمة السر</label>
            <input
              id="password"
              className="field-input"
              type="password"
              value={password}
              onChange={(e) => { setPassword(e.target.value); if (problems.password) setProblems((p) => ({ ...p, password: null })); }}
              dir="ltr"
              autoComplete="current-password"
              aria-invalid={Boolean(problems.password)}
              aria-describedby={problems.password ? "password-error" : undefined}
            />
            {problems.password ? <p id="password-error" className="mt-1 text-sm" style={{ color: "var(--danger)" }}>{problems.password}</p> : null}
            <p className="mt-2 text-sm">
              <Link className="underline underline-offset-4" href="/forgot/" style={{ color: "var(--primary)" }}>نسيت كلمة السر؟</Link>
            </p>
          </div>
          {!isConfigured && <p className="text-sm" style={{ color: "var(--danger)" }}>إعدادات الاتصال ناقصة.</p>}
          {error && <p className="text-sm" role="alert" style={{ color: "var(--danger)" }}>{error}</p>}
          <button disabled={busy || !isConfigured} className="btn btn-primary w-full !py-2.5">
            {busy ? "بيدخل…" : "دخول"}
          </button>
        </form>
        <p className="mt-6 text-sm text-muted">
          مفيش حساب؟ <Link className="font-medium underline underline-offset-4" href="/signup/" style={{ color: "var(--primary)" }}>إنشاء حساب</Link>
        </p>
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
