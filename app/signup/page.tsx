"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { APP_NAME, EMAIL_CONFIRMATION_ENABLED, isConfigured } from "@/lib/config";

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
    if (error) setError("مقدرناش ننشئ الحساب: " + error.message);
    else if (data.session) router.replace("/dashboard/");
    else setMsg("تم إنشاء الحساب. محتاج تأكيد الإيميل قبل الدخول.");
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-5 py-10">
      <div className="rise flex items-center gap-3">
        <span className="brand-mark !h-10 !w-10 !rounded-xl !text-base" aria-hidden>م</span>
        <div>
          <h1 className="text-xl font-bold leading-tight">{APP_NAME}</h1>
          <p className="mt-0.5 text-sm text-muted">إنشاء مساحة عمل جديدة</p>
        </div>
      </div>
      <form onSubmit={submit} className="card flex flex-col gap-4 p-5">
        <label className="text-sm font-medium">الإيميل
          <input className="field-input mt-1.5" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" />
        </label>
        <label className="text-sm font-medium">كلمة السر (٨ حروف على الأقل)
          <input className="field-input mt-1.5" type="password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} dir="ltr" />
        </label>
        {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">{error}</p>}
        {msg && <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300">{msg}</p>}
        <button disabled={busy || !isConfigured} className="btn btn-primary mt-1 w-full !py-2.5">
          {busy ? "بينشئ…" : "إنشاء الحساب"}
        </button>
      </form>
      {!EMAIL_CONFIRMATION_ENABLED && (
        <p className="rounded-lg border border-line bg-white/60 px-3 py-2 text-center text-[11px] leading-relaxed text-muted dark:bg-surface/40">
          تأكيد الإيميل مقفول في النسخة دي، فالتسجيل بيدخل على طول من غير رسالة تحقق — المفتاح بيتفتح من الإعدادات أول ما يبقى فيه مُرسل.
        </p>
      )}
      <p className="text-center text-sm text-muted">عندك حساب؟ <Link className="font-semibold text-accent hover:underline" href="/login/">دخول</Link></p>
    </main>
  );
}
