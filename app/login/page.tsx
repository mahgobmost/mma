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
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 p-6">
      <div>
        <h1 className="text-2xl font-bold">{APP_NAME}</h1>
        <p className="mt-1 text-sm text-muted">تسجيل الدخول لمساحة العمل</p>
      </div>
      {!isConfigured && <p className="text-sm text-red-500">إعدادات الاتصال ناقصة.</p>}
      <form onSubmit={submit} className="flex flex-col gap-3">
        <label className="text-sm">الإيميل
          <input className="field-input mt-1" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" />
        </label>
        <label className="text-sm">كلمة السر
          <input className="field-input mt-1" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} dir="ltr" />
        </label>
        {error && <p className="text-sm text-red-500">{error}</p>}
        <button disabled={busy || !isConfigured} className="mt-2 rounded-lg bg-accent px-4 py-2 font-semibold text-ink disabled:opacity-50">
          {busy ? "بيدخل…" : "دخول"}
        </button>
      </form>
      <p className="text-sm text-muted">مفيش حساب؟ <Link className="text-accent underline" href="/signup/">إنشاء حساب</Link></p>
    </main>
  );
}
