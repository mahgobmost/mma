"use client";
// The team: who is in the organization, what role they hold, and what that role may do.
// A role change is refused by the database unless the caller holds users.manage — the screen says so
// before the click instead of failing after it.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { Card, DataTable } from "@/components/ui";

type Member = { user_id: string; role_key: string; created_at: string };
type Role = { key: string; label: string };
type Permission = { role_key: string; permission_key: string };

function TeamPage() {
  const [orgId, setOrgId] = useState<string | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    const sb = supabase();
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
    if (first) setError(first.message);
    setMembers((memberRows.data ?? []) as Member[]);
    setRoles((roleRows.data ?? []) as Role[]);
    setPermissions((permRows.data ?? []) as Permission[]);
    // Whether the caller may change roles is the database's answer, asked once.
    const mine = await sb.from("org_members").select("role_key").eq("organization_id", id).maybeSingle();
    // A failed read here used to make the role empty, so `users.manage` was never found and the
    // screen quietly said "you may not manage the team". A permission answer needs a real read.
    if (mine.error) {
      setError(`مقدرناش نقرا صلاحيتك: ${mine.error.message}`);
      return;
    }
    const roleKey = (mine.data as { role_key: string } | null)?.role_key ?? "";
    setCanManage(permissions.some((p) => p.role_key === roleKey && p.permission_key === "users.manage"));
  }, [permissions]);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setRole = async (member: Member, roleKey: string) => {
    if (!orgId || !canManage) {
      setNote("تغيير الأدوار محتاج صلاحية إدارة المستخدمين.");
      return;
    }
    const sb = supabase();
    const write = await sb.from("org_members").update({ role_key: roleKey }).eq("organization_id", orgId).eq("user_id", member.user_id);
    if (write.error) setError(write.error.message);
    else {
      setNote("الدور اتغيّر.");
      void load();
    }
  };

  const matrix = useMemo(() => {
    const byRole = new Map<string, string[]>();
    for (const row of permissions) byRole.set(row.role_key, [...(byRole.get(row.role_key) ?? []), row.permission_key]);
    return roles.map((role) => ({ key: role.key, label: role.label, permissions: byRole.get(role.key) ?? [] }));
  }, [roles, permissions]);

  return (
    <AuthGuard>
      <Shell title="الفريق والأدوار">
        {error && <p className="text-sm" style={{ color: "var(--destructive)" }}>{error}</p>}
        {note && <p className="text-sm" style={{ color: "var(--ok, #0a7)" }}>{note}</p>}

        <Card title="الأعضاء" note={canManage ? "عندك صلاحية تغيير الأدوار." : "عرض بس — تغيير الأدوار محتاج صلاحية إدارة المستخدمين."}>
          <DataTable
            rows={members as unknown as Record<string, unknown>[]}
            rowKey={(row) => String(row.user_id)}
            empty="مفيش أعضاء."
            columns={[
              { key: "user_id", title: "العضو" },
              {
                key: "role_key",
                title: "الدور",
                render: (row) => (
                  <select className="field-input" value={String(row.role_key)} disabled={!canManage} onChange={(e) => void setRole(row as unknown as Member, e.target.value)}>
                    {roles.map((role) => (
                      <option key={role.key} value={role.key}>{role.label}</option>
                    ))}
                  </select>
                ),
              },
              { key: "created_at", title: "من", render: (row) => new Date(String(row.created_at)).toLocaleDateString("ar-EG") },
            ]}
          />
        </Card>

        <div style={{ height: 12 }} />

        <Card title="الأدوار وصلاحياتها" note="المصفوفة من جدول الصلاحيات نفسه، مش مكتوبة هنا.">
          <DataTable
            rows={matrix as unknown as Record<string, unknown>[]}
            rowKey={(row) => String(row.key)}
            empty="مفيش أدوار."
            columns={[
              { key: "label", title: "الدور" },
              { key: "permissions", title: "الصلاحيات", render: (row) => (Array.isArray(row.permissions) ? (row.permissions as string[]).join(" · ") : "—") },
            ]}
          />
        </Card>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <TeamPage />;
}
