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
import { Badge, Banner, Card, PageHeader, Table } from "@/components/ui/kit";
import { humanError, humanWriteError } from "@/lib/ui/error-text";

type Member = { user_id: string; role_key: string; created_at: string };
type Role = { key: string; label: string };
type Permission = { role_key: string; permission_key: string };

function TeamPage() {
  const [orgId, setOrgId] = useState<string | null>(null);
  // The store's own membership table, which is where an accepted invitation lands.
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [orgCanManage, setOrgCanManage] = useState(false);
  const { canManage: storeCanManage } = useTeamRole(workspaceId);
  const canManage = storeCanManage || orgCanManage;
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    const sb = supabase();
    const member = await sb.from("memberships").select("workspace_id").is("deleted_at", null).limit(1).maybeSingle();
    setWorkspaceId((member.data as { workspace_id?: string } | null)?.workspace_id ?? null);
    const org = await sb.from("organizations").select("id").order("created_at", { ascending: true }).limit(1).maybeSingle();
    const id = (org.data as { id: string } | null)?.id ?? null;
    setOrgId(id);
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
    const mine = await sb.from("org_members").select("role_key").eq("organization_id", id).maybeSingle();
    // A failed read here used to make the role empty, so `users.manage` was never found and the
    // screen quietly said "you may not manage the team". A permission answer needs a real read.
    if (mine.error) {
      setError(humanError(mine.error, "مقدرناش نقرا صلاحيتك."));
      return;
    }
    // Who may manage people is the store's own role now (`memberships.role`, owner/editor/viewer). The
    // organisation's ten-role table answered a different question, so an owner was told «عرض بس».
    const roleKey = (mine.data as { role_key: string } | null)?.role_key ?? "";
    void roleKey;
    void permissions;
  }, [permissions]);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The role is written to `memberships`, the one table the database lets an owner update
  // (`mem_update`). `org_members.role_key` has no update policy at all, so the old write matched zero
  // rows and the screen said «الدور اتغيّر» about nothing — a lie the reload then undid.
  const setRole = async (member: Member, roleKey: string) => {
    if (!workspaceId || !canManage) {
      setNote("تغيير الأدوار محتاج صلاحية المالك على المساحة.");
      return;
    }
    const sb = supabase();
    const write = await sb
      .from("memberships")
      .update({ role: roleKey })
      .eq("workspace_id", workspaceId)
      .eq("user_id", member.user_id)
      .select("user_id");
    if (write.error) {
      setError(humanWriteError(write.error));
      return;
    }
    if ((write.data ?? []).length === 0) {
      setError("الدور ماتغيّرش — الداتابيز رفضت التعديل. تغيير الأدوار للمالك بس.");
      return;
    }
    setNote("الدور اتغيّر.");
    void load();
  };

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
              <Badge tone="neutral">{members.length} عضو</Badge>
              <Badge tone={canManage ? "success" : "warning"}>
                {canManage ? "عندك صلاحية تغيير الأدوار" : "الدور بتاعك مش بيسمح بتغيير الأدوار"}
              </Badge>
            </>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", minWidth: 0 }}>
          {workspaceId ? <WorkspaceMembers workspaceId={workspaceId} /> : null}
          {/* الدعوات كانت شاشة لوحدها ومحدش بيرندرها: مفيش زرار دعوة في /team أصلًا. */}
          {workspaceId ? <TeamInvites workspaceId={workspaceId} /> : null}
          {error ? <Banner tone="error" title="القراءة ماحصلتش">{error}</Banner> : null}
          {note ? <Banner tone="success" onClose={() => setNote(null)}>{note}</Banner> : null}

          <Card title="الأعضاء" description="كل عضو ودوره في المنظمة.">
            {members.length === 0 ? (
              <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-muted)" }}>مفيش أعضاء.</p>
            ) : (
              <div className="team-list">
                {members.map((member) => (
                  <div key={member.user_id} className="team-row">
                    <div style={{ display: "grid", gap: 2, minWidth: 0 }}>
                      <span style={{ fontSize: "var(--text-13)", color: "var(--text-primary)", fontWeight: 600 }}>عضو</span>

                    </div>
                    <select
                      value={member.role_key}
                      disabled={!canManage}
                      onChange={(event) => void setRole(member, event.target.value)}
                      aria-label="الدور"
                      style={{
                        width: "100%",
                        height: 36,
                        borderRadius: "var(--radius-field)",
                        border: "1px solid var(--border-default)",
                        background: canManage ? "var(--surface-card)" : "var(--surface-sunken)",
                        color: canManage ? "var(--text-primary)" : "var(--text-muted)",
                        fontSize: "var(--text-13)",
                        fontFamily: "inherit",
                        padding: "0 10px",
                        cursor: canManage ? "pointer" : "not-allowed",
                      }}
                    >
                      {roles.map((role) => (
                        <option key={role.key} value={role.key}>{role.label}</option>
                      ))}
                    </select>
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
                { key: "label", label: "الدور", width: 200, render: (row) => <strong style={{ fontSize: "var(--text-13)" }}>{row.label}</strong> },
                {
                  key: "permissions",
                  label: "الصلاحيات",
                  render: (row) =>
                    row.permissions.length ? (
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        {row.permissions.map((permission) => (
                          <Badge key={permission} tone="neutral">{permission}</Badge>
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
