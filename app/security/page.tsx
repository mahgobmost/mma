"use client";
// The security posture, as it is: what is enforced and where, what is partial, and what is missing.
//
// A page that only lists what it has is a sales page. This one prints the gaps with their reason, so
// an owner reads the risk instead of a reassurance. It reads no rows, so it has no loading state —
// and it is never blank: the three groups render even when every list is empty.
import { useCallback, useEffect, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Badge, Banner, Button, Card, Input, Modal, PageHeader } from "@/components/ui/kit";
import { CONTROLS, controlsByStatus, summary, type Control } from "@/lib/security/posture";
import { supabase } from "@/lib/supabase";
import { humanError, humanWriteError } from "@/lib/ui/error-text";
import { Confirm } from "@/components/ui/confirm";

const TONE: Record<Control["status"], { label: string; tone: "success" | "warning" | "error" }> = {
  enforced: { label: "مطبّق", tone: "success" },
  partial: { label: "جزئي", tone: "warning" },
  missing: { label: "ناقص", tone: "error" },
};

function Row({ control }: { control: Control }) {
  const tone = TONE[control.status];
  return (
    <div style={{ display: "grid", gap: 5, padding: "12px 14px", borderRadius: "var(--radius-field)", background: "var(--surface-sunken)", borderInlineStart: `3px solid var(--${tone.tone === "error" ? "error" : tone.tone})` }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{control.control}</strong>
        <Badge tone={tone.tone}>{tone.label}</Badge>
      </div>
      <span style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)", lineHeight: 1.7 }}>{control.note}</span>
      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{control.where ? `المكان: ${control.where}` : "مفيش مكان — مش متعمل"}</span>
    </div>
  );
}

function Group({ status, title, note }: { status: Control["status"]; title: string; note: string }) {
  const rows = controlsByStatus(status);
  return (
    <Card title={title} description={note}>
      {rows.length === 0 ? (
        <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-muted)" }}>مفيش بند في الحالة دي دلوقتي.</p>
      ) : (
        <div style={{ display: "grid", gap: 8 }}>
          {rows.map((control) => <Row key={control.key} control={control} />)}
        </div>
      )}
    </Card>
  );
}

function Tile({ label, value, hint, tone }: { label: string; value: number; hint: string; tone: "success" | "warning" | "error" }) {
  const color = tone === "success" ? "var(--success)" : tone === "warning" ? "var(--warning)" : "var(--error)";
  return (
    <div
      className="kit-card"
      style={{ background: "var(--surface-card)", border: "1px solid var(--border-hair)", borderRadius: "var(--radius-card)", padding: "14px 16px", display: "grid", gap: 2 }}
    >
      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{label}</span>
      <strong style={{ fontSize: "var(--text-3xl)", color, fontVariantNumeric: "tabular-nums", fontFamily: "var(--font-heading)" }}>{value}</strong>
      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.6 }}>{hint}</span>
    </div>
  );
}


type SessionRow = { session_id: string; started_at: string | null; last_seen_at: string | null; user_agent: string | null; ip: string | null };

const WHEN = (value: string | null) => (value ? new Date(value).toLocaleString("ar-EG-u-nu-latn") : "مش معروف");

/**
 * The account's own three controls, and the way out.
 *
 * Nothing here needs a service key: the password is changed by the person's own session, the devices are
 * their own rows, and signing out everywhere is a client call. The one thing that needs the database is the
 * closure itself (`delete_my_account`, `0192`), which is a `security definer` function so the app never holds
 * a key that can touch `auth`.
 */
