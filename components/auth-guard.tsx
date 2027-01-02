"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { isConfigured } from "@/lib/config";
import { mfaStatus } from "@/lib/mfa/client";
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

// المصادقة الثانية: الجلسة اللي ماعدّتش التحقق ماتفتحش شاشة.
//
// الحارس بيسأل الخادم مرة كل دقيقة لكل جلسة (مش كل شاشة): السؤال رحلة شبكة، وشاشة كاملة بتتبني في
// نفس اللحظة. الحارس ده للراحة والتوجيه — المنع الحقيقي في الراوتات (`callerOf`) على كل مسار.
const CACHE_MS = 60 * 1000;
const answers = new Map<string, { at: number; next: "dashboard" | "setup" | "challenge" }>();

async function screenFor(session: Session): Promise<"dashboard" | "setup" | "challenge" | null> {
  const key = session.access_token;
  const cached = answers.get(key);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.next;
  const state = await mfaStatus(key);
  // الخادم ما ردّش: «مش عارف» مش «ممنوع» — الشاشة بتفتح زي الأول، والمنع على الراوتات شغّال.
  if (!state) return null;
  answers.set(key, { at: Date.now(), next: state.next });
  return state.next;
}

export function AuthGuard({ children, allowSetup = false }: { children: React.ReactNode; allowSetup?: boolean }) {
  const { session, loading } = useSession();
  const router = useRouter();
  const [gate, setGate] = useState<"checking" | "open">(allowSetup ? "open" : "checking");

  useEffect(() => { if (!loading && !session) router.replace("/login/"); }, [loading, session, router]);

  useEffect(() => {
    if (allowSetup || !session) return;
    let alive = true;
    void (async () => {
      try {
        const next = await screenFor(session);
        if (!alive) return;
        if (next === "setup") { router.replace("/mfa/"); return; }
        if (next === "challenge") { router.replace("/login/mfa/"); return; }
        setGate("open");
      } catch {
        if (alive) setGate("open");
      }
    })();
    return () => { alive = false; };
  }, [allowSetup, session, router]);

  if (!isConfigured) return <Notice text="الاتصال بقاعدة البيانات مش متظبط في هذه النسخة." />;
  if (loading || !session) return <Notice text="بيتحمّل…" />;
  if (gate === "checking") return <Notice text="بنتأكد من الحساب…" />;
  return <>{children}</>;
}

export function Notice({ text }: { text: string }) {
  return <div className="mx-auto max-w-md p-8 text-center text-sm text-muted">{text}</div>;
}
