"use client";
// Creating an account, corrected in the page's own language.
//
// The email box is `type="email"` for the keyboard, but the form does not let the browser speak: its
// bubble is English and sits outside the design. The checks run here, in Arabic, under the field.
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { PRODUCT_NAME, EMAIL_CONFIRMATION_ENABLED, isConfigured } from "@/lib/config";
import { ThemeToggle } from "@/components/theme-toggle";
import { humanError } from "@/lib/ui/error-text";
import { PASSWORD_MIN, emailProblem, passwordProblem } from "@/lib/auth/validate";
import { authGate } from "@/lib/auth/attempt";

export default function SignupPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [problems, setProblems] = useState<{ email?: string | null; password?: string | null }>({});
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const next = { email: emailProblem(email), password: passwordProblem(password, "create") };
    setProblems(next);
    setError(null); setMsg(null);
    if (next.email || next.password) return;

    // نفس بوابة الدخول: محاولات التسجيل بتتعدّ من نفس الجهاز، في العدّاد المشترك (0367).
    const gate = await authGate("signup");
    if (!gate.ok) {
      setError(gate.message ?? "محاولات كتير — استنى دقيقة وجرّب تاني.");
      return;
    }

    setBusy(true);
    // Every path out of here ends in the next screen or a sentence. The call itself can throw — a dropped
    // connection, a blocked request — and an `await` that threw left the busy reset unreached: the button
    // stayed on «بينشئ…» for ever with nothing said. The login screen was fixed the same way.
    try {
      const { data, error: failure } = await supabase().auth.signUp({ email: email.trim(), password });
      // الرسالة بتوصل فاضية لما الشبكة تقطع، والـfallback اللي كان بينتهي بـ«: » كان بيطبع
      // «مقدرناش ننشئ الحساب: » وبس. الجملة كاملة، ومفيش نص معروض بينتهي بنقطتين.
      if (failure) setError(humanError(failure, "مقدرناش ننشئ الحساب — الشبكة قطعت قبل ما السيرفر يرد. جرّب تاني."));
      else if (data.session) router.replace("/onboarding/");
      else setMsg("تم إنشاء الحساب. محتاج تأكيد الإيميل قبل الدخول.");
    } catch (caught) {
      setError(humanError(caught, "مقدرناش نوصّل للسيرفر — اتأكد من النت وجرّب تاني."));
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
            {problems.email ? <p id="email-error" className="mt-1 text-sm" style={{ color: "var(--destructive)" }}>{problems.email}</p> : null}
          </div>
          <div>
            <label className="field-label" htmlFor="password">كلمة السر ({PASSWORD_MIN} حروف على الأقل)</label>
            <input
              id="password"
              className="field-input"
              type="password"
              value={password}
              onChange={(e) => { setPassword(e.target.value); if (problems.password) setProblems((p) => ({ ...p, password: null })); }}
              dir="ltr"
              autoComplete="new-password"
              aria-invalid={Boolean(problems.password)}
              aria-describedby={problems.password ? "password-error" : undefined}
            />
            {problems.password ? <p id="password-error" className="mt-1 text-sm" style={{ color: "var(--destructive)" }}>{problems.password}</p> : null}
          </div>
          {!isConfigured && <p className="text-sm" style={{ color: "var(--destructive)" }}>إعدادات الاتصال ناقصة.</p>}
          {error && <p className="text-sm" role="alert" style={{ color: "var(--destructive)" }}>{error}</p>}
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
