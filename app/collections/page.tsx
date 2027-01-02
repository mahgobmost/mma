"use client";
// المجموعات: كل مجموعة على المتجر، عدد المنتجات اللي فيها، واسمها اللي بيتغيّر من هنا.
//
// المجموعة مش جدول — هي لافتة على كل منتج، والقايمة هنا بتتبني من المنتجات نفسها. عشان كده إعادة
// التسمية بتتكتب على كل منتج بالاسم القديم، والشاشة بتقرا الرد من السيرفر مش من نفسها: لو نص
// المنتجات فضلت بالاسم القديم، المتجر هيبقى فيه مجموعتين لنفس الحاجة.
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Shell } from "../../components/shell";
import { Badge, Banner, Button, Card, EmptyState, Input, PageHeader, Skeleton } from "../../components/ui/kit";
import { supabase } from "@/lib/supabase";
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { toArabicDigits } from "@/lib/text/digits";
import { humanError } from "@/lib/ui/error-text";
import { useWrite } from "@/lib/auth/write";

type Row = { id: string; name: string; collection: string | null; active: boolean; price: number | null };

// How long a removal can be taken back. Long enough to read the bar and reach for the button.
const UNDO_SECONDS = 30;

export default function CollectionsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  // الكتابة محتاجة صلاحية تعديل — المشاهد بيقرا بس، والسبب مكتوب جنب الزرار.
  const write = useWrite();
  const readOnly = write.readOnly;
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  // The collection waiting for its second click: removing a group is one POST, so the button asks
  // first and says how many products lose their label.
  const [confirming, setConfirming] = useState<string | null>(null);
  const [note, setNote] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  // A removal that can be taken back, kept on this screen only. The products' ids are already here,
  // and each one can be re-labelled through the single-product route, so undo needs no new endpoint.
  // Thirty seconds, counted down on the bar — long enough to read it and reach for the button.
  const [undo, setUndo] = useState<{ name: string; ids: string[] } | null>(null);
  const [undoLeft, setUndoLeft] = useState(0);
  /** عدد المنتجات الحقيقي لكل مجموعة، من القاعدة. مجموعة مش موجودة هنا = عددها مش معروف. */
  const [trueCounts, setTrueCounts] = useState<Map<string, number>>(new Map());

  const load = useCallback(async () => {
    // A read that throws used to leave the screen saying «بنقرا المجموعات» for ever: the promise rejected,
    // nothing set the state, and the merchant waited on a screen that had already given up.
    try {
      // The open shop's products. Unfiltered, a merchant with two shops sorted one shop's products into
      // collections that belong to the other.
      const shop = await activeWorkspaceId(supabase() as unknown as Parameters<typeof activeWorkspaceId>[0]);
      // عدّ حقيقي لكل مجموعة من القاعدة (`count: "exact"` لكل مجموعة)، لأن القايمة نفسها بتتقصّ على ٢٠٠
      // صف: مجموعة فيها ٥٠ منتج كانت بتقرا «١٠» لو الـ٢٠٠ اتقسموا على مجموعات تانية.
      const read = await supabase().from("store_products").select("id,name,collection,active,price").eq("workspace_id", shop.id ?? "").is("deleted_at", null).order("name").limit(200);
      if (read.error) {
        setError(humanError(read.error));
        setState("error");
        return;
      }
      setRows((read.data ?? []) as Row[]);
      // عدد كل مجموعة من القاعدة، مش من الصفوف اللي وصلت.
      const names = [...new Set(((read.data ?? []) as Row[]).map((row) => (row.collection ?? "").trim()).filter(Boolean))];
      const counts = new Map<string, number>();
      await Promise.all(
        names.map(async (name) => {
          const one = await supabase()
            .from("store_products")
            .select("id", { count: "exact", head: true })
            .eq("workspace_id", shop.id ?? "")
            .is("deleted_at", null)
            .eq("collection", name);
          if (typeof one.count === "number") counts.set(name, one.count);
        }),
      );
      setTrueCounts(counts);
      setState("ready");
    } catch (caught) {
      setError(humanError(caught));
      setState("error");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const groups = useMemo(() => {
    const map = new Map<string, Row[]>();
    for (const row of rows) {
      const key = (row.collection ?? "").trim();
      if (!key) continue;
      const list = map.get(key) ?? [];
      list.push(row);
      map.set(key, list);
    }
    return [...map.entries()]
      .map(([name, items]) => ({
        name,
        items,
        live: items.filter((item) => item.active).length,
        priced: items.filter((item) => item.price !== null).length,
        // العدد المعروض هو عدد القاعدة؛ ولو مش معروف بيفضل `null` والشاشة تقول «مش معروف».
        total: trueCounts.get(name) ?? null,
      }))
      .sort((a, b) => b.items.length - a.items.length || a.name.localeCompare(b.name, "ar"));
  }, [rows, trueCounts]);

  const ungrouped = rows.filter((row) => !(row.collection ?? "").trim()).length;

  const call = async (name: string, payload: { action: string; from: string; to?: string }, done: (moved: number) => string) => {
    setBusy(name);
    setNote(null);
    try {
      const token = (await supabase().auth.getSession()).data.session?.access_token ?? "";
      const reply = await fetch("/api/products/collections", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      });
      const body = (await reply.json().catch(() => ({}))) as { ok?: boolean; moved?: number; message?: string };
      if (!reply.ok || !body.ok) {
        setNote({ tone: "error", text: body.message ?? "التعديل مااتحفظش." });
        return;
      }
      setNote({ tone: "success", text: done(body.moved ?? 0) });
      setEditing(null);
      await load();
    } finally {
      setBusy(null);
    }
  };

  /** Put the label back on every product the removal touched, and then ask the database whether it
   *  actually took. The screen is not the witness: a restore that reports success on zero writes is
   *  worse than no undo at all, because the merchant stops looking. */
  const restore = async (target: { name: string; ids: string[] }) => {
    const { name, ids } = target;
    setBusy(name);
    setNote(null);
    try {
      if (!ids.length) {
        setUndo(null);
        setNote({ tone: "error", text: `مفيش منتجات معروفة في «${name}» — مقدرناش نرجّع المجموعة. جرّبي من صفحة المنتجات.` });
        await load();
        return;
      }
      const token = (await supabase().auth.getSession()).data.session?.access_token ?? "";
      let attempted = 0;
      let refused = "";
      for (const id of ids) {
        const reply = await fetch("/api/products/collection", {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
          body: JSON.stringify({ productId: id, collection: name }),
        });
        const body = (await reply.json().catch(() => ({}))) as { ok?: boolean; message?: string };
        attempted += 1;
        if (!reply.ok || !body.ok) {
          refused = body.message ?? "السيرفر رفض الكتابة.";
          break;
        }
      }
      // The write is only believed after a read: `store_products` is the record, this screen is a copy.
      const check = await supabase().from("store_products").select("id,collection").is("deleted_at", null).in("id", ids);
      const rowsBack = check.error ? null : ((check.data ?? []) as { id: string; collection: string | null }[]);
      const back = rowsBack ? rowsBack.filter((row) => (row.collection ?? "").trim() === name).length : null;
      setUndo(null);
      if (back === null) {
        setNote({ tone: "error", text: `بعتنّا ${toArabicDigits(String(attempted))} طلب، ومقدرناش نتأكد من الداتابيز${refused ? ` — ${refused}` : ""}. راجعي قايمة المنتجات قبل ما تعتمدي على الرجوع.` });
      } else if (back === ids.length) {
        setNote({ tone: "success", text: `رجعت مجموعة «${name}» على ${toArabicDigits(String(back))} منتج — متأكدين من الداتابيز.` });
      } else {
        setNote({ tone: "error", text: `رجعت على ${toArabicDigits(String(back))} من ${toArabicDigits(String(ids.length))} منتج${refused ? ` — ${refused}` : ""}. الباقي لسه من غير مجموعة.` });
      }
      await load();
    } finally {
      setBusy(null);
    }
  };

  // The window is 30 seconds and it is shown: a button that vanishes mid-reach is a second trap. When
  // it runs out the screen says so, instead of leaving the merchant thinking the button still works.
  useEffect(() => {
    if (!undo) {
      setUndoLeft(0);
      return;
    }
    const startedAt = Date.now();
    setUndoLeft(UNDO_SECONDS);
    const tick = setInterval(() => {
      const left = UNDO_SECONDS - Math.floor((Date.now() - startedAt) / 1000);
      setUndoLeft(Math.max(0, left));
      if (left <= 0) {
        clearInterval(tick);
        setUndo(null);
        setNote({ tone: "error", text: `الوقت خلص — مجموعة «${undo.name}» اتشالت خلاص.` });
      }
    }, 500);
    return () => clearInterval(tick);
  }, [undo]);

  return (
    <Shell title="المجموعات">
      <PageHeader
        eyebrow="المنتجات"
        title="المجموعات"
        description="المجموعات اللي بتظهر في المتجر وفي قايمة التنقّل، وعدد المنتجات في كل واحدة."
        actions={
          <div className="w-full sm:w-auto">
            <Button kind="secondary" size="sm" full href="/products" prefetch={false}>المنتجات</Button>
          </div>
        }
      />

      <div style={{ display: "grid", gap: "var(--space-4)" }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <Badge tone="neutral">{state === "loading" ? "بنقرا…" : `${toArabicDigits(String(groups.length))} مجموعة`}</Badge>
          {state === "ready" ? (
            <Badge tone="info">
              {(() => {
                // مجموع عدود القاعدة لما تكون معروفة، وعدد الصفوف اللي وصلت لما لأ — والفرق بينهم ظاهر
                // كمان، عشان مايبقاش في قص صامت.
                const known = groups.every((group) => group.total !== null);
                // `known` معناه كل مجموعة عندها عدد من القاعدة، فمفيش `?? 0` هنا: لو واحدة مش معروفة
                // بنروح للفرع التاني بدل ما نجمع صفر مكانها.
                const total = known ? groups.reduce((sum, group) => sum + (group.total as number), 0) : rows.length - ungrouped;
                const loaded = rows.length - ungrouped;
                return total > loaded ? `${toArabicDigits(String(total))} منتج في مجموعات — معروض ${toArabicDigits(String(loaded))}` : `${toArabicDigits(String(total))} منتج في مجموعات`;
              })()}
            </Badge>
          ) : null}
          {state === "ready" && ungrouped ? <Badge tone="warning">{toArabicDigits(String(ungrouped))} من غير مجموعة</Badge> : null}
        </div>

        {state === "error" ? <Banner tone="error" title="قراية المنتجات فشلت">{error}</Banner> : null}
        {note ? <Banner tone={note.tone} onClose={() => setNote(null)}>{note.text}</Banner> : null}
        {undo ? (
          <Banner tone="info" onClose={() => setUndo(null)}>
            <span style={{ display: "inline-flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              {`اتشالت مجموعة «${undo.name}» — تقدر ترجّعها خلال ${toArabicDigits(String(undoLeft))} ثانية.`}
              <Button why={readOnly ? write.why : undefined} kind="secondary" size="sm" loading={busy === undo.name} disabled={readOnly || undoLeft <= 0} onClick={() => void restore({ name: undo.name, ids: undo.ids })}>
                رجّعها
              </Button>
            </span>
          </Banner>
        ) : null}

        {state === "loading" ? (
          <Card title="بنقرا المجموعات">
            <div style={{ display: "grid", gap: 10 }}>
              <Skeleton height={14} width="45%" />
              <Skeleton />
              <Skeleton width="75%" />
            </div>
          </Card>
        ) : null}

        {state === "ready" && !groups.length ? (
          <Card>
            <EmptyState
              art="products"
              title="مفيش مجموعات لسه"
              description="المجموعة بتتكتب على المنتج من شاشة المنتجات — اكتبي «عروض» أو «العناية بالبشرة» في خانة المجموعة، وهتظهر هنا ومعاها صفحتها على المتجر."
              action={<Button size="sm" href="/products" prefetch={false}>افتحي المنتجات</Button>}
            />
          </Card>
        ) : null}

        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: "var(--space-3)" }}>
          {groups.map((group) => (
            <li
              key={group.name}
              className="kit-card"
              style={{ background: "var(--surface-card)", border: "1px solid var(--border-hair)", borderRadius: "var(--radius-card)", boxShadow: "var(--shadow-card)", padding: "var(--space-4)" }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <span style={{ flex: 1, minWidth: 0, fontWeight: 700, fontSize: "var(--text-base)", color: "var(--text-primary)" }}>{group.name}</span>
                {/* العدد من القاعدة. لو مش معروف بنقول «مش معروف» بدل ما نعدّ الصفوف اللي وصلت. */}
                <Badge tone="neutral">{group.total === null ? `${toArabicDigits(String(group.items.length))} منتج (مش متأكد)` : `${toArabicDigits(String(group.total))} منتج`}</Badge>
                <Badge tone={group.live ? "success" : "neutral"}>{`${toArabicDigits(String(group.live))} ظاهر`}</Badge>
                {group.priced < group.items.length ? <Badge tone="warning">{`${toArabicDigits(String(group.items.length - group.priced))} بلا سعر`}</Badge> : null}
              </div>

              <div style={{ marginTop: 8, fontSize: "var(--text-13)", color: "var(--text-secondary)", lineHeight: 1.9 }}>
                {group.items.slice(0, 6).map((item) => item.name).join(" · ")}
                {group.items.length > 6 ? ` · و${toArabicDigits(String(group.items.length - 6))} كمان` : ""}
              </div>

              {editing === group.name ? (
                <div style={{ display: "grid", gap: 8, marginTop: 10, maxWidth: 420 }}>
                  <Input label="اسم المجموعة" value={draft} onChange={setDraft} placeholder="اسم جديد" help="الاسم بيتغيّر على كل منتج في المجموعة مرة واحدة." />
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <Button
                      size="sm"
                      loading={busy === group.name}
                      disabled={readOnly || !draft.trim() || draft.trim() === group.name}
                      // زرار مقفول من غير سبب مكتوب = المستخدم بيدوس ومفيش حاجة بتحصل. السبب جنبه.
                      title={!draft.trim() ? "اكتبي اسم للمجموعة الأول." : draft.trim() === group.name ? "الاسم زي ما هو — غيّريه عشان يتحفظ." : undefined}
                      onClick={() => void call(group.name, { action: "rename", from: group.name, to: draft.trim() }, (moved) => `«${group.name}» بقت «${draft.trim()}» على ${toArabicDigits(String(moved))} منتج.`)}
                    >
                      احفظي الاسم
                    </Button>
                    {!draft.trim() ? (
                      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", alignSelf: "center" }}>اكتبي اسم للمجموعة الأول.</span>
                    ) : null}
                    <Button kind="tertiary" size="sm" onClick={() => setEditing(null)}>إلغاء</Button>
                  </div>
                </div>
              ) : (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
                  <Button why={readOnly ? write.why : undefined} disabled={readOnly}
                    kind="secondary"
                    size="sm"
                    onClick={() => {
                      setEditing(group.name);
                      setDraft(group.name);
                      setNote(null);
                    }}
                  >
                    غيّري الاسم
                  </Button>
                  {confirming === group.name ? null : (
                    <Button why={readOnly ? write.why : undefined} disabled={readOnly} kind="tertiary" size="sm" onClick={() => { setConfirming(group.name); setNote(null); }}>
                      شيل المجموعة
                    </Button>
                  )}
                </div>
              )}
              {confirming === group.name ? (
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginTop: 10, padding: "10px 12px", borderRadius: "var(--radius-field)", background: "var(--surface-sunken)", border: "1px solid var(--border)" }}>
                  <span style={{ fontSize: "var(--text-13)", color: "var(--text-primary)", flex: "1 1 240px", lineHeight: 1.7 }}>
                    {`هتشيل مجموعة «${group.name}» و${toArabicDigits(String(group.items.length))} منتجات هتفضل من غير مجموعة. متأكد؟`}
                  </span>
                  <Button
                    kind="destructive"
                    size="sm"
                    loading={busy === group.name}
                    onClick={() => {
                      setConfirming(null);
                      const ids = group.items.map((item) => item.id);
                      const name = group.name;
                      setUndo({ name, ids });
                      void call(name, { action: "clear", from: name }, (moved) => `المنتجات (${toArabicDigits(String(moved))}) خرجت من «${name}» — المجموعة اتشالت.`);
                    }}
                  >
                    أيوه، شيلها
                  </Button>
                  <Button kind="tertiary" size="sm" onClick={() => setConfirming(null)}>إلغاء</Button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>

        <p style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", margin: 0 }}>
          «شيل المجموعة» بتشيل اللافتة من المنتجات ومابتمسحش منتج.
        </p>
      </div>
    </Shell>
  );
}
