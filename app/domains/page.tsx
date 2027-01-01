"use client";
// A domain the shop owns, pointed at this app.
//
// The rail has carried «Domains» since the first version and it opened the settings screen, which says
// nothing about a domain. This is the real screen: add a domain, read the exact CNAME record to create,
// check it, and remove it. The check asks a public DNS resolver what the domain actually points at — the
// shop proves itself, this screen only reports what the internet says.
import { useCallback, useEffect, useState } from "react";
import { Shell } from "../../components/shell";
import { Badge, Banner, Button, Card, EmptyState, Input, Modal, PageHeader, Skeleton } from "../../components/ui/kit";
import { supabase } from "@/lib/supabase";
import { humanError, humanWriteError } from "@/lib/ui/error-text";
import { checkDomain } from "@/lib/domains/check-domain";

type Row = {
  id: string;
  domain: string;
  target: string;
  verify_token: string;
  status: "pending" | "verified" | "failed";
  last_checked_at: string | null;
  store_id: string;
};

const STATUS: Record<Row["status"], { label: string; tone: "success" | "warning" | "neutral" }> = {
  verified: { label: "متحقق", tone: "success" },
  pending: { label: "بانتظار التحقق", tone: "warning" },
  failed: { label: "فشل التحقق", tone: "neutral" },
};

