"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { isConfigured } from "@/lib/config";
import type { Session } from "@supabase/supabase-js";

export function useSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!isConfigured) { setLoading(false); return; }
    const sb = supabase();
    sb.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false); });
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);
  return { session, loading };
}

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const { session, loading } = useSession();
  const router = useRouter();
  useEffect(() => { if (!loading && !session) router.replace("/login/"); }, [loading, session, router]);
  if (!isConfigured) return <Notice text="الاتصال بقاعدة البيانات مش متظبط في هذه النسخة." />;
  if (loading || !session) return <Notice text="بيتحمّل…" />;
  return <>{children}</>;
}

export function Notice({ text }: { text: string }) {
  return <div className="mx-auto max-w-md p-8 text-center text-sm text-muted">{text}</div>;
}
