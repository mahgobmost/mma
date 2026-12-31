"use client";
// The way in when a screen needs a project and the link has none.
//
// These screens are opened from the rail, and the rail carries no `?id=`. The old answer was a
// technical line («اللينك ناقص — لازم يكون فيه ?id=<المشروع>»), which is a dead end for the merchant
// and reads like a bug. Here the projects are listed by the name she gave them, and picking one is
// the same screen with the id on it.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { Button, Card, EmptyState } from "@/components/ui/kit";
import { readActiveProject, writeActiveProject } from "@/lib/projects/active";
import { humanError } from "@/lib/ui/error-text";

type ProjectRow = { id: string; product_name: string; website: string | null };

export function ProjectPicker({
  basePath,
  title = "اختاري المشروع",
  description = "الشاشة دي بتشتغل على مشروع واحد: المنتج اللي بتسوّقي له.",
}: {
  basePath: string;
  title?: string;
  description?: string;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<ProjectRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const sb = supabase();
      const { id: workspaceId, error: wsError } = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
      if (!alive) return;
      if (wsError || !workspaceId) {
        setError(wsError ?? "مفيش مساحة عمل مرتبطة بحسابك.");
        setRows([]);
        return;
      }
      const read = await sb.from("projects").select("id,product_name,website").eq("workspace_id", workspaceId).is("deleted_at", null).order("created_at", { ascending: false });
      if (!alive) return;
      if (read.error) setError(humanError(read.error));
      const list = (read.data ?? []) as ProjectRow[];
      setRows(list);
      // One project is not a choice. Asking a merchant to pick from a list of one is a click that
      // teaches her nothing, and the rail link never carried an id to begin with.
      // `list[0]` is `T | undefined` under `noUncheckedIndexedAccess`: the length check is the guard,
      // and the optional access makes that visible to the compiler instead of trusting the index.
      const only = list.length === 1 ? list[0] : undefined;
      if (only) {
        writeActiveProject(only.id);
        // A full navigation, not `router.replace`.
        //
        // These screens read `?id=` once, when they mount — the same read that works when the link is
        // pasted. A client-side replace keeps the component mounted, so the effect never runs again and the
        // screen says «اختاري المشروع» while the address bar already names it: the promise was kept in the
        // URL and broken on the screen. This reloads the screen the way the link does.
        window.location.replace(`${basePath}${basePath.includes("?") ? "&" : "?"}id=${only.id}`);
        return;
      }
      // Several projects, but one was chosen before: open that one instead of asking again on every
      // screen. A project that no longer exists falls through to the list.
      const remembered = readActiveProject();
      if (remembered && list.some((row) => row.id === remembered)) {
        window.location.replace(`${basePath}${basePath.includes("?") ? "&" : "?"}id=${remembered}`);
      }
    })();
    return () => { alive = false; };
  }, [basePath, router]);

  return (
    <Card title={title} description={description}>
      {error && (
        <p style={{ margin: "0 0 10px", fontSize: "var(--text-13)", color: "var(--destructive)" }}>{error}</p>
      )}
      {rows === null && <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-muted)" }}>بيقرا المشاريع…</p>}
      {rows !== null && rows.length === 0 && !error && (
        <EmptyState
          art="generic"
          title="مفيش مشروع لسه"
          description="الشاشات دي بتشتغل على مشروع. اعملي أول مشروع وبعدها ارجعي هنا."
          action={<Button onClick={() => router.push("/projects/new")}>اعملي أول مشروع</Button>}
        />
      )}
      {rows !== null && rows.length > 0 && (
        <div style={{ display: "grid", gap: 8 }}>
          {rows.map((row) => (
            <button
              key={row.id}
              type="button"
              onClick={() => window.location.assign(`${basePath}?id=${row.id}`)}
              style={{
                display: "flex",
                gap: 10,
                alignItems: "baseline",
                justifyContent: "space-between",
                textAlign: "start",
                background: "var(--surface-card)",
                border: "1px solid var(--border-hair)",
                borderRadius: "var(--radius-field)",
                padding: "11px 14px",
                minWidth: 0,
                cursor: "pointer",
                fontFamily: "var(--font-body)",
              }}
            >
              <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>{row.product_name}</strong>
              {row.website ? <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>{row.website}</span> : null}
            </button>
          ))}
        </div>
      )}
    </Card>
  );
}
