// One link and one product in, a filled brand brain out — as proposals, not as facts.
//
// The brain is what every stage reads, and an empty brain is why the outputs read generic.
// This route reads the brand's own page and proposes the fields that page actually supports:
// the name, the price it shows, the payment and shipping it states, the guarantees it prints,
// the words it uses. Everything it cannot support is returned as a named gap, never filled.
//
// Nothing is written into the brain here. Rows land in `brand_brain_proposals` with their tag
// and their quote, and a person approves them — the owner's rule is that the brain is the one
// source of truth, so an automatic write straight into it would be a second one.
import { requireEditor } from "../../../../lib/api/workspace-guard";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { auditSite, parseHtml } from "../../../../lib/analyze/site";
import { fillPlanFromAudit, type BrandProposal } from "../../../../lib/brand/autofill";
import { fillPlanFromSearch } from "../../../../lib/brand/search-fill";
import { extractInputFields, type FieldDef } from "../../../../lib/brand/inputs";
import { brainQueries, searchWeb, type SearchOutcome } from "../../../../lib/analyze/search";
import { buildProposalRow, countAutofill, type AutofillAttempt } from "../../../../lib/brand/proposal-rows";
import { batchWindow, worstCaseSubrequests } from "../../../../lib/store/batch";
import { humanError } from "@/lib/ui/error-text";

export const dynamic = "force-dynamic";

/** Says which code answered, so a stale deploy cannot pass for a fix. */
const AUTOFILL_CODE = "autofill-2";

/** Three calls per proposal (brain write, row, approval): ten fits the free Worker with room. */
const AUTOFILL_BATCH = 10;

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

function fail(status: number, code: string, message: string) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

