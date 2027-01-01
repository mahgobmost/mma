"use client";
// The desk is not one person.
//
// Two roles, named the way a COD merchant names them: مدير runs the account, أوبريدر moves orders
// and answers customers. An invitation is a link that only works for the address it was sent to —
// the acceptance function checks that, so a forwarded link is not an invitation.
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { inviteButtonState } from "@/lib/team/invite-button";
import { canGrantRole, grantableRoles } from "@/lib/team/roles";
import { useTeamRole } from "@/lib/auth/role";
import { checkInvite } from "@/lib/team/invite-check";
import { humanError, humanWriteError } from "@/lib/ui/error-text";

type Member = { user_id: string; email: string; role: string; joined_at: string };
type Invite = { id: string; email: string; role: string; status: string; token: string; expires_at: string };

// The three roles the database actually has (`member_role`: owner · editor · viewer). The screen used to
// offer «مدير / أوبريدر» — words that were never in the enum, so an invitation with «مدير» was refused by
// a check constraint and the merchant read a policy name instead of a reason.
const TEAM_ROLES = [
  { key: "owner", label: "مالك", hint: "كل حاجة: الإعدادات، الفريق، الفلوس، والأوردرات" },
  { key: "editor", label: "محرر", hint: "يشتغل على المنتجات والصفحات والأوردرات — مش بيدير المستخدمين ولا الفواتير" },
  { key: "viewer", label: "مشاهد", hint: "بيقرا بس — مابيغيّرش حاجة" },
];

const ROLE_LABEL = new Map(TEAM_ROLES.map((role) => [role.key, role.label]));

