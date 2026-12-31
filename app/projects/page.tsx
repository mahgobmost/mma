"use client";
// The projects list: the thing every other screen needs an id from. Before this page existed there
// was no way to make a project at all, so a new account could sign up and then go nowhere.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { Badge, Banner, Button, Card, EmptyState, PageHeader, Skeleton } from "@/components/ui/kit";
import { toArabicDigits } from "@/lib/text/digits";
import { humanError } from "@/lib/ui/error-text";

type Project = { id: string; product_name: string; country: string | null; website: string | null; created_at: string };

const linkSkin = {
  display: "inline-flex",
  alignItems: "center",
  minHeight: 32,
  padding: "6px 12px",
  borderRadius: "var(--radius-field)",
  border: "1px solid var(--border-default)",
  background: "var(--surface-card)",
  color: "var(--text-primary)",
  fontSize: "var(--text-13)",
  fontWeight: 600,
  textDecoration: "none",
  whiteSpace: "nowrap",
} as const;

function ProjectsPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setProjects(null);
    setError(null);
    const sb = supabase();
    const { id: workspaceId, error: wsError } = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
    if (wsError || !workspaceId) {
      setError(wsError ?? "مفيش مساحة عمل مرتبطة بحسابك.");
      setProjects([]);
      return;
    }
    const { data, error: readError } = await sb
      .from("projects")
      .select("id,product_name,country,website,created_at")
      .eq("workspace_id", workspaceId)
      .is("deleted_at", null)
      .order("created_at", { ascending: false });
    if (readError) setError(humanError(readError));
    else setProjects((data ?? []) as Project[]);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <AuthGuard>
      <Shell title="المشاريع">
        <PageHeader
          eyebrow="البراند"
          title="المشاريع"
          description="المشروع هو المنتج اللي بتسوّقي له: اسمه وبلده ورابط متجره. البراند برين واللاندنج والأوردرات كلهم بيتعلّقوا بيه، وكل شاشة تانية بتشتغل على مشروع."
          actions={
            <>
              {projects && projects.length ? <Badge tone="neutral">{toArabicDigits(String(projects.length))} مشروع</Badge> : null}
              <Button kind="secondary" onClick={() => void load()}>حدّث</Button>
              <Button onClick={() => router.push("/projects/new")}>مشروع جديد</Button>
            </>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
          {error ? <Banner tone="error" title="القراءة ماحصلتش">{error}</Banner> : null}

          {projects === null ? (
            <div style={{ display: "grid", gap: 10 }}>
              <Skeleton width="34%" height={14} />
              <Skeleton height={76} />
              <Skeleton height={76} />
            </div>
          ) : projects.length === 0 ? (
            !error ? (
              <Card>
                <EmptyState
                  art="products"
                  title="مفيش مشروع لسه"
                  description="ابدأ بواحد: اسم المنتج، البلد، ورابط متجره. البراند برين واللاندنج والأوردرات هيتبنوا عليه."
                  action={<Button onClick={() => router.push("/projects/new")}>اعمل أول مشروع</Button>}
                />
              </Card>
            ) : null
          ) : (
            projects.map((project) => (
              <Card key={project.id}>
                <div style={{ display: "flex", gap: "var(--space-3)", alignItems: "center", flexWrap: "wrap", minWidth: 0 }}>
                  <div style={{ display: "grid", gap: 4, minWidth: 0, flex: "1 1 220px" }}>
                    <strong style={{ fontSize: "var(--text-base)", color: "var(--text-primary)" }}>{project.product_name}</strong>
                    <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
                      {[project.country, project.website].filter(Boolean).join(" · ") || "من غير بلد أو لينك"}
                    </span>
                    <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
                      {`اتعمل ${new Date(project.created_at).toLocaleDateString("ar-EG-u-nu-latn")}`}
                    </span>
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <Link href={`/brand/?id=${project.id}`} style={linkSkin}>البراند برين</Link>
                    <Link href={`/landing/?id=${project.id}`} style={linkSkin}>اللاندنج</Link>
                    <Link href={`/studio/?id=${project.id}`} style={linkSkin}>الإديتور</Link>
                  </div>
                </div>
              </Card>
            ))
          )}
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <ProjectsPage />;
}
