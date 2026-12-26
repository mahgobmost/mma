"use client";
// The projects list: the thing every other screen needs an id from. Before this page existed there
// was no way to make a project at all, so a new account could sign up and then go nowhere.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { activeWorkspaceId } from "@/lib/workspaces/active";

type Project = { id: string; product_name: string; country: string | null; website: string | null; created_at: string };

function ProjectsPage() {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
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
    if (readError) setError(readError.message);
    else setProjects((data ?? []) as Project[]);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <AuthGuard>
      <Shell title="المشاريع">
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
          <p className="text-xs text-muted" style={{ margin: 0 }}>كل شاشة في المنتج بتشتغل على مشروع. ابدأ بواحد.</p>
          <Link href="/projects/new" className="btn" style={{ marginInlineStart: "auto", fontSize: 13 }}>مشروع جديد</Link>
        </div>

        {error && <p className="text-sm" style={{ color: "var(--destructive)" }}>{error}</p>}
        {projects === null && <p className="text-sm text-muted">بيقرا المشاريع…</p>}

        {projects !== null && projects.length === 0 && !error && (
          <div className="card" style={{ padding: 16 }}>
            <p style={{ margin: "0 0 8px", fontWeight: 700 }}>مفيش مشروع لسه.</p>
            <p className="text-xs text-muted" style={{ margin: "0 0 12px" }}>
              المشروع هو المنتج اللي بتسوّقي له: اسمه، بلده، ورابط متجره. البراند برين واللاندنج والأوردرات كلهم بيتعلّقوا بيه.
            </p>
            <Link href="/projects/new" className="btn">اعمل أول مشروع</Link>
          </div>
        )}

        {projects !== null && projects.length > 0 && (
          <div style={{ display: "grid", gap: 10 }}>
            {projects.map((project) => (
              <div key={project.id} className="card" style={{ padding: 14, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                <div style={{ minWidth: 180 }}>
                  <strong style={{ fontSize: 15 }}>{project.product_name}</strong>
                  <div className="text-xs text-muted">
                    {[project.country, project.website].filter(Boolean).join(" · ") || "من غير بلد أو لينك"}
                  </div>
                </div>
                <span className="text-xs text-muted" style={{ marginInlineStart: "auto" }}>
                  {new Date(project.created_at).toLocaleString("ar-EG", { dateStyle: "short" })}
                </span>
                <Link href={`/brand/?id=${project.id}`} className="btn btn-quiet" style={{ fontSize: 12 }}>البراند برين</Link>
                <Link href={`/landing/?id=${project.id}`} className="btn btn-quiet" style={{ fontSize: 12 }}>اللاندنج</Link>
                <Link href={`/studio/?id=${project.id}`} className="btn btn-quiet" style={{ fontSize: 12 }}>الإديتور</Link>
              </div>
            ))}
          </div>
        )}
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <ProjectsPage />;
}
