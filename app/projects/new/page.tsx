"use client";
// A new project, from the four things a merchant knows before anything else: the product, the
// country, the store link and the brand name. The project table needs a client row, so the brand
// name becomes one — created once, reused after that.
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { activeWorkspaceId } from "@/lib/workspaces/active";

type Draft = { product: string; country: string; website: string; brand: string };

const EMPTY: Draft = { product: "", country: "مصر", website: "", brand: "" };

function NewProjectPage() {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof Draft, string>>>({});
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  function check(): boolean {
    const next: Partial<Record<keyof Draft, string>> = {};
    if (draft.product.trim().length < 2) next.product = "اكتب اسم المنتج";
    if (draft.country.trim().length < 2) next.country = "اكتب البلد";
    if (draft.website.trim() && !/^https?:\/\/.+\..+/.test(draft.website.trim())) next.website = "اللينك يبدأ بـ http أو https";
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function save() {
    if (!check()) return;
    setBusy(true);
    setNote("");
    try {
      const sb = supabase();
      const { id: workspaceId, error: wsError } = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
      if (wsError || !workspaceId) {
        setNote(wsError ?? "مفيش مساحة عمل مرتبطة بحسابك.");
        return;
      }

      // The client the project belongs to: the brand the merchant typed, or the product name when she
      // left it empty. Reused when it already exists, so a second product under one brand shares it.
      const brandName = (draft.brand.trim() || draft.product.trim()).slice(0, 120);
      const existing = await sb.from("clients").select("id").eq("workspace_id", workspaceId).eq("name", brandName).is("deleted_at", null).limit(1).maybeSingle();
      if (existing.error) {
        setNote(existing.error.message);
        return;
      }
      let clientId = (existing.data as { id?: string } | null)?.id ?? null;
      if (!clientId) {
        const created = await sb
          .from("clients")
          .insert({ workspace_id: workspaceId, name: brandName, country: draft.country.trim() })
          .select("id")
          .maybeSingle();
        if (created.error || !created.data) {
          setNote(created.error?.message ?? "مقدرناش ننشئ العميل.");
          return;
        }
        clientId = (created.data as { id: string }).id;
      }

      const project = await sb
        .from("projects")
        .insert({
          workspace_id: workspaceId,
          client_id: clientId,
          product_name: draft.product.trim(),
          country: draft.country.trim(),
          website: draft.website.trim() || null,
          created_by: (await sb.auth.getUser()).data.user?.id ?? null,
        })
        .select("id")
        .maybeSingle();
      if (project.error || !project.data) {
        setNote(project.error?.message ?? "المشروع ماتعملش.");
        return;
      }
      router.push(`/brand/?id=${(project.data as { id: string }).id}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthGuard>
      <Shell title="مشروع جديد">
        <Link href="/projects" className="text-xs" style={{ display: "inline-block", marginBottom: 10 }}>→ كل المشاريع</Link>
        <div style={{ display: "grid", gap: 10, maxWidth: 520 }}>
          <label className="text-xs" style={{ fontWeight: 700 }}>
            اسم المنتج *
            <input className="field-input" value={draft.product} onChange={(e) => setDraft({ ...draft, product: e.target.value })} placeholder="ساعة T Ultra" style={{ width: "100%", marginTop: 4 }} />
            {errors.product && <span style={{ color: "var(--destructive)", fontSize: 11 }}>{errors.product}</span>}
          </label>
          <label className="text-xs" style={{ fontWeight: 700 }}>
            البلد *
            <input className="field-input" value={draft.country} onChange={(e) => setDraft({ ...draft, country: e.target.value })} style={{ width: "100%", marginTop: 4 }} />
            {errors.country && <span style={{ color: "var(--destructive)", fontSize: 11 }}>{errors.country}</span>}
          </label>
          <label className="text-xs" style={{ fontWeight: 700 }}>
            رابط المتجر
            <input className="field-input" dir="ltr" value={draft.website} onChange={(e) => setDraft({ ...draft, website: e.target.value })} placeholder="https://store.example.com/product" style={{ width: "100%", marginTop: 4 }} />
            {errors.website && <span style={{ color: "var(--destructive)", fontSize: 11 }}>{errors.website}</span>}
          </label>
          <label className="text-xs" style={{ fontWeight: 700 }}>
            اسم البراند
            <input className="field-input" value={draft.brand} onChange={(e) => setDraft({ ...draft, brand: e.target.value })} placeholder="XTStores" style={{ width: "100%", marginTop: 4 }} />
          </label>
          <button className="btn" disabled={busy} onClick={() => void save()}>{busy ? "بيسجّل…" : "اعمل المشروع"}</button>
          {note && <p className="text-xs" style={{ color: "var(--destructive)" }}>{note}</p>}
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <NewProjectPage />;
}