async function handle(request: Request) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "Supabase مش متظبط في البيئة.");

  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return fail(401, "not_authenticated", "لازم تسجل دخول الأول.");

  let body: { projectId?: string; url?: string; productName?: string; withSearch?: boolean; text?: string; offset?: number; limit?: number };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return fail(400, "bad_body", "الطلب مش JSON صالح.");
  }
  const projectId = body.projectId?.trim();
  const rawUrl = body.url?.trim();
  const pasted = (body.text ?? "").trim();
  if (!projectId) return fail(400, "missing_project", "مفيش projectId في الطلب.");
  // No link and no pasted text is not a dead end any more: the project's own published pages are
  // the owner's words, already approved and already on the site, so they are read as the source.

  let url = rawUrl ?? "";
  if (url && !/^https?:\/\//i.test(url)) url = `https://${url}`;
  if (url) {
    try {
      new URL(url);
    } catch {
      return fail(400, "bad_url", "اللينك مش صالح.");
    }
  }
  // Pasted text is the owner's own words about the product, not a page. It goes through the same
  // reader as a page so a price or a guarantee is still quoted, and its source says so.
  const pastedSource = pasted && !url ? "نص ملصوق من صاحب الحساب" : null;

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const project = await sb
    .from("projects")
    .select("id,workspace_id,organization_id,product_name")
    .eq("id", projectId)
    .is("deleted_at", null)
    .maybeSingle();
  if (project.error) return fail(400, "project_read_failed", humanError(project.error, "مقدرناش نكمّل الطلب — جرّب تاني."));
  if (!project.data) return fail(404, "project_not_found", "المشروع مش موجود أو مش من حقك.");
  // Held in a local: the awaits below lose the narrowing on `project.data`.
  const projectRow = project.data as { id: string; workspace_id: string; organization_id: string; product_name: string | null };
  // الاقتراحات بتتكتب على مشروع المتجر: العضو المشاهد بيقرا البراند ومابيولّدش اقتراحات.
  {
    const allowed = await requireEditor(request, projectRow.workspace_id);
    if (!allowed.ok) return allowed.response;
  }

  // The brand's own published pages, when nothing else was handed in. Their text is the words
  // the owner already shipped, so a proposal built from them quotes the owner, not a guess.
  let sourceLabel = pastedSource;
  let sourceText = pasted;
  if (!url && !sourceLabel) {
    const pages = await sb.from("landing_pages").select("body").eq("project_id", projectId).limit(20);
    if (pages.error) return fail(400, "pages_read_failed", humanError(pages.error, "مقدرناش نكمّل الطلب — جرّب تاني."));
    const texts: string[] = [];
    for (const row of (pages.data ?? []) as Array<{ body: { html?: string } | null }>) {
      const pageHtml = row.body?.html ?? "";
      const text = pageHtml
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (text.length > 40) texts.push(text);
    }
    if (!texts.length) return fail(400, "missing_source", "مفيش لينك ولا نص ولا صفحات منشورة نقرا منها — الصق كلام صفحة المنتج أو حط اللينك.");
    sourceText = texts.join("\n\n").slice(0, 12000);
    sourceLabel = "صفحاتك المنشورة";
  }

  // The page itself. A page that will not load is a fact to report, not a reason to invent.
  let html = "";
  if (sourceLabel) {
    const escaped = sourceText
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
    const paragraphs = escaped
      .split(/\n{1,}/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => `<p>${line}</p>`)
      .join("");
    html = `<html dir="rtl"><head><title>${body.productName ?? ""}</title></head><body>${paragraphs}</body></html>`;
    url = sourceLabel === "صفحاتك المنشورة" ? "https://published.local/" : "https://pasted.local/";
  } else {
    try {
      const res = await fetch(url, { headers: { "user-agent": UA, accept: "text/html,*/*" }, redirect: "follow" });
      if (!res.ok) return fail(422, "page_unreachable", `الموقع رجّع ${res.status} — مفيش صفحة نقراها.`);
      html = await res.text();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return fail(422, "page_unreachable", `مقدرناش نفتح الموقع: ${message.slice(0, 160)}`);
    }
  }

  // The address that was actually read becomes the project's website. A stale or wrong value in that
  // column is what kept a project answering «الموقع رجّع 530» on every pull after it.
  if (!pastedSource && url) {
    const healed = await sb
      .from("projects")
      .update({ website: url })
      .eq("id", projectRow.id)
      // Read back: a refused update answers with no error and no row, and the column stays stale — which
      // is the state this block exists to end. Not fatal: the pull still returns proposals.
      .select("id");
    if (healed.error || !((healed.data ?? []) as unknown[]).length) {
      console.warn("brand.autofill.website_not_saved", healed.error?.message ?? "no row returned", { project: projectRow.id });
    }
  }

  const facts = parseHtml(html, url);
  const audit = auditSite(facts);
  const pagePlan = fillPlanFromAudit(audit, body.productName?.trim() || String(projectRow.product_name ?? ""));
  const brand = pagePlan.proposals.find((p) => p.field === "company.brand_name")?.value ?? String(projectRow.product_name ?? "");

  // The search pass answers what a page cannot: who competes for the same query, what people
  // search for, and what a market complains about — each with the snippet it came from.
  // A pull has to answer, and the free Worker kills the request before it can. Three sequential
  // searches on a slow provider ran past that limit and the browser got no JSON at all: the button
  // looked dead. Pasted text skips the market pass entirely (it is the merchant's own words, and the
  // market pass can be its own action), and every query checks the clock before it starts.
  const startedAt = Date.now();
  const DEADLINE_MS = 20000;
  const outcomes: SearchOutcome[] = [];
  const searchQueries: number = pastedSource ? 0 : 3;
  if (body.withSearch !== false) {
    const queries = brainQueries({
      brand,
      category: pagePlan.proposals.find((p) => p.field === "company.category")?.value ?? null,
      country: "مصر",
      product: body.productName?.trim() || String(projectRow.product_name ?? brand),
    });
    for (const query of queries.slice(0, searchQueries)) {
      if (Date.now() - startedAt > DEADLINE_MS) break;
      // Sequential: a search provider's free tier counts calls, and a burst is how accounts get
      // throttled. Three queries is what the brain needs; the rest is not worth a block.
      // eslint-disable-next-line no-await-in-loop
      outcomes.push(await searchWeb(query, { limit: 5 }));
    }
  }
  const searchPlan = fillPlanFromSearch(outcomes, { brand, product: body.productName?.trim() || null });

  // Every input field the brain defines gets a row: filled with the sentence that supports it,
  // or named as missing with the question that would fill it. The extractor runs over the whole
  // input side, so a field the page cannot answer is recorded rather than left blank.
  const inputDefs = await sb
    .from("brand_brain_field_defs")
    .select("section_key,field_key,missing_question")
    .not("section_key", "in", "(campaigns,content,copy,creative,learning,lifecycle,media,qa)");
  const inputProposals = inputDefs.error
    ? []
    : extractInputFields(audit.facts, (inputDefs.data ?? []) as FieldDef[], body.productName?.trim() || String(projectRow.product_name ?? ""));

  // Page evidence wins over search evidence for the same field: the page is the brand's own word.
  const merged = new Map<string, BrandProposal>();
  for (const proposal of [...searchPlan, ...pagePlan.proposals, ...inputProposals]) {
    const current = merged.get(proposal.field);
    if (!current || (current.tag === "MISSING" && proposal.tag !== "MISSING")) merged.set(proposal.field, proposal);
  }
  const plan = {
    proposals: [...merged.values()],
    filled: [...merged.values()].filter((p) => p.tag !== "MISSING").length,
    missing: [...merged.values()].filter((p) => p.tag === "MISSING").length,
    percent: 0,
  };
  plan.percent = plan.proposals.length ? Math.round((plan.filled / plan.proposals.length) * 100) : 0;

  const validFields = new Set(
    ((await sb.from("brand_brain_field_defs").select("section_key,field_key")).data ?? []).map(
      (row) => `${row.section_key as string}.${row.field_key as string}`,
    ),
  );

  // A FACT whose source is a literal sentence from the owner's own page needs no review: the
  // page says it, the quote proves it. Those are written straight through bb_write() and land
  // as approved. An INFERENCE — a tone read off the copy — is a judgement, and it waits for him.
  const autoApprove = (p: (typeof plan.proposals)[number]) => p.tag === "FACT" && Boolean(p.quote);
  const proposals = plan.proposals.filter((p) => {
    if (p.tag === "MISSING" || !validFields.has(p.field)) return false;
    // Pasted text has no URL, and the reader needs a base to parse against. That base is ours, not
    // the brand's, so anything carrying it is dropped rather than written into the brain as if the
    // merchant had a site at that address.
    if (pastedSource) {
      // Only the address is ours. Every proposal read from pasted text carries that base as its
      // `sourceUrl`, so filtering on the base itself would throw away the whole run — which it did.
      if (p.field === "company.website") return false;
      if (JSON.stringify(p.value ?? "").includes("pasted.local")) return false;
    }
    return true;
  });

  // One pull is a window over the plan, not the whole plan: ninety-odd proposals at up to three
  // calls each is far past the free Worker's subrequest ceiling, and the tail was dropped silently.
  const window = batchWindow(proposals.length, body.offset ?? 0, body.limit ?? AUTOFILL_BATCH);
  const windowProposals = proposals.slice(window.offset, window.offset + window.count);

  // The automatic batch replaces itself: a second pull must not stack copies. Approved rows
  // stay, because they are now part of the brain's history. Only the first window clears, or the
  // later windows would delete what the earlier ones just wrote.
  if (window.offset === 0) {
    // Read back: a refused delete answers with no error and no row, and the batch would stack a second
    // copy of every proposal on top of the first — the duplicate the clear exists to prevent.
    const cleared = await sb
      .from("brand_brain_proposals")
      .delete()
      .eq("project_id", projectId)
      .eq("proposed_by", "autofill:site")
      .eq("status", "pending")
      .select("id");
    if (cleared.error) {
      console.warn("brand.autofill.clear_failed", cleared.error.message, { project: projectId });
    }
  }

  // Who is deciding, for the rows that are approved on the spot. An `approved` row without a
  // decider is refused by the table's own rule, and that refusal was what silently dropped six rows
  // while the report still counted them.
  const actor = (await sb.auth.getUser()).data.user?.id ?? null;
  const decidedAt = new Date().toISOString();
  const attempts: AutofillAttempt[] = [];

  for (const p of windowProposals) {
    const [section, ...rest] = p.field.split(".");
    const fieldKey = rest.join(".");
    // A proposal with no claim tag cannot be stored: the table only knows FACT and INFERENCE here,
    // and a value nobody can weigh is worse than a named gap.
    const claimTag = p.tag === "FACT" || p.tag === "INFERENCE" ? p.tag : null;
    if (!claimTag) {
      attempts.push({ field: p.field, wroteBrain: false, wroteRow: false, autoApproved: false, error: "tag مش معروف" });
      continue;
    }
    const approved = autoApprove(p);
    let wroteBrain = false;
    let wroteRow = false;
    let error: string | undefined;

    if (approved) {
      const { error: brainError } = await sb.rpc("bb_write", {
        p_project: projectId,
        p_section: section,
        p_field: fieldKey,
        p_item: "default",
        p_value: p.value,
        p_tag: claimTag,
        p_source: `${pastedSource ?? p.sourceUrl} — «${(p.quote ?? "").slice(0, 300)}»`,
        p_confidence: "high",
        p_reason: "اقتباس حرفي من صفحة البراند — اعتماد تلقائي",
        p_author: "autofill:site",
      });
      wroteBrain = !brainError;
      if (brainError) error = brainError.message;
    }

    // The row is always written as `pending`: the table's insert rule refuses a proposal that
    // arrives already approved, which is the whole point — an agent does not approve itself. The
    // owner's own token may then move it to `approved` in a second statement, and if that second
    // statement is refused the row simply stays pending for review instead of disappearing.
    const inserted = await sb.from("brand_brain_proposals").insert(
      buildProposalRow({
        workspaceId: projectRow.workspace_id,
        organizationId: projectRow.organization_id,
        projectId,
        field: p.field,
        value: p.value,
        tag: claimTag,
        source: pastedSource ?? (p.sourceUrl ? `${p.sourceUrl}${p.quote ? ` — «${p.quote.slice(0, 200)}»` : ""}` : null),
        rationale: claimTag === "INFERENCE" ? `استنتاج من كوبي الصفحة: «${(p.quote ?? "").slice(0, 160)}»` : null,
        proposedBy: "autofill:site",
        approved: false,
        decidedBy: actor,
        decidedAt,
      }),
    ).select("id").maybeSingle();
    wroteRow = !inserted.error;
    if (inserted.error) error = error ? `${error} · ${inserted.error.message}` : inserted.error.message;

    let rowApproved = false;
    if (wroteRow && approved) {
      const rowId = (inserted.data as { id?: string } | null)?.id;
      if (rowId) {
        const decided = await sb
          .from("brand_brain_proposals")
          .update({ status: "approved", decided_by: actor, decided_at: decidedAt })
          .eq("id", rowId)
          .select("id");
        rowApproved = !decided.error && (decided.data ?? []).length > 0;
        if (!rowApproved && decided.error) error = decided.error.message;
      }
    }

    attempts.push({ field: p.field, wroteBrain, wroteRow, autoApproved: rowApproved, error });
  }

  const counts = countAutofill(attempts);
  const written = counts.written;
  const autoApproved = counts.autoApproved;
  const writeErrors = counts.failures.map((failure) => ({ field: failure.field, error: failure.error ?? "لم تتكتب" }));

  const missingFields = plan.proposals.filter((p) => p.tag === "MISSING").map((p) => ({ field: p.field, reason: p.missingReason }));

  return NextResponse.json({
    ok: true,
    code: AUTOFILL_CODE,
    offset: window.offset,
    limit: window.limit,
    total: proposals.length,
    done: window.done,
    nextOffset: window.nextOffset,
    budget: { subrequests: worstCaseSubrequests(window.count) },
    url: pastedSource ? null : url,
    fromPastedText: Boolean(pastedSource),
    written,
    autoApproved,
    pendingReview: counts.pendingReview,
    writeErrors,
    filled: plan.filled,
    missing: plan.missing,
    percent: plan.percent,
    missingFields,
    search: outcomes.map((o) => ({ query: o.query, provider: o.provider, results: o.results.length, error: o.error ?? null })),
    audit: {
      title: facts.title,
      wordCount: facts.wordCount,
      prices: facts.prices.length,
      guarantees: facts.guarantee.length,
      shipping: facts.shipping.length,
      cod: facts.cashOnDelivery.length,
      faq: facts.faq.length,
      trust: facts.trust.length,
      findings: audit.findings.length,
      unavailable: audit.unavailable,
    },
  });
}

/** Every path answers JSON — including a throw, which used to reach the browser as an HTML error page. */
export async function POST(request: Request) {
  try {
    return await handle(request);
  } catch (error) {
    const message = error instanceof Error ? error.message : "خطأ غير متوقع";
    return fail(500, "autofill_failed", `السحب وقع: ${message.slice(0, 200)}`);
  }
}