export function TeamInvites({ workspaceId }: { workspaceId: string }) {
  const [members, setMembers] = useState<Member[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [email, setEmail] = useState("");
  // الحقل مايتعلّمش قبل ما المستخدم يلمسه أو يحاول يبعت: خطأ على التحميل بيقول له إنه غلط وهو ماعملش حاجة.
  const [attempted, setAttempted] = useState(false);
  const emailRef = useRef<HTMLInputElement | null>(null);
  const [teamRole, setTeamRole] = useState("viewer");
  const { role: myRole, canManage, loading: roleLoading, message: roleMessage } = useTeamRole(workspaceId);
  // السيلكت بيعرض الأدوار اللي السيرفر هيقبلها فعلًا: المحرر مايشوفش «مالك»، لأن اختياره كان بيرجع
  // صفر تغيير بلا كلمة — والزرار اللي بيدوس ومفيش حاجة بتحصل بيخلّي المستخدم يمشي فاكر النظام بايظ.
  const offeredRoles = TEAM_ROLES.filter((item) => grantableRoles(myRole).includes(item.key as never));
  const roleWhy = roleMessage ?? "الدور بتاعك مش بيسمح بدعوة حد";
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  // أي دعوة اتنسخ لينكها — التأكيد بيظهر جنب الزرار نفسه، مش في أول القسم بعيد عن عين المستخدم.
  const [copiedInviteId, setCopiedInviteId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!workspaceId) return;
    const sb = supabase();
    const [memberRows, inviteRows] = await Promise.all([
      sb.rpc("workspace_members", { p_workspace: workspaceId }),
      sb.from("workspace_invites").select("id,email,role,status,token,expires_at").eq("workspace_id", workspaceId).eq("status", "pending").order("created_at", { ascending: false }),
    ]);
    if (memberRows.error) setError(humanError(memberRows.error));
    setMembers((memberRows.data ?? []) as Member[]);
    setInvites((inviteRows.data ?? []) as Invite[]);
  }, [workspaceId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function invite() {
    if (!workspaceId) return;
    setError(null);
    setNote(null);
    setBusy(true);
    try {
      // The address is checked before a row exists: `abc` used to become «اتعملت دعوة لـ abc», a row nobody
      // can accept, and her own address became an invitation to a seat she already had.
      const { data: session } = await supabase().auth.getSession();
      const check = checkInvite(email, {
        selfEmail: session.session?.user.email ?? null,
        members,
        pending: invites,
      });
      if (!check.ok) {
        setError(check.message);
        return;
      }
      // التحقق من الدور قبل الكتابة، بنفس القاعدة اللي السيرفر بينادي عليها.
      const grant = canGrantRole(myRole, teamRole as never);
      if (!grant.ok) {
        setError(grant.message);
        return;
      }
      // `.select("id")` because a write that returns no row did not happen: row-level security refuses by
      // matching nothing and answering no error, so `if (!error)` was a save that reported success.
      const { data: inserted, error: insertError } = await supabase()
        .from("workspace_invites")
        .insert({
          workspace_id: workspaceId,
          email: check.email,
          // The one role column the database has (`member_role`: owner · editor · viewer).
          role: teamRole,
          invited_by: session.session?.user.id ?? null,
        })
        .select("id");
      if (insertError) {
        const duplicate = /duplicate key|unique/i.test(insertError.message);
        // A constraint name is not a sentence for a merchant. Each refusal that can happen here has a
        // reason she can act on, and anything else is reported as it came with the label it belongs to.
        const message = duplicate
          ? "فيه دعوة مفتوحة لنفس الإيميل — استعملي اللينك اللي تحت أو الغيها الأول."
          : /row-level security|permission denied/i.test(insertError.message)
              ? "مش من حقك تدعي حد على مساحة العمل دي."
              : `الدعوة ماتعملتش: ${humanError(insertError)}`;
        setError(message);
        return;
      }
      if (!((inserted ?? []) as unknown[]).length) {
        const grant = canGrantRole(myRole, teamRole as never);
        setError(
          grant.ok
            ? "الدعوة ماتعملتش — مفيش صف رجع من القاعدة. إما مفيش صلاحية دعوة على المساحة دي، أو الإيميل مرفوض."
            : grant.message,
        );
        return;
      }
      setNote(`اتعملت دعوة لـ ${check.email} — هتفضل في «دعوات معلّقة» لحد ما تقبل.`);
      setEmail("");
      await load();
    } catch (thrown) {
      // الشبكة المقطوعة بترمي قبل ما الرد يرجع، ومن غير `catch` الزر كان بيسكت تمامًا: المستخدم داس
      // «اعملي دعوة» والدعوة ماتعملتش ومفيش كلمة.
      setError(`الدعوة ماتعملتش — ${humanWriteError(thrown, "جرّب تاني.")}`);
    } finally {
      setBusy(false);
    }
  }

  async function revoke(id: string) {
    setBusy(true);
    setError(null);
    try {
      // A delete that matched no row is not a delete. The write is asked for its rows back, and an empty
      // answer is reported as a failure — the button used to say 200 over nothing changed.
      const { data: revokedRows, error: revokeError } = await supabase()
        .from("workspace_invites")
        .update({ status: "revoked" })
        .eq("id", id)
        .eq("status", "pending")
        .select("id");
      if (revokeError) {
        setError(`الدعوة ماتلغتش — ${humanWriteError(revokeError, "جرّب تاني.")}`);
        return;
      }
      if ((revokedRows ?? []).length === 0) {
        setError("الدعوة ماتلغتش — يمكن تكون اتلغت قبل كده أو مش من حقك تلغيها.");
        return;
      }
      await load();
    } catch (thrown) {
      setError(`الدعوة ماتلغتش — ${humanWriteError(thrown, "جرّب تاني.")}`);
    } finally {
      setBusy(false);
    }
  }

  async function copy(token: string) {
    const link = `${window.location.origin}/join/${token}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopiedInviteId(token);
      setNote(`اتنسخ: ${link}`);
    } catch {
      // المتصفح رفض النسخ: اللينك بيتعرض عشان المستخدم ينسخه بإيده، والصف بيقول كده.
      setCopiedInviteId(null);
      setNote(link);
    }
  }

  const inviteState = inviteButtonState({ email, busy, roleLoading, canManage, roleWhy, attempted });

  return (
    <section className="panel">
      <h2 className="mb-1">الفريق</h2>
      <p className="mb-3 text-xs text-muted">
        {/* الأدوار بأسمائها اللي في القايمة فعلًا. «مدير» و«أوبريدر» كلمات مفيش عمود بيحملها،
            ونص بيوصف أدوار مش موجودة بيخلي التاجر يدوّر على حاجة مش هناك. */}
        الأدوار: <strong>مالك</strong> بيدير الحساب كله، و<strong>محرر</strong> بيحدّث الأوردرات والمنتجات،
        و<strong>مشاهد</strong> بيقرا ومابيغيّرش. الدعوة بتشتغل بس للإيميل اللي اتبعتت له.
      </p>
      {error && <p role="alert" className="mb-2 text-xs" style={{ color: "var(--destructive)" }}>{error}</p>}
      {note && <p className="mb-2 text-xs text-muted">{note}</p>}

      <div className="invite-form">
        <label className="text-xs">إيميل العضو
          <input
            ref={emailRef}
            className="field-input mt-1"
            dir="ltr"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
            // الحقل هو السبب في قفل الزرار، فلازم يقول إنه هو — بس بعد محاولة إرسال، مش على التحميل.
            aria-invalid={attempted && !email.trim() ? true : undefined}
            aria-describedby={attempted && !email.trim() ? "invite-email-why" : undefined}
          />
        </label>
        <label className="text-xs">الدور
          <select className="field-input mt-1" value={teamRole} onChange={(e) => setTeamRole(e.target.value)}>
            {(offeredRoles.length ? offeredRoles : TEAM_ROLES.filter((role) => role.key !== "owner")).map((role) => <option key={role.key} value={role.key}>{role.label}</option>)}
          </select>
        </label>
        <button
          className="btn btn-primary"
          disabled={inviteState.disabled}
          aria-describedby={inviteState.why ? "invite-email-why" : undefined}
          title={canManage ? undefined : roleWhy}
          onClick={() => {
            // الزرار مقفول والإيميل فاضي: مفيش نداء أصلاً. المحاولة نفسها بتعلّم الحقل وتنقل الفوكس
            // له، عشان اللي داس يعرف هو المفروض يعمل إيه.
            if (!email.trim()) {
              setAttempted(true);
              requestAnimationFrame(() => emailRef.current?.focus());
              return;
            }
            void invite();
          }}
        >
          اعملي دعوة
        </button>
      </div>
      <p className="mt-1 text-xs text-muted">{TEAM_ROLES.find((role) => role.key === teamRole)?.hint}</p>
      {/* السبب الثابت: بيظهر طول ما الزرار مقفول، من غير ما حد يدوس. التحقق الأحمر بعد المحاولة تحته. */}
      {inviteState.why ? (
        <p id="invite-email-why" className="mt-1 text-xs text-muted">
          {inviteState.why}
        </p>
      ) : null}
      {inviteState.error ? (
        <p className="mt-1 text-xs" role="alert" style={{ color: "var(--destructive)" }}>
          {inviteState.error}
        </p>
      ) : null}

      <h3 className="mt-4 mb-2 text-xs font-semibold">دعوات معلّقة ({invites.length})</h3>
      {invites.length === 0 ? (
        <p className="text-xs text-muted">مفيش دعوات مفتوحة.</p>
      ) : (
        <ul style={{ display: "grid", gap: 6, margin: 0, paddingInlineStart: 0, listStyle: "none" }}>
          {invites.map((inviteRow) => (
            <li key={inviteRow.id} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }} className="text-xs">
              <span dir="ltr">{inviteRow.email}</span>
              <span className="text-muted">· {ROLE_LABEL.get(inviteRow.role) ?? inviteRow.role}</span>
              <span className="text-muted">· لحد {new Date(inviteRow.expires_at).toLocaleDateString("ar-EG-u-nu-latn")}</span>
              <button className="btn btn-quiet" style={{ fontSize: 12 }} onClick={() => void copy(inviteRow.token)}>
                {copiedInviteId === inviteRow.token ? "اتنسخ ✓" : "انسخي اللينك"}
              </button>
              <button className="btn btn-quiet" style={{ fontSize: 12 }} disabled={busy} onClick={() => void revoke(inviteRow.id)}>الغي</button>
            </li>
          ))}
        </ul>
      )}

      <h3 className="mt-4 mb-2 text-xs font-semibold">الأعضاء ({members.length})</h3>
      <ul style={{ display: "grid", gap: 6, margin: 0, paddingInlineStart: 0, listStyle: "none" }}>
        {members.map((member) => (
          <li key={member.user_id} className="text-xs" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <span dir="ltr">{member.email}</span>
            <span className="text-muted">· {ROLE_LABEL.get(member.role) ?? member.role}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
