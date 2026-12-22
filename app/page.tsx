"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { isConfigured, APP_NAME, APP_TAGLINE_AR } from "@/lib/config";

export default function Home() {
  const router = useRouter();
  useEffect(() => {
    if (!isConfigured) return;
    supabase().auth.getSession().then(({ data }) => {
      router.replace(data.session ? "/dashboard/" : "/login/");
    });
  }, [router]);
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="text-3xl font-bold">{APP_NAME}</h1>
      <p className="text-muted">{APP_TAGLINE_AR}</p>
      {!isConfigured && <p className="text-sm text-red-500">إعدادات الاتصال ناقصة.</p>}
    </main>
  );
}
