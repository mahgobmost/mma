"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { APP_NAME, isConfigured } from "@/lib/config";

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
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-5 py-10">
      <div className="rise flex items-center gap-3">
        <span className="brand-mark !h-10 !w-10 !rounded-xl !text-base" aria-hidden>م</span>
        <div>
          <h1 className="text-xl font-bold leading-tight">{APP_NAME}</h1>
          <p className="mt-0.5 text-sm text-muted">تسجيل الدخول لمساحة العمل</p>
        </div>
      </div>
      {!isConfigured && <p className="text-sm text-red-500">إعدادات الاتصال ناقصة.</p>}
      <form onSubmit={submit} className="card flex flex-col gap-4 p-5">
        <label className="text-sm font-medium">الإيميل
          <input className="field-input mt-1.5" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" />
        </label>
        <label className="text-sm font-medium">كلمة السر
          <input className="field-input mt-1.5" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} dir="ltr" />
        </label>
        {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">{error}</p>}
        <button disabled={busy || !isConfigured} className="btn btn-primary mt-1 w-full !py-2.5">
          {busy ? "بيدخل…" : "دخول"}
        </button>
      </form>
      <p className="text-center text-sm text-muted">مفيش حساب؟ <Link className="font-semibold text-accent hover:underline" href="/signup/">إنشاء حساب</Link></p>
    </main>
  );
}
