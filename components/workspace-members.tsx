"use client";
// The people who can open this store, read from the same place an accepted invitation writes to.
//
// The team screen used to read the organisation's members while invitations were accepted into the
// workspace, so a person who joined from a link was invisible on the screen that invited her — one
// member listed, two people working. This card reads `workspace_members`, the function the invite
// screen already trusts, and it lets a manager change a role or take someone out.
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { roleLabel } from "@/lib/ui/team-labels";
import { Banner, Button, Card, Modal, Select } from "@/components/ui/kit";
import { humanError, humanWriteError } from "@/lib/ui/error-text";

/**
 * What a refused write actually means. The database guards the memberships table with two named
 * refusals; shown raw they are noise, and shown as «مش مسموح» they send the owner looking for a
 * permission they already have.
 */
function refusalText(message: string | null | undefined): string {
  const text = message ?? "";
  if (text.includes("last_owner_cannot_be_removed")) {
    return "مش ينفع تنزّل آخر مالك في المساحة — ضيف مالك تاني الأول.";
  }
  if (text.includes("membership_identity_is_immutable")) {
    return "الصف ده مش بيتغيّر بالطريقة دي — جرّب من شاشة الفريق.";
  }
  return "الداتابيز رفضت التعديل. تغيير الأدوار وإزالة الأعضاء للمالك بس.";
}

type Row = { user_id: string; email: string | null; role: string; joined_at: string | null };

/** اسم العضو في الشاشة: بريده، ولو مفيش (حسابه اتشال) أول ٨ حروف من معرّفه — مش «العضو» المبهمة. */
function memberLabel(row: { user_id: string; email: string | null }): string {
  const mail = (row.email ?? "").trim();
  if (mail) return mail;
  return `عضو بلا بريد (${row.user_id.slice(0, 8)}…)`;
}

// The three roles the database has (`member_role`). «مدير/أوبريدر» were words no column ever held.
const ROLES = [
  { value: "", label: "بدون دور محدد" },
  { value: "owner", label: "مالك — كل حاجة" },
  { value: "editor", label: "محرر — كتابة من غير إدارة" },
  { value: "viewer", label: "مشاهد — قراءة بس" },
];

