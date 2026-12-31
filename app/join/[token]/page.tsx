"use client";
// The other end of an invitation.
//
// The token in the link is not enough: the database checks that the signed-in address is the invited
// one before it creates a membership, so a forwarded link lands here and gets refused with a sentence
// that says why.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/ui/error-text";

const REASONS: Record<string, string> = {
  invite_not_found: "الدعوة دي مش موجودة.",
  invite_already_used: "الدعوة دي اتستخدمت قبل كده.",
  invite_revoked: "الدعوة دي اتلغت.",
  invite_expired: "الدعوة دي انتهت مدتها — اطلبي دعوة جديدة.",
  invite_email_mismatch: "الدعوة اتبعتت لإيميل تاني. سجّلي دخول بنفس الإيميل اللي وصله اللينك.",
  not_authenticated: "لازم تسجّلي دخول الأول.",
};

export default function JoinPage() {
  const params = useParams<{ token: string }>();
  const token = typeof params?.token === "string" ? params.token : "";
  const [state, setState] = useState<"checking" | "signed-out" | "done" | "failed">("checking");
  const [message, setMessage] = useState("");

  const accept = useCallback(async () => {
    if (!token) return;
    const { data } = await supabase().auth.getSession();
    if (!data.session) {
      setState("signed-out");
      return;
    }
    const { error } = await supabase().rpc("accept_workspace_invite", { p_token: token });
    if (error) {
      setState("failed");
      setMessage(REASONS[error.message] ?? humanError(error));
      return;
    }
    setState("done");
  }, [token]);

  useEffect(() => {
    void accept();
  }, [accept]);

  return (
    <main style={{ maxWidth: 520, margin: "80px auto", padding: 24, display: "grid", gap: 12 }}>
      <h1 style={{ fontSize: 20, fontWeight: 800 }}>دعوة للفريق</h1>
      {state === "checking" && <p className="text-sm text-muted">بنتأكد من الدعوة…</p>}
      {state === "signed-out" && (
        <>
          <p className="text-sm">لازم يكون عندك حساب بنفس الإيميل اللي اتبعتت عليه الدعوة.</p>
          <Link className="btn btn-primary" href="/signup">سجّلي حساب</Link>
          <p className="text-xs text-muted">بعد ما تخلصي التسجيل، افتحي نفس اللينك تاني.</p>
        </>
      )}
      {state === "done" && (
        <>
          <p className="text-sm">اتضفتي للمساحة. أهلاً بيكي.</p>
          <Link className="btn btn-primary" href="/projects">روحي للمشاريع</Link>
        </>
      )}
      {state === "failed" && <p className="text-sm" style={{ color: "var(--destructive)" }}>{message}</p>}
    </main>
  );
}