function AccountSection() {
  const [email, setEmail] = useState<string | null>(null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [sessionsNote, setSessionsNote] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const [exported, setExported] = useState(false);
  const [closed, setClosed] = useState(false);
  // الخروج من كل الأجهزة مابيرجعش: بيقفل الجهاز ده كمان. كان بينفذ من أول ضغطة من غير سؤال.
  const [confirmOut, setConfirmOut] = useState(false);

  const loadSessions = useCallback(async () => {
    // القراية ليها ثلاث نهايات مختلفة، والرسالة لازم تفرّق بينهم: وصلت، القاعدة رفضت وقالت ليه، أو
    // الرابط قطع قبل ما ترجع حاجة. الرسالة القديمة كانت بتقول «الإعداد على القاعدة لسه ما نزلش» في
    // التلاتة — فكانت بتشخّص غلط وتبعت المستخدم يدوّر في مكان المشكلة مش فيه.
    try {
      const who = await supabase().auth.getUser();
      setEmail(who.data.user?.email ?? null);
      const read = await supabase().rpc("my_sessions");
      if (read.error) {
        // Saying «مفيش أجهزة» would be a lie about a read that never happened, so the line names the read
        // that failed and repeats the cause the database gave.
        setSessionsNote(`مقدرناش نجيب قايمة الأجهزة دلوقتي — ${humanError(read.error)}`);
        setSessions([]);
        return;
      }
      setSessionsNote(null);
      setSessions(((read.data ?? []) as SessionRow[]).filter(Boolean));
    } catch (thrown) {
      // A cut network throws before the database answers. Without this the section sat empty with no line
      // at all, and an empty list of devices reads as «no other device is signed in».
      setSessionsNote(`مقدرناش نجيب قايمة الأجهزة دلوقتي — ${humanError(thrown)}`);
      setSessions([]);
    }
  }, []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const changePassword = async () => {
    setError(null);
    setNote(null);
    if (next.length < 8) {
      setError("الباسورد الجديد لازم 8 حروف على الأقل.");
      return;
    }
    if (next !== again) {
      setError("الباسورد الجديد والتأكيد مش زي بعض.");
      return;
    }
    if (!email) {
      setError("مقدرناش نقرا إيميل الحساب — حدّث الصفحة.");
      return;
    }
    setBusy(true);
    try {
      // The current password is proved, not assumed: `updateUser` on its own would let anyone with a stolen
      // session set a new password and keep the account.
      const check = await supabase().auth.signInWithPassword({ email, password: current });
      if (check.error) {
        setError("الباسورد الحالي غلط — الباسورد ماتغيرش.");
        return;
      }
      const write = await supabase().auth.updateUser({ password: next });
      if (write.error) {
        setError(humanWriteError(write.error, "الباسورد ماتغيرش — جرّب تاني."));
        return;
      }
      setNote("الباسورد اتغير — أي جهاز تاني هيفضل داخل بالباسورد القديم لغاية ما يخرج.");
      setCurrent("");
      setNext("");
      setAgain("");
    } catch (caught) {
      setError(humanError(caught));
    } finally {
      setBusy(false);
    }
  };

  const signOutEverywhere = async () => {
    setError(null);
    setNote(null);
    setBusy(true);
    try {
      const out = await supabase().auth.signOut({ scope: "global" });
      if (out.error) {
        setError(humanWriteError(out.error, "الخروج من كل الأجهزة مامشيش — جرّب تاني."));
        return;
      }
      setNote("خرجت من كل الأجهزة، والجهاز ده كمان. سجّل دخول تاني لو محتاج.");
      window.location.href = "/login";
    } catch (caught) {
      setError(humanError(caught));
    } finally {
      setBusy(false);
    }
  };

  const downloadData = async () => {
    setError(null);
    setBusy(true);
    try {
      const token = (await supabase().auth.getSession()).data.session?.access_token ?? "";
      const reply = await fetch("/api/account/export", { headers: { authorization: `Bearer ${token}` } });
      if (!reply.ok) {
        const body = (await reply.json().catch(() => ({}))) as { message?: string };
        setError(body.message ?? "الملف مانزلش — جرّب تاني.");
        return;
      }
      const blob = await reply.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `my-data-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      setExported(true);
      setNote("الملف نزل على جهازك. راجعه قبل ما تقفل الحساب.");
    } catch (caught) {
      setError(humanError(caught));
    } finally {
      setBusy(false);
    }
  };

  const closeAccount = async () => {
    setError(null);
    setNote(null);
    setBusy(true);
    try {
      const write = await supabase().rpc("delete_my_account");
      if (write.error) {
        // Not installed yet is not «the account closed»: the row has to say so before the screen does.
        const message = String((write.error as { message?: string }).message ?? "");
        setError(
          /could not find the function|does not exist/i.test(message)
            ? "قفل الحساب مش متاح دلوقتي — الإعداد على القاعدة لسه ما نزلش. حسابك زي ما هو."
            : humanWriteError(write.error, "الحساب ماقفلش — جرّب تاني."),
        );
        return;
      }
      setClosed(true);
      setClosing(false);
      await supabase().auth.signOut({ scope: "global" }).catch(() => undefined);
    } catch (caught) {
      setError(humanError(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {error ? <Banner tone="error" title="ماحصلتش">{error}</Banner> : null}
      {note ? <Banner tone="success">{note}</Banner> : null}

      <Card title="الباسورد" description="تغيير الباسورد بيطلب الباسورد الحالي الأول — جلسة مسروقة لوحدها مش كفاية.">
        <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))" }}>
          <Input label="الباسورد الحالي" type="password" value={current} onChange={setCurrent} />
          <Input label="الباسورد الجديد" type="password" value={next} onChange={setNext} help="8 حروف على الأقل." />
          <Input label="تأكيد الباسورد الجديد" type="password" value={again} onChange={setAgain} />
        </div>
        <div style={{ marginTop: "var(--space-3)" }}>
          <Button onClick={() => void changePassword()} loading={busy}>غيّر الباسورد</Button>
        </div>
      </Card>

      <Card
        title="الأجهزة الداخلة"
        description="كل جلسة لسه شغالة على حسابك، وآخر نشاط عليها. «اخرج من كل الأجهزة» بيلغي الجلسات كلها فورًا، وتوكن الجلسة اللي في إيد المتصفح بيبطل مفعوله في مدة قصيرة — أقصر من 10 دقايق، لأن عمر التوكن 10 دقايق."
      >
        {sessionsNote ? (
          <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-muted)", lineHeight: 1.8 }}>{sessionsNote}</p>
        ) : sessions.length === 0 ? (
          <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-muted)" }}>مفيش جلسات تانية مسجّلة.</p>
        ) : (
          <div style={{ display: "grid", gap: 8 }}>
            {sessions.map((session) => (
              <div key={session.session_id} style={{ display: "grid", gap: 2, padding: "10px 12px", borderRadius: "var(--radius-field)", background: "var(--surface-sunken)" }}>
                <span style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{session.user_agent ?? "جهاز مش معروف"}</span>
                <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
                  {`آخر نشاط: ${WHEN(session.last_seen_at)}`}
                  {session.ip ? ` · ${session.ip}` : ""}
                </span>
              </div>
            ))}
          </div>
        )}
        <div style={{ marginTop: "var(--space-3)", display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Button kind="secondary" onClick={() => void loadSessions()} loading={busy}>حدّث القايمة</Button>
          <Button kind="destructive" onClick={() => setConfirmOut(true)} loading={busy}>اخرج من كل الأجهزة</Button>
        </div>
      </Card>

      <Confirm
        open={confirmOut}
        title="الخروج من كل الأجهزة"
        body="هتخرج من كل جهاز داخل بحسابك — الجهاز ده كمان — وهتحتاج تسجّل دخول تاني في كل واحد فيهم."
        confirmLabel="أيوه، اخرج"
        tone="danger"
        onCancel={() => setConfirmOut(false)}
        onConfirm={() => {
          setConfirmOut(false);
          void signOutEverywhere();
        }}
      />

      <Card title="قفل الحساب" description="ده مش إيقاف مؤقت — الحساب مابيرجعش.">
        {closed ? (
          <Banner tone="warning" title="الحساب اتقفل">
            حسابك اتقفل واسمك وإيميلك اتشالوا منه. أوردراتك وفواتيرك محفوظة لأغراض المحاسبة. لو ده مش قصدك، كلّم الدعم.
          </Banner>
        ) : (
          <>
            <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-secondary)", lineHeight: 1.9 }}>
              حسابك بيتقفل نهائيًا، واسمك وإيميلك بيتشالوا منه: الإيميل بيبقى عنوان ميت وإنت تقدر تسجل بيه تاني، والباسورد بيتمسح. مساحاتك ومؤسساتك بتتقفل وباسم مُعمّى، وأي حد مدعو فيها بيتشال. أوردراتك وفواتيرك بتفضل محفوظة لأغراض المحاسبة، ومعاها اسم العميل ورقمه وعنوانه.
            </p>
            <div style={{ marginTop: "var(--space-3)", display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Button kind="secondary" onClick={() => void downloadData()} loading={busy}>نزّل بياناتي</Button>
              {/* The copy comes first, and the button says why it is off until it does. */}
              <Button kind="destructive" onClick={() => setClosing(true)} disabled={!exported}>
                {exported ? "اقفل حسابي نهائيًا" : "نزّل بياناتك الأول"}
              </Button>
            </div>
          </>
        )}
      </Card>

      <Modal
        open={closing}
        title="قفل الحساب نهائيًا"
        onClose={() => setClosing(false)}
        footer={
          <>
            <Button kind="secondary" onClick={() => setClosing(false)}>إلغاء</Button>
            <Button kind="destructive" loading={busy} onClick={() => void closeAccount()}>أيوه، اقفل الحساب</Button>
          </>
        }
      >
        <p style={{ margin: 0, fontSize: "var(--text-13)", lineHeight: 1.9 }}>
          حسابك بيتقفل نهائيًا، واسمك وإيميلك بيتشالوا منه: الإيميل بيبقى عنوان ميت وإنت تقدر تسجل بيه تاني، والباسورد بيتمسح. مساحاتك ومؤسساتك بتتقفل وباسم مُعمّى، وأي حد مدعو فيها بيتشال. أوردراتك وفواتيرك بتفضل محفوظة لأغراض المحاسبة، ومعاها اسم العميل ورقمه وعنوانه.
          الملف اللي نزّلته هو نسختك من البيانات — راجعه قبل ما تأكد.
        </p>
      </Modal>
    </>
  );
}

function SecurityPage() {
  const totals = summary();
  return (
    <AuthGuard>
      <Shell title="الأمان">
        <PageHeader
          eyebrow="الحساب"
          title="الأمان"
          description="الوضع كما هو: اللي مطبّق وفين، واللي جزئي، واللي ناقص وسببه مكتوب."
        />

        <div style={{ display: "grid", gap: "var(--space-4)", minWidth: 0 }}>
          <AccountSection />
          <div className="sec-tiles">
            <Tile label="مطبّق" value={totals.enforced} hint={`من ${totals.total}`} tone="success" />
            <Tile label="جزئي" value={totals.partial} hint="شغال بشرط أو فيه ثغرة معروفة" tone="warning" />
            <Tile label="ناقص" value={totals.missing} hint="مش متعمل، وسببه مكتوب" tone="error" />
          </div>

          <Group status="enforced" title="مطبّق" note="كل بند هنا مسمّى مكانه، والتست بيتأكد من اللي ينفع يتأكد." />
          <Group status="partial" title="جزئي — شغال بشرط، أو فيه ثغرة معروفة" note="ده اللي محتاج قرار أو شغل، والسبب مكتوب جنبه." />
          <Group status="missing" title="ناقص" note="مفيش داعي حد يفتكر إنه موجود." />

        </div>
      </Shell>
    </AuthGuard>
  );
}

export default SecurityPage;
