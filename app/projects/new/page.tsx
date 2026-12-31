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
import { Banner, Button, Card, Field, Input, PageHeader } from "@/components/ui/kit";
import { humanError } from "@/lib/ui/error-text";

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
        setNote(humanError(existing.error));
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
          setNote(created.error ? humanError(created.error) : "مقدرناش ننشئ العميل.");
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
        setNote(project.error ? humanError(project.error) : "المشروع ماتعملش.");
        return;
      }
      // The screen that reads the project back is `/project`, and there has never been an `/brand`:
      // a merchant finished her first project and landed on a 404.
      router.push(`/project?id=${(project.data as { id: string }).id}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthGuard>
      <Shell title="مشروع جديد">
        <PageHeader
          eyebrow="البراند"
          title="مشروع جديد"
          description="أربع حاجات بس: المنتج، البلد، رابط المتجر، واسم البراند. بعدها البراند برين بيتبني على المشروع ده."
          actions={
            <>
              <Link href="/projects" style={{ display: "inline-flex", alignItems: "center", minHeight: 40, padding: "0 4px", fontSize: "var(--text-13)", color: "var(--accent-text)", textDecoration: "none" }}>
                → كل المشاريع
              </Link>
              <Button onClick={() => void save()} loading={busy}>اعمل المشروع</Button>
            </>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", maxWidth: 620 }}>
          {note ? <Banner tone="error" title="المشروع ماتعملش">{note}</Banner> : null}

          <Card title="بيانات المشروع" description="الحقلين اللي عليهم نجمة لازم يتكتبوا. الباقي بيخلّي الشغل أدق.">
            <div style={{ display: "grid", gap: "var(--space-4)", minWidth: 0 }}>
              <Input
                label="اسم المنتج"
                value={draft.product}
                onChange={(next) => setDraft({ ...draft, product: next })}
                placeholder="اسم المنتج"
                error={errors.product ?? null}
                required
              />
              <Input
                label="البلد"
                value={draft.country}
                onChange={(next) => setDraft({ ...draft, country: next })}
                error={errors.country ?? null}
                help="البلد اللي بتبيع فيه — بيحدد البحث والمنافسين والسوق."
                required
              />
              <Field label="رابط المتجر" help="لينك صفحة المنتج على متجرك، لو موجود." error={errors.website ?? null}>
                <input
                  dir="ltr"
                  value={draft.website}
                  onChange={(event) => setDraft({ ...draft, website: event.target.value })}
                  placeholder="https://store.example.com/product"
                  style={{
                    fontFamily: "var(--font-body)",
                    fontSize: "var(--text-sm)",
                    color: "var(--text-primary)",
                    background: "var(--surface-card)",
                    border: `1px solid ${errors.website ? "var(--error)" : "var(--border-default)"}`,
                    borderRadius: "var(--radius-field)",
                    padding: "9px 12px",
                    minHeight: 40,
                    width: "100%",
                    minWidth: 0,
                    boxSizing: "border-box",
                    outline: "none",
                  }}
                />
              </Field>
              <Input
                label="اسم البراند"
                value={draft.brand}
                onChange={(next) => setDraft({ ...draft, brand: next })}
                placeholder="XTStores"
                help="لو سيبته فاضي، اسم المنتج هو اللي هيبقى اسم البراند."
              />
              <div>
                <Button onClick={() => void save()} loading={busy} full>اعمل المشروع</Button>
              </div>
            </div>
          </Card>
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <NewProjectPage />;
}
