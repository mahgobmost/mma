"use client";
// The page the recovery link lands on: one new password, typed twice.
//
// Supabase turns the link's token into a session before this page renders, so the write below is an
// ordinary `updateUser`. When there is no session the link is spent or was never opened in this browser,
// and the page says so instead of showing a form that cannot work.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { PRODUCT_NAME, isConfigured } from "@/lib/config";
import { ThemeToggle } from "@/components/theme-toggle";
import { humanError } from "@/lib/ui/error-text";
import { PASSWORD_MIN, confirmProblem, passwordProblem } from "@/lib/auth/validate";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [ready, setReady] = useState<"checking" | "yes" | "no">("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [problems, setProblems] = useState<{ password?: string | null; confirm?: string | null }>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    void (async () => {
      const { data } = await supabase().auth.getSession();
      setReady(data.session ? "yes" : "no");
    })();
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const next = { password: passwordProblem(password, "create"), confirm: confirmProblem(password, confirm) };
    setProblems(next);
    setError(null);
    if (next.password || next.confirm) return;

    setBusy(true);
    const { error: failure } = await supabase().auth.updateUser({ password });
    setBusy(false);
    if (failure) {
      setError(humanError(failure, "كلمة السر ماتغيرتش: "));
      return;
    }
    setDone(true);
    // The new password is the only way in from here, so the sign-in screen is where this ends.
    setTimeout(() => router.replace("/login/"), 1800);
  }

  return (
    <main className="app-frame"><div className="app-workspace"><div className="container-page auth-grid">
      <section className="auth-form order-1 lg:order-2">
        <div className="mb-6 flex items-center justify-between"><p className="wordmark">{PRODUCT_NAME}</p><ThemeToggle variant="inline" /></div>
        <h1 className="mb-3 text-2xl leading-tight">كلمة سر جديدة</h1>

        {ready === "checking" ? (
          <p className="text-sm text-muted">بنتأكد من اللينك…</p>
        ) : ready === "no" ? (
          <div className="flex flex-col gap-4">
            <p className="text-sm" role="alert" style={{ color: "var(--danger)" }}>
              اللينك ده انتهت صلاحيته أو اتفتح في متصفح تاني. اطلب لينك جديد وهيوصل في لحظة.
            </p>
            <Link className="text-sm underline underline-offset-4" href="/forgot/" style={{ color: "var(--primary)" }}>اطلب لينك جديد</Link>
          </div>
        ) : done ? (
          <div className="flex flex-col gap-4">
            <p className="text-sm" role="status" style={{ color: "var(--success)" }}>اتغيرت كلمة السر. بنوديك على صفحة الدخول…</p>
            <Link className="text-sm underline underline-offset-4" href="/login/" style={{ color: "var(--primary)" }}>دخول</Link>
          </div>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
            <div>
              <label className="field-label" htmlFor="password">كلمة السر الجديدة ({PASSWORD_MIN} حروف على الأقل)</label>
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
              {problems.password ? <p id="password-error" className="mt-1 text-sm" style={{ color: "var(--danger)" }}>{problems.password}</p> : null}
            </div>
            <div>
              <label className="field-label" htmlFor="confirm">كلمة السر تاني</label>
              <input
                id="confirm"
                className="field-input"
                type="password"
                value={confirm}
                onChange={(e) => { setConfirm(e.target.value); if (problems.confirm) setProblems((p) => ({ ...p, confirm: null })); }}
                dir="ltr"
                autoComplete="new-password"
                aria-invalid={Boolean(problems.confirm)}
                aria-describedby={problems.confirm ? "confirm-error" : undefined}
              />
              {problems.confirm ? <p id="confirm-error" className="mt-1 text-sm" style={{ color: "var(--danger)" }}>{problems.confirm}</p> : null}
            </div>
            {!isConfigured && <p className="text-sm" style={{ color: "var(--danger)" }}>إعدادات الاتصال ناقصة.</p>}
            {error && <p className="text-sm" role="alert" style={{ color: "var(--danger)" }}>{error}</p>}
            <button disabled={busy || !isConfigured} className="btn btn-primary w-full !py-2.5">
              {busy ? "بيحفظ…" : "احفظ كلمة السر"}
            </button>
          </form>
        )}
      </section>

      <section className="order-2 hidden lg:order-1 lg:block">
        <h2 className="max-w-lg text-4xl leading-tight">
          كلمة سر واحدة جديدة، وبس.
          <span className="mt-3 block text-xl font-normal text-muted">
            الحساب والشغل اللي جواه مابيتغيروش — الكلمة بس.
          </span>
        </h2>
      </section>
      </div>
      </div>
    </main>
  );
}