export default function DomainsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  /** عدد الدومينات في القاعدة (مش الصفوف اللي وصلت). `null` = مش معروف. */
  const [total, setTotal] = useState<number | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  // Removing a domain is one row and no undo: the shop goes back to its workers.dev address the moment
  // the row is gone. It asks first, and says so afterwards.
  const [removing, setRemoving] = useState<Row | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [storeId, setStoreId] = useState<string | null>(null);
  // The shop this domain is for: the verification asks the domain for that shop by name.
  const [storeSlug, setStoreSlug] = useState<string | null>(null);
  const [target, setTarget] = useState("mma.mahgobmost.workers.dev");

  const load = useCallback(async () => {
    const sb = supabase();
    const store = await sb.from("landing_pages").select("id,slug:body->>slug").not("body->>slug", "is", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
    const found = store.data as { id?: string; slug?: string | null } | null;
    const id = found?.id ?? null;
    setStoreId(id);
    setStoreSlug(found?.slug ?? null);
    const read = await sb.from("store_domains").select("id,domain,target,verify_token,status,last_checked_at,store_id", { count: "exact" }).order("created_at", { ascending: false }).limit(50);
    setTotal(typeof read.count === "number" ? read.count : null);
    if (read.error) {
      setError(humanError(read.error));
      setState("error");
      return;
    }
    const list = (read.data ?? []) as Row[];
    setRows(list);
    if (list[0]?.target) setTarget(list[0].target);
    setState("ready");
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const add = async () => {
    // A link is refused, not trimmed into a domain: storing a different string than the one she typed is
    // the silent rewrite. `checkDomain` is that rule, tested on its own.
    const check = checkDomain(draft);
    if (!check.ok) {
      setNote({ tone: "error", text: check.message });
      return;
    }
    const domain = check.domain;
    if (!storeId) {
      setNote({ tone: "error", text: "مفيش متجر منشور تربط بيه الدومين — اعمله من «الثيمات» بزرار «اعملي متجرك» الأول." });
      return;
    }
    setBusy("add");
    // الشبكة وهي مقطوعة مش جلسة انتهت. `getSession` بترجع جلسة فاضية لما التجديد مايقدرش يشتغل،
    // والكود القديم كان بيقرا الفاضي ده «الجلسة انتهت» — فالمستخدم بيعمل خروج ودخول ويدوّر على مشكلة
    // في حسابه مالهاش وجود. الجلسة بتنتهي لما السيرفر يرفضها (401/403)، وساعتها بس تتقال الكلمة دي.
    try {
      const session = await supabase().auth.getSession();
      const token = session.data.session?.access_token ?? "";
      const ws = await supabase().from("landing_pages").select("workspace_id").eq("id", storeId).maybeSingle();
      const workspaceId = (ws.data as { workspace_id?: string } | null)?.workspace_id ?? null;
      if (!token) {
        const offline = typeof navigator !== "undefined" && navigator.onLine === false;
        setNote({
          tone: "error",
          text: offline
            ? "النت قطع وإحنا بنضيف الدومين — جرّب تاني لما الشبكة ترجع. الدومين ماتضافش."
            : "مفيش جلسة على المتصفح — سجّل دخول تاني، وبعدها ضيف الدومين.",
        });
        return;
      }
      if (!workspaceId) {
        setNote({ tone: "error", text: "مش لاقيين مساحة العمل بتاعة المتجر ده — افتح «الثيمات» واتأكد إن المتجر لسه موجود." });
        return;
      }
      // `.select("id")` because a write that returns no row did not happen: row-level security refuses by
      // matching nothing and answering no error.
      const write = await supabase()
        .from("store_domains")
        .insert({ workspace_id: workspaceId, store_id: storeId, domain, target, verify_token: Math.random().toString(36).slice(2, 12) })
        .select("id");
      if (write.error) {
        setNote({ tone: "error", text: humanWriteError(write.error, "الدومين ماتضافش — جرّب تاني.") });
        return;
      }
      if (!((write.data ?? []) as unknown[]).length) {
        setNote({ tone: "error", text: "الدومين ماتضافش — مفيش صف رجع من القاعدة. إما مفيش صلاحية على المتجر ده، أو الدومين مرفوض." });
        return;
      }
      setNote({ tone: "success", text: `اتضاف ${domain}. اعمل سجل CNAME زي اللي تحت، وبعدها اضغطي «تحقق».` });
      setDraft("");
      void load();
    } catch (thrown) {
      setNote({ tone: "error", text: `الدومين ماتضافش — ${humanWriteError(thrown, "جرّب تاني.")}` });
    } finally {
      setBusy(null);
    }
  };

  const check = async (row: Row) => {
    setBusy(row.id);
    setNote(null);
    try {
      const response = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(row.domain)}&type=CNAME`, {
        headers: { accept: "application/dns-json" },
      });
      const data = (await response.json()) as { Answer?: Array<{ data?: string }> };
      const found = (data.Answer ?? []).map((answer) => (answer.data ?? "").replace(/\.$/, "").toLowerCase());
      const dnsOk = found.some((name) => name === row.target.toLowerCase());
      // A CNAME pointing at us is not a working shop. The domain is only «متحقق» when asking it over
      // HTTPS returns this store's own page: a zone that is not on our provider, or a custom domain that
      // was never attached to the worker, answers something else (or nothing), and marking it verified
      // would promise a shop that nobody can open.
      let serves = false;
      let why = "";
      if (!dnsOk) {
        why = `${row.domain} لسه بيشاور على ${found.length ? found.join(" · ") : "حاجة تانية"} مش ${row.target}. الـDNS ممكن ياخد من دقايق لساعات.`;
      } else {
        try {
          // Asked on the server: a browser fetch to another origin is blocked by CORS.
          const probe = await fetch(`/api/domains/check?domain=${encodeURIComponent(row.domain)}&slug=${encodeURIComponent(storeSlug ?? "")}`, { cache: "no-store" });
          const answer = (await probe.json()) as { ok?: boolean; status?: number; serves?: boolean; reason?: string };
          serves = Boolean(answer.ok && answer.serves);
          why = answer.reason === "unreachable"
            ? `${row.domain} مش بيرد على HTTPS خالص — لسه متضافش كدومين مخصص على الاستضافة.`
            : answer.ok && !answer.serves
              ? `${row.domain} بيرد ${answer.status ?? "?"}، بس مش صفحة المتجر بتاعك — اتأكد إن الدومين متضاف على الاستضافة ومربوط بالمتجر.`
              : `${row.domain} مش متحقق لسه.`;
        } catch {
          why = `${row.domain} — الفحص ماقدرش يكمل. جرّبي تاني.`;
        }
      }
      const ok = dnsOk && serves;
      const write = await supabase()
        .from("store_domains")
        .update({ status: ok ? "verified" : "failed", last_checked_at: new Date().toISOString() })
        .eq("id", row.id)
        .select("id");
      if (write.error) {
        setNote({ tone: "error", text: humanWriteError(write.error) });
      } else if (!((write.data ?? []) as unknown[]).length) {
        // The check ran and the answer was not written: the row says «لسه» while the screen says
        // «متحقق», and the next visit reads the old status and asks the same question again.
        setNote({ tone: "error", text: "الفحص خلص بس حالته ماتكتبتش على الدومين — مفيش صف رجع من القاعدة. جرّبي «تحقق» تاني." });
      } else {
        setNote({
          tone: ok ? "success" : "error",
          text: ok ? `${row.domain} بيفتح متجرك فعلًا — الدومين متحقق.` : why,
        });
        void load();
      }
    } catch {
      setNote({ tone: "error", text: "مقدرناش نسأل الـDNS دلوقتي — جرّبي تاني بعد شوية." });
    }
    setBusy(null);
  };

  const remove = async (row: Row) => {
    setBusy(row.id);
    // A delete that matched no row is not a delete. Row-level security refuses by matching nothing and
    // answering no error, so «اتشال» over an unchanged row is a lie the shop keeps until the domain
    // shows up again on the next load.
    const write = await supabase().from("store_domains").delete().eq("id", row.id).select("id");
    setBusy(null);
    if (write.error) {
      setNote({ tone: "error", text: humanWriteError(write.error) });
      return;
    }
    if (!((write.data ?? []) as unknown[]).length) {
      setNote({ tone: "error", text: `الدومين ${row.domain} ماتشالش — مفيش صف رجع من القاعدة. يا إما مش من حقك تحذفه، يا إما اتشال قبل كده.` });
      return;
    }
    setNote({ tone: "success", text: `الدومين ${row.domain} اتشال — تقدر تضيفه تاني في أي وقت.` });
    void load();
  };

  return (
    <Shell title="الدومين">
      <PageHeader
        eyebrow="المتجر الإلكتروني"
        title="الدومين"
        description="دومينك الخاص بيوجّه على متجرك. تضيفه هنا، تعمل سجل CNAME في Cloudflare، وبعدها تتحقق."
      />
      {state === "loading" ? <Skeleton height={200} /> : null}
      {state === "error" ? (
        <Card>
          <EmptyState art="generic" title="مقدرناش نقرا الدومينات" description={error ?? undefined} />
        </Card>
      ) : null}
      {state === "ready" ? (
        <div style={{ display: "grid", gap: "var(--space-3)" }}>
          <Card title="أضيفي دومين" description="الدومين لازم يكون ملكك ومسجّل في Cloudflare أو عند مسجّل بتتعاملي معاه.">
            {/* The refusal sits where the button is. It used to be a grey paragraph at the top of the page:
                «ضيفي» was pressed at the bottom of the card and answered nothing anyone could see. */}
            {note ? (
              <div style={{ marginBottom: 10 }}>
                <Banner tone={note.tone === "error" ? "error" : "info"} onClose={() => setNote(null)}>{note.text}</Banner>
              </div>
            ) : null}
            <div style={{ display: "grid", gap: 10, gridTemplateColumns: "minmax(0,1fr) auto", alignItems: "end" }}>
              <Input
                label="الدومين"
                value={draft}
                onChange={(next) => {
                  setDraft(next);
                  if (note?.tone === "error") setNote(null);
                }}
                placeholder="shop.example.com"
                help="من غير https:// ومن غير أي مسار."
                // The banner above is the one place the sentence appears; the field is still marked wrong,
                // because a red frame and an aria flag are not a second copy of the sentence.
                invalid={note?.tone === "error"}
              />
              <Button onClick={() => void add()} loading={busy === "add"}>ضيفي</Button>
            </div>
            <p style={{ margin: "10px 0 0", fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.8 }}>
              {`الخطوة في Cloudflare: Workers & Pages → اختاري الـworker → Settings → Domains & Routes → Add custom domain، واكتبي نفس الدومين. السجل المطلوب هنا: CNAME → ${target}`}
            </p>
          </Card>

          {rows.length === 0 ? (
            <Card>
              <EmptyState art="generic" title="مفيش دومين مخصص لسه" description="المتجر شغال على لينك المتجر. أول ما تضيفي دومين وتتحقق منه، هيفتح من الدومين بتاعك." />
            </Card>
          ) : (
            <Card title={total === null ? `${rows.length} دومين (العدد الكلي مش معروف)` : total > rows.length ? `معروض ${rows.length} من ${total.toLocaleString("en-US")} دومين` : `${total.toLocaleString("en-US")} دومين`} description="«متحقق» معناه إن الـDNS بيشاور على السيرفر بتاعنا فعلًا.">
              <div style={{ display: "grid", gap: 10 }}>
                {rows.map((row) => (
                  <div key={row.id} style={{ display: "grid", gap: 6, padding: "10px 0", borderTop: "1px solid var(--border-hair)" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{row.domain}</strong>
                      <Badge tone={STATUS[row.status].tone}>{STATUS[row.status].label}</Badge>
                      {row.last_checked_at ? (
                        <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>آخر فحص {new Date(row.last_checked_at).toLocaleDateString("ar-EG-u-nu-latn")}</span>
                      ) : null}
                      <span style={{ marginInlineStart: "auto", display: "flex", gap: 6 }}>
                        <Button kind="tertiary" size="sm" loading={busy === row.id} onClick={() => void check(row)}>تحقق</Button>
                        <Button kind="tertiary" size="sm" onClick={() => setRemoving(row)}>شيل</Button>
                      </span>
                    </div>
                    <code style={{ fontSize: 12, color: "var(--text-secondary)", background: "var(--surface-sunken)", padding: "6px 8px", borderRadius: 8, direction: "ltr" }}>
                      {`CNAME  ${row.domain}  →  ${row.target}`}
                    </code>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      ) : null}
      <Modal
        open={removing !== null}
        title="شيل الدومين"
        onClose={() => setRemoving(null)}
        footer={
          <>
            <Button kind="secondary" onClick={() => setRemoving(null)}>رجوع</Button>
            <Button
              kind="destructive"
              loading={removing !== null && busy === removing.id}
              onClick={() => {
                const row = removing;
                setRemoving(null);
                if (row) void remove(row);
              }}
            >
              أيوه، شيله
            </Button>
          </>
        }
      >
        <p style={{ margin: 0, fontSize: "var(--text-13)", lineHeight: 1.9 }}>
          {`«${removing?.domain ?? ""}» هيتشال من المتجر، واللينك هيرجع لعنوان المتجر الافتراضي. تقدر تضيفه تاني في أي وقت — بس هتحتاج تعمل سجل CNAME من جديد وتتحقق منه.`}
        </p>
      </Modal>
    </Shell>
  );
}
