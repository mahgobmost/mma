// «اعملي متجرك»: a shop page for an account that has none yet.
//
// A merchant signs up, opens the themes screen and reads «مفيش صفحة متجر منشورة لسه» — true, and
// useless: the theme has nothing to sit on. This route makes the smallest real store: the workspace's
// organization and project if they are missing, then one landing page carrying a slug, a brand name and
// the default theme. The products already synced in the workspace appear on it by themselves, because
// the storefront reads them by workspace, not by page.
//
// The slug comes from the brand name and is made unique against the pages that already exist, so a
// second shop in the same workspace gets `-2` instead of colliding with the first.
import { NextResponse } from "next/server";
import { storeBrandName } from "../../../../lib/store/a-workspace-code-is-not-a-shop-name";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { humanError } from "@/lib/ui/error-text";

export const dynamic = "force-dynamic";

const SLUG_MAX = 48;

function fail(status: number, code: string, message: string) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

/** A URL-safe slug from any name: latin letters kept, Arabic dropped rather than mangled. */
function slugify(name: string): string {
  const latin = name
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, SLUG_MAX)
    .replace(/^-|-$/g, "");
  return latin || "store";
}

export async function POST(request: Request) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "Supabase مش متظبط.");
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return fail(401, "not_authenticated", "محتاج تسجيل دخول.");

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const who = await sb.auth.getUser();
  if (who.error || !who.data.user) return fail(401, "not_authenticated", "محتاج تسجيل دخول.");
  const userId = who.data.user.id;

  const member = await sb
    .from("memberships")
    .select("workspace_id,role,organization_id")
    .eq("user_id", userId)
    .is("deleted_at", null)
    .limit(1)
    .maybeSingle();
  const membership = member.data as { workspace_id?: string; role?: string; organization_id?: string | null } | null;
  const workspaceId = membership?.workspace_id;
  if (!workspaceId) return fail(400, "no_workspace", "مفيش مساحة عمل على الحساب ده.");
  if (membership?.role === "viewer") return fail(403, "read_only", "الحساب ده بيقرا بس — محتاج صلاحية تعديل.");
  // Opening a shop writes the workspace itself, and the database makes that an owner's move (0208). An
  // editor who presses «افتح متجر» used to get `org_link_refused` — a sentence about the organization that
  // says nothing about the permission she is missing. She is told which role she has and who can do it.
  if (membership?.role !== "owner") {
    return fail(
      403,
      "owner_only",
      `فتح متجر بيحتاج صلاحية المالك — الحساب ده «${membership?.role === "editor" ? "محرر" : membership?.role || "من غير دور"}». اطلب من مالك المساحة يفتحه، أو يرفع صلاحيتك لمالك.`,
    );
  }

  // Already has a shop? Say so with its link instead of making a second one.
  const existing = await sb
    .from("landing_pages")
    .select("id,slug:body->>slug")
    .eq("workspace_id", workspaceId)
    .not("body->>slug", "is", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const already = existing.data as { id: string; slug: string | null } | null;
  if (already?.slug) return NextResponse.json({ ok: true, created: false, slug: already.slug, pageId: already.id });

  const workspace = await sb.from("workspaces").select("id,name,organization_id").eq("id", workspaceId).maybeSingle();
  const ws = workspace.data as { id: string; name: string | null; organization_id: string | null } | null;
  if (workspace.error) return fail(400, "workspace_read_failed", humanError(workspace.error, "مقدرناش نكمّل الطلب — جرّب تاني."));

  const brand = (ws?.name ?? "").trim() || "متجري";
  // اسم المتجر اللي الزائر بيشوفه: اسم التاجر لو كتبه، وإلا فاضي — مش كود المساحة اللي اتولد من الإيميل.
  const shopBrand = storeBrandName(ws?.name);

  // The page hangs off an organization and a project; a brand-new account has neither, so they are made
  // here rather than asking the merchant to build a campaign first just to get a shop.
  let organizationId = ws?.organization_id ?? membership?.organization_id ?? null;
  if (!organizationId) {
    const org = await sb.from("organizations").insert({ name: brand, owner_id: userId, created_by: userId }).select("id").maybeSingle();
    if (org.error || !org.data) return fail(400, "org_failed", org.error?.message ?? "مش قادر أعمل المؤسسة.");
    organizationId = (org.data as { id: string }).id;
    // The link is a write like any other: a row back or it did not happen. It used to be fired and
    // forgotten, so a workspace could keep `organization_id = null` while the page was created under an
    // organization nothing points at — the shop existed and the merchant's account did not know it.
    const linked = await sb.from("workspaces").update({ organization_id: organizationId }).eq("id", workspaceId).select("id");
    if (linked.error) return fail(400, "org_link_failed", "مقدرناش نربط المتجر بالمؤسسة — جرّب تاني.");
    if (!((linked.data ?? []) as unknown[]).length) return fail(403, "org_link_refused", "مقدرناش نربط المتجر بالمؤسسة — مفيش صلاحية تعديل على المساحة دي.");
  }

  let clientId: string | null = null;
  const client = await sb.from("clients").select("id").eq("workspace_id", workspaceId).is("deleted_at", null).limit(1).maybeSingle();
  if (client.error) return fail(400, "client_read_failed", humanError(client.error, "مقدرناش نكمّل الطلب — جرّب تاني."));
  clientId = (client.data as { id?: string } | null)?.id ?? null;
  if (!clientId) {
    const made = await sb.from("clients").insert({ workspace_id: workspaceId, name: brand, country: "EG", created_by: userId }).select("id").maybeSingle();
    if (made.error || !made.data) return fail(400, "client_failed", made.error?.message ?? "مش قادر أعمل العميل.");
    clientId = (made.data as { id: string }).id;
  }

  let projectId: string | null = null;
  const project = await sb
    .from("projects")
    .select("id")
    .eq("workspace_id", workspaceId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (project.error) return fail(400, "project_read_failed", humanError(project.error, "مقدرناش نكمّل الطلب — جرّب تاني."));
  projectId = (project.data as { id?: string } | null)?.id ?? null;
  if (!projectId) {
    const made = await sb
      .from("projects")
      .insert({ workspace_id: workspaceId, client_id: clientId, product_name: brand, country: "EG", created_by: userId })
      .select("id")
      .maybeSingle();
    if (made.error || !made.data) return fail(400, "project_failed", made.error?.message ?? "مش قادر أعمل المشروع.");
    projectId = (made.data as { id: string }).id;
  }

  // The slug is unique **everywhere**, not per workspace: `/l/<slug>` carries no workspace and the unique
  // index is global, so a workspace-scoped read hands out an address another shop already holds and the
  // insert then fails on the index. A second shop with the same name becomes `<name>-2`, never a clash.
  const taken = await sb.from("landing_pages").select("body").not("body->>slug", "is", null);
  // The address the shop is born with comes from this read. A read that failed would hand out a slug
  // that is already taken — two shops on one link, and the older one loses it.
  if (taken.error) return NextResponse.json({ ok: false, code: "slug_read_failed", message: humanError(taken.error, "مقدرناش نكمّل الطلب — جرّب تاني.") }, { status: 500 });
  // The address lives inside the row's body (the column arrives with 0133), so it is read from there.
  const used = new Set(
    ((taken.data ?? []) as Array<{ body?: { slug?: string | null } | null }>)
      .map((row) => String(row.body?.slug ?? "").trim().toLowerCase())
      .filter(Boolean),
  );
  const base = slugify(brand);
  let slug = base;
  for (let n = 2; used.has(slug) && n < 50; n += 1) slug = `${base}-${n}`;
  if (used.has(slug)) return fail(409, "slug_taken", "الاسم ده مستعمل في لينكات كتير — جرّب اسم تاني للمتجر.");

  const body = {
    slug,
    theme: "prestige",
    facts: shopBrand ? { brandName: shopBrand } : {},
    options: { shipping: {}, contact: {} },
  };

  const page = await sb
    .from("landing_pages")
    .insert({
      workspace_id: workspaceId,
      organization_id: organizationId,
      project_id: projectId,
      // The promise and the headline are the shop's own name: a store page invented for a merchant
      // should not put a marketing sentence in her mouth.
      campaign_promise: brand,
      headline: brand,
      body,
      created_by: userId,
    })
    .select("id")
    .maybeSingle();
  if (page.error) return fail(400, "page_failed", humanError(page.error, "مقدرناش نكمّل الطلب — جرّب تاني."));
  const pageId = (page.data as { id?: string } | null)?.id ?? null;
  if (!pageId) return fail(403, "page_refused", "مش من حقك تعمل متجر في المساحة دي.");

  // Read it back: the slug is what every store URL is built from, and a page that stored without one
  // would open nothing.
  const verify = await sb.from("landing_pages").select("id,slug:body->>slug").eq("id", pageId).maybeSingle();
  if (verify.error) return fail(400, "page_read_failed", "المتجر اتعمل بس مقدرناش نتأكد من اللينك — جرّبي تحديث الصفحة.");
  const stored = (verify.data as { slug?: string | null } | null)?.slug ?? null;
  if (stored !== slug) return fail(409, "slug_not_stored", "الصفحة اتعملت بس الـslug مااتحفظش — جرّبي تاني.");

  return NextResponse.json({ ok: true, created: true, slug, pageId });
}
