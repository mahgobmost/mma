"use client";
// شاشة الرمز بعد كلمة السر: الجلسة موجودة، بس ممنوعة من أي بيانات لحد ما الرمز يتقبل.
//
// الشاشة دي مش الحماية — الحماية في `callerOf` على كل راوت وفي `AuthGuard` على كل شاشة. الشاشة دي
// المكان اللي المستخدم بيكمل منه، وكل رفض بيوصل هنا بجملة تقول السبب (رمز غلط، رمز مستخدم، قفل مؤقت).
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/components/auth-guard";
import { mfaStatus, mfaVerifyBackup, mfaVerifyCode } from "@/lib/mfa/client";
import { ErrorLine } from "@/components/ui/kit";
import { PRODUCT_NAME } from "@/lib/config";

export default function MfaChallengePage() {
  const router = useRouter();
  const { session, loading } = useSession();
  const [code, setCode] = useState("");
  const [backup, setBackup] = useState("");
  const [useBackup, setUseBackup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState<string | null>(null);

  const token = session?.access_token ?? "";

  useEffect(() => {
    if (!loading && !session) router.replace("/login/");
  }, [loading, session, router]);

  // الحالة أول ما الشاشة تفتح: لو الحساب مش مفعّل أو الجلسة عدّت خلاص، مفيش حاجة نعملها هنا.
  const settle = useCallback(async () => {
    if (!token) return;
    const state = await mfaStatus(token);
    if (!state) return;
    setLocked(state.lockedUntil);
    if (state.next === "dashboard") router.replace("/dashboard/");
    if (state.next === "setup") router.replace("/mfa/");
  }, [token, router]);

  useEffect(() => {
    void settle();
  }, [settle]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!token) return;
    setBusy(true);
    try {
      const answer = useBackup ? await mfaVerifyBackup(token, backup.trim()) : await mfaVerifyCode(token, code.trim());
      if (!answer.ok) {
        setError(answer.message ?? "الرمز مااتقبلش — جرّب تاني.");
        if (answer.code === "mfa_locked") setLocked(new Date().toISOString());
        return;
      }
      router.replace("/dashboard/");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    try {
      await supabase().auth.signOut();
    } catch {
      // الجلسة المحلية بتتشال برضه؛ الحساب على الخادم مش بيتغير.
    }
    router.replace("/login/");
  }

  return (
    <main className="app-frame">
      <div className="app-workspace">
        <div className="container-page auth-grid">
          <section className="auth-form">
            <p className="wordmark mb-6">{PRODUCT_NAME}</p>
            <h1 className="mb-2 text-2xl">خطوة أخيرة</h1>
            <p className="mb-6 text-sm text-muted">
              الحساب ده محمي بمصادقة ثانية. اكتب الرمز اللي في تطبيق المصادقة على تليفونك.
            </p>
            <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
              {useBackup ? (
                <div>
                  <label className="field-label" htmlFor="backup">الرمز الاحتياطي</label>
                  <input
                    id="backup"
                    className="field-input"
                    dir="ltr"
                    autoComplete="off"
                    value={backup}
                    onChange={(e) => setBackup(e.target.value)}
                  />
                  <p className="mt-2 text-xs text-muted">كل رمز احتياطي بيتقبل مرة واحدة بس.</p>
                </div>
              ) : (
                <div>
                  <label className="field-label" htmlFor="code">الرمز</label>
                  <input
                    id="code"
                    className="field-input"
                    dir="ltr"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, ""))}
                    autoFocus
                  />
                </div>
              )}
              {locked ? <ErrorLine>التحقق مقفول مؤقتًا بعد محاولات كتير — استنى شوية وجرّب تاني.</ErrorLine> : null}
              {error ? <ErrorLine>{error}</ErrorLine> : null}
              <button disabled={busy} className="btn btn-primary w-full !py-2.5">
                {busy ? "بنتأكد…" : "دخول"}
              </button>
            </form>
            <button
              type="button"
              onClick={() => { setUseBackup((current) => !current); setError(null); }}
              className="mt-4 text-sm underline underline-offset-4"
              style={{ color: "var(--primary)", background: "none", border: 0, padding: 0, cursor: "pointer" }}
            >
              {useBackup ? "عندي رمز من التطبيق" : "مش معايا التطبيق — استخدم رمز احتياطي"}
            </button>
            <p className="mt-6 text-sm text-muted">
              <button type="button" onClick={signOut} className="underline underline-offset-4" style={{ background: "none", border: 0, padding: 0, cursor: "pointer" }}>
                خروج
              </button>
              {" · "}
              <Link className="underline underline-offset-4" href="/login/" style={{ color: "var(--primary)" }}>الدخول بحساب تاني</Link>
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
