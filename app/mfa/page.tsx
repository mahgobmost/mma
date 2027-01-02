"use client";
// شاشة المصادقة الثانية: تفعيل، رموز احتياطية، وتعطيل — كلها من مكان واحد.
//
// الشاشة بتقول الحالة الحقيقية للحساب قبل أي زر: مفعّلة ولا لأ، الحساب ده ملزم ولا لأ، وفاضل كام رمز
// احتياطي. والسر بيعرض مرة واحدة وقت التفعيل عشان يتكتب في تطبيق المصادقة، وبعدها مفيش مكان بيرجّعه —
// اللي في القاعدة نسخة مشفّرة، ومفيش مسار بيقراها للعرض.
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthGuard, useSession } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Badge, Banner, Button, Card, PageHeader } from "@/components/ui/kit";
import { supabase } from "@/lib/supabase";
import { codesFrom, mfaConfirm, mfaDisable, mfaEnroll, mfaNewCodes, mfaStatus, type StatusAnswer } from "@/lib/mfa/client";

type Stage = "idle" | "scan" | "codes" | "regenerated";

const CODE_BOX: React.CSSProperties = {
  fontFamily: "var(--font-mono, ui-monospace, monospace)",
  fontSize: "var(--text-13)",
  background: "var(--surface-sunken)",
  padding: "8px 10px",
  borderRadius: 8,
  letterSpacing: 1,
  direction: "ltr",
};

