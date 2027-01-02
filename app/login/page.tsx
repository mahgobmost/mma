"use client";
// The first screen anyone sees. It answers in Arabic, under the field, before anything is sent — and a
// wrong password keeps one answer for both halves, because «الإيميل مش موجود» is a gift to whoever is
// guessing addresses.
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/ui/error-text";
import { APP_TAGLINE_AR, PRODUCT_NAME, isConfigured } from "@/lib/config";
import { ThemeToggle } from "@/components/theme-toggle";
import { emailProblem, passwordProblem } from "@/lib/auth/validate";
import { authGate } from "@/lib/auth/attempt";
import { mfaStatus } from "@/lib/mfa/client";
import { forgetWorkspace } from "@/lib/workspaces/active";
import { forgetActiveProject } from "@/lib/projects/active";
import { ErrorLine } from "@/components/ui/kit";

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

    // بوابة المحاولات: عدّاد مشترك في القاعدة قبل أي نداء على Supabase (0367).
    // لو البوابة نفسها وقعت، `authGate` بترجّع «عدّي» — الحماية بتتراجع، والدخول مايقفش.
    const gate = await authGate("login");
    if (!gate.ok) {
      setError(gate.message ?? "محاولات كتير — استنى دقيقة وجرّب تاني.");
      return;
    }

    setBusy(true);
    // Every path out of this function ends in either the dashboard or a sentence. The call itself can throw
    // — a dropped connection, a blocked request — and an `await` that throws left the screen exactly as it
    // was: no message, no movement, a press that looked like it did nothing.
    try {
      const { data, error: failure } = await supabase().auth.signInWithPassword({ email: email.trim(), password });
      // One sentence for a wrong email and a wrong password alike: saying which one it was tells an
      // attacker which addresses exist.
      if (failure) setError("الإيميل أو كلمة السر غير صحيحة.");
      else if (!data?.session) setError("الدخول ماحصلش — جرّب تاني، ولو فضلت المشكلة قوللنا.");
      else {
        // الكوكيز بتعيش أطول من الجلسة: جهاز استخدمه حسابين كان بيدخل بالحساب الجديد ويفتح متجر القديم.
        // الدخول بيبدأ نضيف، والمساحة بتتحل من عضويات الحساب اللي دخل.
        forgetWorkspace();
        forgetActiveProject();
        // المصادقة الثانية: حساب مفعّل مايدخلش على طول — الشاشة اللي بعد كلمة السر بتتقرر من حالة الحساب.
        // القراية لو فشلت بترجع null، والدخول بيكمّل زي الأول: تعطّل شبكة مش سبب نقفل الحساب.
        const state = await mfaStatus(data.session.access_token);
        if (state?.next === "setup") router.replace("/mfa/");
        else if (state?.next === "challenge") router.replace("/login/mfa/");
        else router.replace("/dashboard/");
      }
    } catch (caught) {
      setError(humanError(caught, "مقدرناش نسجّل الدخول — اتأكد من النت وجرّب تاني."));
    } finally {
      setBusy(false);
    }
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
            {problems.email ? <ErrorLine id="email-error">{problems.email}</ErrorLine> : null}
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
            {problems.password ? <ErrorLine id="password-error">{problems.password}</ErrorLine> : null}
            <p className="mt-2 text-sm">
              <Link className="underline underline-offset-4" href="/forgot/" style={{ color: "var(--primary)" }}>نسيت كلمة السر؟</Link>
            </p>
          </div>
          {!isConfigured && <ErrorLine>إعدادات الاتصال ناقصة.</ErrorLine>}
          {error && <ErrorLine>{error}</ErrorLine>}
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
