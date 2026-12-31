"use client";
// «نسيت كلمة السر» — the way back in.
//
// The answer is the same sentence whether or not the address has an account: a page that says «مفيش حساب
// بالإيميل ده» is a page that tells a stranger which of their guesses was right.
import { useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { PRODUCT_NAME, isConfigured } from "@/lib/config";
import { ThemeToggle } from "@/components/theme-toggle";
import { emailProblem } from "@/lib/auth/validate";
import { humanWriteError } from "@/lib/ui/error-text";

export default function ForgotPage() {
  const [email, setEmail] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const found = emailProblem(email);
    setProblem(found);
    if (found) return;
    setBusy(true);
    setProblem(null);
    try {
      // The link lands on our own reset page, in this deployment, whatever the sender's inbox does.
      const redirectTo = `${window.location.origin}/reset-password/`;
      const sentMail = await supabase().auth.resetPasswordForEmail(email.trim(), { redirectTo });
      // A refused send is not «اتبعت»: the screen used to say the mail was on its way whatever happened,
      // and someone locked out of her account waited for a link that was never sent.
      if (sentMail.error) {
        setProblem(`الإيميل ماتبعتش — ${humanWriteError(sentMail.error, "جرّب تاني بعد شوية.")}`);
        return;
      }
      setSent(true);
    } catch (thrown) {
      setProblem(`الإيميل ماتبعتش — ${humanWriteError(thrown, "جرّب تاني بعد شوية.")}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="app-frame"><div className="app-workspace"><div className="container-page auth-grid">
      <section className="auth-form order-1 lg:order-2">
        <div className="mb-6 flex items-center justify-between"><p className="wordmark">{PRODUCT_NAME}</p><ThemeToggle variant="inline" /></div>
        <h1 className="mb-3 text-2xl leading-tight">نسيت كلمة السر</h1>
        <p className="mb-8 text-sm text-muted">اكتب إيميل حسابك، وهنبعتلك لينك تعيّن بيه كلمة سر جديدة.</p>

        {sent ? (
          <div className="flex flex-col gap-5">
            <p className="text-sm" role="status" style={{ color: "var(--success)" }}>
              لو الإيميل ده مسجل عندنا، بعتنالك لينك تعيين كلمة السر. شوف بريدك — وممكن يبقى في الـspam.
            </p>
            <Link className="text-sm underline underline-offset-4" href="/login/" style={{ color: "var(--primary)" }}>رجوع للدخول</Link>
          </div>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
            <div>
              <label className="field-label" htmlFor="email">الإيميل</label>
              <input
                id="email"
                className="field-input"
                type="email"
                value={email}
                onChange={(e) => { setEmail(e.target.value); if (problem) setProblem(null); }}
                dir="ltr"
                autoComplete="email"
                aria-invalid={Boolean(problem)}
                aria-describedby={problem ? "email-error" : undefined}
              />
              {problem ? <p id="email-error" className="mt-1 text-sm" style={{ color: "var(--danger)" }}>{problem}</p> : null}
            </div>
            {!isConfigured && <p className="text-sm" style={{ color: "var(--danger)" }}>إعدادات الاتصال ناقصة.</p>}
            <button disabled={busy || !isConfigured} className="btn btn-primary w-full !py-2.5">
              {busy ? "بيبعت…" : "ابعت اللينك"}
            </button>
          </form>
        )}

        <p className="mt-6 text-sm text-muted">
          <Link className="font-medium underline underline-offset-4" href="/login/" style={{ color: "var(--primary)" }}>رجوع للدخول</Link>
        </p>
      </section>

      <section className="order-2 hidden lg:order-1 lg:block">
        <h2 className="max-w-lg text-4xl leading-tight">
          الدخول بيتصلّح من غير ما تفقد شغلك.
          <span className="mt-3 block text-xl font-normal text-muted">
            اللينك بيفتح صفحة تعيين كلمة سر جديدة، وبيصلح صلاحيته بعد وقت قصير — لو انتهى، اطلب واحد تاني.
          </span>
        </h2>
      </section>
      </div>
      </div>
    </main>
  );
}