function Screen() {
  const router = useRouter();
  const { session } = useSession();
  const [status, setStatus] = useState<StatusAnswer | null>(null);
  const [loading, setLoading] = useState(true);
  const [readError, setReadError] = useState<string | null>(null);
  const [stage, setStage] = useState<Stage>("idle");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [otpauth, setOtpauth] = useState<string | null>(null);
  const [codes, setCodes] = useState<string[]>([]);
  const [confirmDisable, setConfirmDisable] = useState(false);

  const token = session?.access_token ?? "";

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setReadError(null);
    const state = await mfaStatus(token);
    if (!state) {
      setReadError("مقدرناش نقرا حالة المصادقة الثانية — جرّب تحديث الصفحة.");
      setStatus(null);
    } else {
      setStatus(state);
    }
    setLoading(false);
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function startEnroll() {
    setError(null);
    setNotice(null);
    if (!password) {
      setError("اكتب كلمة السر الأول — التفعيل بيتأكد بيها.");
      return;
    }
    setBusy(true);
    try {
      const answer = await mfaEnroll(token, password);
      if (!answer.ok) {
        setError(answer.message ?? "مقدرناش نبدأ التفعيل.");
        return;
      }
      setQr(typeof answer.data.qr === "string" ? answer.data.qr : null);
      setSecret(typeof answer.data.secret === "string" ? answer.data.secret : null);
      setOtpauth(typeof answer.data.otpauth === "string" ? answer.data.otpauth : null);
      setPassword("");
      setStage("scan");
    } finally {
      setBusy(false);
    }
  }

  async function confirmCode() {
    setError(null);
    if (code.trim().length !== 6) {
      setError("الرمز 6 أرقام من تطبيق المصادقة.");
      return;
    }
    setBusy(true);
    try {
      const answer = await mfaConfirm(token, code.trim());
      if (!answer.ok) {
        setError(answer.message ?? "الرمز مااتقبلش.");
        return;
      }
      setCodes(codesFrom(answer));
      setCode("");
      setStage("codes");
      setNotice(answer.message ?? null);
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function regenerate() {
    setError(null);
    setNotice(null);
    if (!password) {
      setError("اكتب كلمة السر عشان تطلع رموز جديدة.");
      return;
    }
    setBusy(true);
    try {
      const answer = await mfaNewCodes(token, password);
      if (!answer.ok) {
        setError(answer.message ?? "مقدرناش نطلع رموز جديدة.");
        return;
      }
      setCodes(codesFrom(answer));
      setPassword("");
      setStage("regenerated");
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setError(null);
    setNotice(null);
    if (!password) {
      setError("اكتب كلمة السر عشان تعطّل المصادقة الثانية.");
      return;
    }
    setBusy(true);
    try {
      const answer = await mfaDisable(token, password);
      if (!answer.ok) {
        setError(answer.message ?? "مقدرناش نعطّلها.");
        return;
      }
      setPassword("");
      setConfirmDisable(false);
      setStage("idle");
      setCodes([]);
      setNotice(answer.message ?? "المصادقة الثانية اتشالت.");
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text);
      setNotice(`${what} اتنسخ.`);
    } catch {
      setNotice("النسخ مااشتغلش من المتصفح ده — انسخه بإيدك.");
    }
  }

  async function signOut() {
    try {
      await supabase().auth.signOut();
    } catch {
      // الخروج المحلي كفاية للعرض؛ الجلسة الحقيقية بتتقفل على الخادم لما الشبكة ترجع.
    }
    router.replace("/login/");
  }

  const enrolled = status?.enrolled === true;

  return (
    <Shell title="المصادقة الثانية">
      <PageHeader
        title="المصادقة الثانية"
        description="رمز من تطبيق مصادقة على تليفونك، بيتطلب بعد كلمة السر. السر بيتخزن مشفّر، والرمز الواحد بيتقبل مرة واحدة."
        actions={<Badge tone={enrolled ? "success" : status?.required ? "warning" : "neutral"}>{enrolled ? "مفعّلة" : status?.required ? "إلزامية على الحساب ده" : "مش مفعّلة"}</Badge>}
      />

      {readError ? <Banner tone="error" title="الحالة مش معروفة">{readError}</Banner> : null}
      {notice ? <Banner tone="success" title="تم">{notice}</Banner> : null}
      {error ? <Banner tone="error" title="ماحصلش">{error}</Banner> : null}

      {loading ? (
        <Card title="بنتأكد من الحالة…">
          <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-muted)" }}>لحظة واحدة.</p>
        </Card>
      ) : null}

      {!loading && !readError && !enrolled && stage === "idle" ? (
        <Card title="تفعيل المصادقة الثانية" description="هتفتح تطبيق مصادقة على تليفونك، تصوّر الكود، وتكتب الرمز اللي هيظهر.">
          {status?.required ? (
            <p style={{ margin: "0 0 10px", fontSize: "var(--text-13)", color: "var(--text-secondary)", lineHeight: 1.8 }}>
              الحساب ده حساب منصة، والمصادقة الثانية إلزامية عليه — مش هتقدر تكمل على النظام قبل ما تفعّلها.
            </p>
          ) : null}
          {status?.pending ? (
            <p style={{ margin: "0 0 10px", fontSize: "var(--text-13)", color: "var(--text-secondary)", lineHeight: 1.8 }}>
              فيه تفعيل بدأ ولسه ماتأكدش — لو التطبيق مش متظبط عندك، ابدأ من جديد بكلمة السر تحت.
            </p>
          ) : null}
          <label className="field-label" htmlFor="enroll-password">كلمة السر</label>
          <input
            id="enroll-password"
            className="field-input"
            type="password"
            dir="ltr"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <div style={{ marginTop: 12 }}>
            <Button onClick={startEnroll} loading={busy}>ابدأ التفعيل</Button>
          </div>
        </Card>
      ) : null}

      {stage === "scan" ? (
        <Card title="صوّر الكود بتطبيق المصادقة" description="بعد ما تضيف الحساب في التطبيق، اكتب الرمز اللي ظهر عشان نأكد إن التطبيق بيولّد رموز صح.">
          <div style={{ display: "grid", gap: 14, justifyItems: "start" }}>
            {qr ? <img src={qr} alt="كود التفعيل" width={180} height={180} style={{ background: "#fff", padding: 8, borderRadius: 12 }} /> : null}
            {secret ? (
              <div style={{ display: "grid", gap: 6 }}>
                <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>مش عارف تصوّر؟ اكتب السر ده في التطبيق بإيدك:</span>
                <code style={CODE_BOX}>{secret}</code>
                <Button kind="secondary" onClick={() => copy(secret, "السر")}>انسخ السر</Button>
              </div>
            ) : null}
            {otpauth ? <Button kind="secondary" onClick={() => copy(otpauth, "رابط التفعيل")}>انسخ رابط التفعيل</Button> : null}
            <div style={{ display: "grid", gap: 6, width: "100%", maxWidth: 280 }}>
              <label className="field-label" htmlFor="confirm-code">الرمز من التطبيق</label>
              <input
                id="confirm-code"
                className="field-input"
                dir="ltr"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, ""))}
              />
              <Button onClick={confirmCode} loading={busy}>أكد التفعيل</Button>
            </div>
          </div>
        </Card>
      ) : null}

      {stage === "codes" || stage === "regenerated" ? (
        <Card title="الرموز الاحتياطية" description="كل رمز بيتقبل مرة واحدة، ولو التليفون ضاع بيدخّلك مكان الرمز. اكتبهم في مكان آمن دلوقتي — مش هيظهروا تاني.">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 8 }}>
            {codes.map((item) => (
              <code key={item} style={{ ...CODE_BOX, textAlign: "center" }}>{item}</code>
            ))}
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
            <Button kind="secondary" onClick={() => copy(codes.join("\n"), "الرموز")}>انسخ الرموز كلها</Button>
            <Button onClick={() => { setStage("idle"); setCodes([]); setNotice("الرموز اتسجلت عندك — التفعيل خلص."); }}>حفظتهم</Button>
          </div>
        </Card>
      ) : null}

      {!loading && !readError && enrolled ? (
        <Card title="الحساب محمي" description={status?.message ?? ""}>
          <p style={{ margin: "0 0 10px", fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>
            رموز احتياطية فاضلة: {status?.codesLeft ?? 0} من 8
          </p>
          <label className="field-label" htmlFor="manage-password">كلمة السر</label>
          <input
            id="manage-password"
            className="field-input"
            type="password"
            dir="ltr"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
            <Button kind="secondary" onClick={regenerate} loading={busy}>رموز احتياطية جديدة</Button>
            {confirmDisable ? (
              <>
                <Button kind="destructive" onClick={turnOff} loading={busy}>أكد التعطيل</Button>
                <Button kind="secondary" onClick={() => setConfirmDisable(false)}>إلغاء</Button>
              </>
            ) : (
              <Button kind="secondary" onClick={() => setConfirmDisable(true)}>تعطيل المصادقة الثانية</Button>
            )}
          </div>
          {confirmDisable ? (
            <p style={{ margin: "10px 0 0", fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.7 }}>
              التعطيل بيمسح السر والرموز الاحتياطية، والحساب بيرجع لكلمة السر لوحدها. لو الحساب ده حساب منصة، هيتطلب منك تفعيلها تاني عند أول دخول.
            </p>
          ) : null}
        </Card>
      ) : null}

      <div style={{ marginTop: 12 }}>
        <Button kind="secondary" onClick={signOut}>خروج من الحساب</Button>
      </div>
    </Shell>
  );
}

export default function MfaPage() {
  return (
    <AuthGuard allowSetup>
      <Screen />
    </AuthGuard>
  );
}
