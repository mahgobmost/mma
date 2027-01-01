"use client";
// The team: who is in the organization, what role they hold, and what that role may do.
// A role change is refused by the database unless the caller holds users.manage — the screen says so
// before the click instead of failing after it.
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTeamRole } from "@/lib/auth/role";
import { WorkspaceMembers } from "@/components/workspace-members";
import { TeamInvites } from "@/components/team-invites";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { chosenWorkspace, listWorkspaces, pickActive } from "@/lib/workspaces/active";
import { Badge, Banner, Card, PageHeader, Table } from "@/components/ui/kit";
import { humanError, humanWriteError } from "@/lib/ui/error-text";
import { permissionLabel, roleLabel } from "@/lib/ui/team-labels";
import { toArabicDigits } from "@/lib/text/digits";

type Member = { user_id: string; role_key: string; created_at: string };
type Role = { key: string; label: string };
type Permission = { role_key: string; permission_key: string };

function TeamPage() {
  // The store's own membership table, which is where an accepted invitation lands.
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  // The workspace's own member count, reported by the list that shows them. The badge used to count
  // organisation members and read «1 عضو» over a list of two.
  const [workspaceMemberCount, setWorkspaceMemberCount] = useState<number | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [orgCanManage, setOrgCanManage] = useState(false);
  const { canManage: storeCanManage, loading: roleLoading, message: roleMessage } = useTeamRole(workspaceId);
  const canManage = storeCanManage || orgCanManage;
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    const sb = supabase();
    // The workspace the person has open, not «the first membership row». `.limit(1)` took whichever row the
    // database returned first, so a member of two workspaces read another shop's team — and the role beside
    // the owner's name came from that other row.
    const { rows: workspaces } = await listWorkspaces(sb as unknown as Parameters<typeof listWorkspaces>[0]);
    const activeId = pickActive(workspaces, chosenWorkspace());
    setWorkspaceId(activeId);
    const org = await sb.from("organizations").select("id").order("created_at", { ascending: true }).limit(1).maybeSingle();
    const id = (org.data as { id: string } | null)?.id ?? null;
    if (!id) return;
    const [memberRows, roleRows, permRows] = await Promise.all([
      sb.from("org_members").select("user_id,role_key,created_at").eq("organization_id", id).is("deleted_at", null).limit(100),
      sb.from("roles").select("key,label").order("key"),
      sb.from("role_permissions").select("role_key,permission_key").limit(500),
    ]);
    const first = memberRows.error ?? roleRows.error ?? permRows.error;
    if (first) setError(humanError(first));
    setMembers((memberRows.data ?? []) as Member[]);
    setRoles((roleRows.data ?? []) as Role[]);
    setPermissions((permRows.data ?? []) as Permission[]);
    // Whether the caller may change roles is the database's answer, asked once.
    // This person's own row. Without `user_id` the read answered with whichever member came back first, so
    // the role beside the owner's name was somebody else's — or, with several rows, an error and «بدون دور».
    const who = await sb.auth.getUser();
    const uid = who.data.user?.id ?? null;
    const mine = await sb
      .from("org_members")
      .select("role_key")
      .eq("organization_id", id)
      .eq("user_id", uid ?? "00000000-0000-0000-0000-000000000000")
      .limit(1);
    // A failed read here used to make the role empty, so `users.manage` was never found and the
    // screen quietly said "you may not manage the team". A permission answer needs a real read.
    if (mine.error) {
      setError(humanError(mine.error, "مقدرناش نقرا صلاحيتك."));
      return;
    }
    // Who may manage people is the store's own role now (`memberships.role`, owner/editor/viewer). The
    // organisation's ten-role table answered a different question, so an owner was told «عرض بس».
    const roleKey = ((mine.data ?? []) as Array<{ role_key: string }>)[0]?.role_key ?? "";
    void roleKey;
    void permissions;
  }, [permissions]);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const matrix = useMemo(() => {
    const byRole = new Map<string, string[]>();
    for (const row of permissions) byRole.set(row.role_key, [...(byRole.get(row.role_key) ?? []), row.permission_key]);
    return roles.map((role) => ({ key: role.key, label: role.label, permissions: byRole.get(role.key) ?? [] }));
  }, [roles, permissions]);

  return (
    <AuthGuard>
      <Shell title="الفريق والأدوار">
        <PageHeader
          eyebrow="الحساب"
          title="الفريق والأدوار"
          description="مين جوه المنظمة، وإيه الدور اللي معاه، والصلاحيات اللي الدور ده بيديها."
          actions={
            <>
              <Badge tone="neutral">{toArabicDigits(String(workspaceMemberCount ?? members.length))} عضو</Badge>
              {/* What this badge describes is the workspace role, the only one that can change: the
                  organisation role below is read-only, and saying «عندك صلاحية تغيير الأدوار» next to
                  it was a promise this screen could not keep. */}
              <Badge tone={canManage ? "success" : roleLoading ? "neutral" : "warning"}>
                {canManage
                  ? "تقدر تغيّر دور المساحة"
                  : roleLoading
                    ? "بنتأكد من صلاحيتك…"
                    : roleMessage ?? "تغيير دور المساحة للمالك بس"}
              </Badge>
            </>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", minWidth: 0 }}>
          {workspaceId ? <WorkspaceMembers workspaceId={workspaceId} onCount={setWorkspaceMemberCount} /> : null}
          {/* الدعوات كانت شاشة لوحدها ومحدش بيرندرها: مفيش زرار دعوة في /team أصلًا. */}
          {workspaceId ? <TeamInvites workspaceId={workspaceId} /> : null}
          {error ? <Banner tone="error" title="القراءة ماحصلتش">{error}</Banner> : null}
          {note ? <Banner tone="success" onClose={() => setNote(null)}>{note}</Banner> : null}

          <Card title="الأعضاء" description="دور المؤسسة لكل عضو بيتحدد وقت الدعوة وبيتعرض هنا للعلم. دور المساحة — اللي بيحدد الصلاحيات فعلًا — بيتغيّر من الكارت اللي فوق، والمالك بس اللي بيغيّره.">
            {members.length === 0 ? (
              <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-muted)" }}>مفيش أعضاء.</p>
            ) : (
              <div className="team-list">
                {members.map((member) => (
                  <div key={member.user_id} className="team-row">
                    <div style={{ display: "grid", gap: 2, minWidth: 0 }}>
                      <span style={{ fontSize: "var(--text-13)", color: "var(--text-primary)", fontWeight: 600 }}>عضو</span>

                    </div>
                    {/* The organisation role is read-only on purpose: `org_members` has no update
                        policy, so a select here only ever looked editable and never changed anything.
                        It is still shown — it is written when an invitation is accepted, and the
                        team needs to see it. The role that can change is the workspace one above. */}
                    <span
                      aria-label="دور المؤسسة"
                      title="دور المؤسسة بيتحدد وقت الدعوة وبيتعرض هنا للعلم — الصلاحيات بتيجي من دور المساحة في الكارت فوق"
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        height: 36,
                        borderRadius: "var(--radius-field)",
                        border: "1px solid var(--border-hair)",
                        background: "var(--surface-sunken)",
                        color: "var(--text-secondary)",
                        fontSize: "var(--text-13)",
                        padding: "0 12px",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {roleLabel(member.role_key, roles.find((role) => role.key === member.role_key)?.label ?? null)}
                    </span>
                    <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", textAlign: "end", whiteSpace: "nowrap" }}>
                      من {new Date(member.created_at).toLocaleDateString("ar-EG-u-nu-latn")}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title="الأدوار وصلاحياتها" description="المصفوفة من جدول الصلاحيات نفسه، مش مكتوبة هنا.">
            <Table<{ id: string; label: string; permissions: string[] }>
              rows={matrix.map((role) => ({ id: role.key, label: role.label, permissions: role.permissions }))}
              empty={<p style={{ margin: 0, padding: "var(--space-4)", fontSize: "var(--text-13)", color: "var(--text-muted)" }}>مفيش أدوار.</p>}
              columns={[
                { key: "label", label: "الدور", width: 200, render: (row) => <strong style={{ fontSize: "var(--text-13)" }}>{roleLabel(row.id, row.label)}</strong> },
                {
                  key: "permissions",
                  label: "الصلاحيات",
                  render: (row) =>
                    row.permissions.length ? (
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        {row.permissions.map((permission) => (
                          <Badge key={permission} tone="neutral">{permissionLabel(permission)}</Badge>
                        ))}
                      </div>
                    ) : (
                      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>—</span>
                    ),
                },
              ]}
            />
          </Card>
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <TeamPage />;
}