export function WorkspaceMembers({ workspaceId, onCount }: { workspaceId: string; onCount?: (count: number) => void }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [me, setMe] = useState<string | null>(null);
  const [mine, setMine] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Row | null>(null);

  const load = useCallback(async () => {
    if (!workspaceId) return;
    const sb = supabase();
    const who = await sb.auth.getUser();
    const uid = who.data.user?.id ?? null;
    setMe(uid);
    const list = await sb.rpc("workspace_members", { p_workspace: workspaceId });
    if (list.error) {
      setError(humanError(list.error, "مقدرناش نقرا أعضاء المساحة."));
      return;
    }
    const people = (list.data ?? []) as Row[];
    setRows(people);
    // The count the page shows is this list's count, not another table's: the badge said «1 عضو» above a
    // list of two because it counted organisation members while the list counted the workspace's.
    onCount?.(people.length);
    setMine(people.find((row) => row.user_id === uid)?.role ?? null);
  }, [workspaceId, onCount]);

  useEffect(() => {
    void load();
  }, [load]);

  const canManage = mine === "owner";

  // A write that matched no row is not a write. Asking for the rows back is the only way to tell a
  // change from a policy quietly refusing it: without it the screen says «اتغيّر» and the row comes
  // back on the next load, which is exactly how «إزالة» was lying.
  const changeRole = async (row: Row, teamRole: string) => {
    setBusy(row.user_id);
    setError(null);
    setNote(null);
    const write = await supabase()
      .from("memberships")
      .update({ role: teamRole })
      .eq("workspace_id", workspaceId)
      .eq("user_id", row.user_id)
      .select("user_id");
    setBusy(null);
    if (write.error) {
      setError(refusalText(write.error.message) || humanWriteError(write.error));
      return;
    }
    if ((write.data ?? []).length === 0) {
      setError("الدور ماتغيّرش — الداتابيز رفضت التعديل. تغيير الأدوار للمالك بس.");
      return;
    }
    setNote(`دور ${memberLabel(row)} بقى ${ROLES.find((item) => item.value === teamRole)?.label.split(" — ")[0] ?? teamRole}.`);
    void load();
  };

  const remove = async (row: Row) => {
    setBusy(row.user_id);
    setError(null);
    setNote(null);
    const write = await supabase()
      .from("memberships")
      .update({ deleted_at: new Date().toISOString() })
      .eq("workspace_id", workspaceId)
      .eq("user_id", row.user_id)
      .select("user_id");
    setBusy(null);
    if (write.error) {
      setError(refusalText(write.error.message) || humanWriteError(write.error));
      return;
    }
    if ((write.data ?? []).length === 0) {
      // Zero rows means the database refused, not that the person is gone. The dialog stays open so
      // the refusal is read where the action was taken.
      setError("العضو ماتشالش — الحذف للمالك بس، والصف اللي شايفه لسه موجود.");
      return;
    }
    setRemoving(null);
    setNote(`${memberLabel(row)} اتشال من المساحة.`);
    void load();
  };

  return (
    <Card
      title="أعضاء مساحة العمل"
      description="الناس اللي بيدخلوا المتجر ده — من نفس الجدول اللي الدعوة بتتكتب فيه. المدير بيغيّر الدور ويشيل."
    >
      <div style={{ display: "grid", gap: 10, minWidth: 0 }}>
        {/* A refusal inside a card is still a message with a life: «مش ينفع تنزّل آخر مالك» stayed on the
            screen after the owner was made an admin, because it was a paragraph with no way to close it. */}
        {error ? <Banner tone="error" onClose={() => setError(null)}>{error}</Banner> : null}
        {note ? <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>{note}</p> : null}
        {!canManage ? (
          <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
            عرض بس — تغيير الأدوار محتاج دور «مدير» على المساحة.
          </p>
        ) : null}
        {rows.length === 0 ? (
          <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-muted)" }}>مفيش أعضاء غيرك.</p>
        ) : (
          rows.map((row) => (
            <div
              key={row.user_id}
              style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", borderTop: "1px solid var(--border-hair)", paddingTop: 10 }}
            >
              <span dir="ltr" style={{ fontSize: "var(--text-13)", color: "var(--text-primary)", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>
                {memberLabel(row)}{row.user_id === me ? " (إنت)" : ""}
              </span>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <Select
                  label=""
                  // A member whose role did not come back must not display as «مالك — كل حاجة»: the
                  // select showed its first option, which is the owner. An empty value shows «بدون دور»
                  // and the manager picks one — the screen never invents the highest permission.
                  //
                  // A stored value the list does not know (`organization_owner`, an older word) used to
                  // fall back to that empty first option too, so a member who had a role read as «بدون
                  // دور محدد». Its own value is added to the list and named, so the select always shows
                  // what the row holds.
                  value={row.role ?? ""}
                  options={
                    !row.role || ROLES.some((option) => option.value === row.role)
                      ? ROLES
                      : [...ROLES, { value: String(row.role), label: roleLabel(String(row.role)) }]
                  }
                  // مقفول بسبب مكتوب: السيلكت كان بيرجع لوحده بلا كلمة، والمستخدم بيدوس ويفتكر إنه
                  // اتغيّر. المالك بس بيغيّر، والسبب جنبه.
                  disabled={!canManage}
                  help={canManage ? undefined : "تغيير الأدوار للمالك بس — دورك مايسمحش."}
                  data-why={canManage ? undefined : "تغيير الأدوار للمالك بس — دورك مايسمحش."}
                  onChange={(value) => {
                    if (!canManage) {
                      setError("مش من حقك تغيّر الأدوار — تغيير دور أي حد في المساحة للمالك بس.");
                      return;
                    }
                    void changeRole(row, value);
                  }}
                />
                {canManage && row.user_id !== me ? (
                  <Button kind="destructive" size="sm" loading={busy === row.user_id} onClick={() => setRemoving(row)}>
                    إزالة
                  </Button>
                ) : null}
              </div>
            </div>
          ))
        )}
      </div>

      <Modal
        open={removing !== null}
        title="إزالة عضو"
        onClose={() => setRemoving(null)}
        footer={
          <>
            <Button kind="secondary" onClick={() => setRemoving(null)}>إلغاء</Button>
            <Button kind="destructive" onClick={() => { if (removing) void remove(removing); }}>أيوه، شيله</Button>
          </>
        }
      >
        <p style={{ margin: 0, fontSize: "var(--text-13)", lineHeight: 1.9 }}>
          {`${removing?.email ?? "العضو"} مش هيقدر يفتح المتجر تاني. أوردراته وسجله بيفضلوا زي ما هم.`}
        </p>
      </Modal>
    </Card>
  );
}
