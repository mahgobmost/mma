"use client";
// One customer: every order behind the number on the list, in one place.
//
// There is still no customers table. The phone is the key the orders already share, so this page is a
// view of those rows — no record is created by opening it, and nothing here is inferred beyond what
// the orders themselves say. The delivery rate counts only orders whose outcome is settled: a parcel
// still on its way is not a success and not a failure.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Shell } from "../../../components/shell";
import { supabase } from "@/lib/supabase";
import { arabicStamp, amountCell, orderStateOf, paymentStateOf } from "@/lib/orders/parity";
import { toArabicDigits } from "@/lib/text/digits";
import { normalizePhone } from "@/lib/orders/blocklist";
import { collectedAmountOf, isCollectedStatus, isLostStatus, netCollected } from "@/lib/cod/revenue";
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { Badge, Banner, Card, EmptyState, PageHeader, Table } from "@/components/ui/kit";
import { humanError } from "@/lib/ui/error-text";

type OrderRow = {
  id: string;
  order_no: number | null;
  name: string;
  phone: string;
  governorate: string;
  address: string;
  bundle: string | null;
  total: number | null;
  status: string;
  payment_status: string | null;
  /** What the courier actually handed over, when it was written down. */
  cod_collected?: number | null;
  created_at: string;
};


export default function CustomerPage() {
  const params = useParams<{ phone: string }>();
  const raw = typeof params?.phone === "string" ? decodeURIComponent(params.phone) : "";
  const key = normalizePhone(raw);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [refunds, setRefunds] = useState<Array<{ order_id: string; amount: number | null }>>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      if (!key) {
        setState("ready");
        return;
      }
      // The window is the newest 500 orders, and the page says so instead of pretending it is the
      // whole archive. The comparison is on the normalised number because the same customer types it
      // with and without the leading zero.
      // One shop's orders: the same phone number can belong to a customer of two stores, and this
      // page is about one of them.
      const client = supabase();
      const workspace = await activeWorkspaceId(client as unknown as Parameters<typeof activeWorkspaceId>[0]);
      if (!workspace.id) {
        setError("مفيش مساحة عمل على الحساب ده.");
        setState("error");
        return;
      }
      const read = await client
        .from("landing_orders")
        .select("id,order_no,name,phone,governorate,address,bundle,total,status,payment_status,cod_collected,created_at")
        .eq("workspace_id", workspace.id)
        .order("created_at", { ascending: false })
        .limit(500);
      if (read.error) {
        setError(humanError(read.error));
        setState("error");
        return;
      }
      const mine = ((read.data ?? []) as OrderRow[]).filter((row) => normalizePhone(row.phone) === key);
      setOrders(mine);
      // The refunds against these orders only: the page is about one customer, and a shop-wide refund
      // total would be somebody else's money.
      if (mine.length) {
        const refundRows = await client
          .from("store_returns")
          .select("order_id,amount")
          .eq("workspace_id", workspace.id)
          .eq("status", "refunded")
          .in("order_id", mine.slice(0, 100).map((row) => row.id));
        const ids = new Set(mine.map((row) => row.id));
        setRefunds(((refundRows.data ?? []) as Array<{ order_id: string; amount: number | null }>).filter((row) => ids.has(row.order_id)));
      } else {
        setRefunds([]);
      }
      setState("ready");
    })();
  }, [key]);

  const stats = useMemo(() => {
    let delivered = 0;
    let lost = 0;
    let open = 0;
    let collected = 0;
    for (const order of orders) {
      // The one definition of «اتسلّم» and «ملغي», from `lib/cod/revenue.ts`: the delivery rate on this
      // card and the delivery rate on the reports are counting the same orders.
      if (isCollectedStatus(order.status)) {
        delivered += 1;
        collected += collectedAmountOf({ status: order.status, total: order.total, collected: order.cod_collected ?? null }) ?? 0;
      } else if (isLostStatus(order.status)) lost += 1;
      else open += 1;
    }
    const settled = delivered + lost;
    // The same three parts the reports print: what came in, what went back, what stayed.
    const money = netCollected(
      orders.map((order) => ({ status: order.status, total: order.total, collected: order.cod_collected ?? null })),
      refunds,
    );
    return { delivered, lost, open, collected: money.net ?? collected, collectedGross: money.collected ?? collected, refunded: money.refunded, settled, rate: settled ? Math.round((delivered / settled) * 100) : null };
  }, [orders]);

  const latest = orders[0];

  return (
    <Shell title="عميل">
      <PageHeader
        eyebrow="العملاء"
        title={latest?.name ?? "عميل"}
        description={
          latest
            ? `${latest.phone}${latest.governorate ? ` · ${latest.governorate}` : ""} · ${toArabicDigits(String(orders.length))} أوردر`
            : "شوف كل أوردرات الرقم ده في مكان واحد."
        }
        actions={
          <Link
            href="/customers"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              height: 36,
              padding: "0 14px",
              borderRadius: "var(--radius-field)",
              border: "1px solid var(--border-default)",
              background: "var(--surface-card)",
              color: "var(--text-primary)",
              fontSize: "var(--text-13)",
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            → كل العملاء
          </Link>
        }
      />

      <div style={{ display: "grid", gap: "var(--space-4)", minWidth: 0 }}>
        {state === "error" ? <Banner tone="error" title="القراءة ماحصلتش">{error}</Banner> : null}

        {state === "loading" ? (
          <p style={{ fontSize: "var(--text-13)", color: "var(--text-muted)" }}>بندوّر على الأوردرات…</p>
        ) : null}

        {state === "ready" && !orders.length ? (
          <Card>
            <EmptyState
              art="customers"
              title={`مفيش أوردرات على الرقم ${raw}`}
              description="القايمة من آخر 500 أوردر، فممكن يكون الأوردر أقدم من كده."
            />
          </Card>
        ) : null}

        {latest ? (
          <>
            <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}>
              <Cell label="الأوردرات" value={toArabicDigits(String(orders.length))} />
              <Cell label="اتسلّمت" value={toArabicDigits(String(stats.delivered))} />
              <Cell label="اتلغت أو ارتجعت" value={toArabicDigits(String(stats.lost))} />
              <Cell label="لسه شغالة" value={toArabicDigits(String(stats.open))} />
              <Cell
                label="نسبة التسليم"
                value={stats.rate === null ? "—" : `${toArabicDigits(String(stats.rate))}%`}
                hint={stats.settled ? `من ${toArabicDigits(String(stats.settled))} أوردر محسوم` : "مفيش أوردر محسوم لسه"}
              />
              <Cell label="محصّل فعليًا (الصافي)" value={amountCell(stats.collected)} hint={`اتحصّل ${amountCell(stats.collectedGross)} · مردود ${amountCell(stats.refunded)}`} />
            </div>

            <Card title={`أوردرات ${latest.name}`} description={`${toArabicDigits(String(orders.length))} أوردر · الأحدث الأول`} padding="0">
              <Table<OrderRow>
                rows={orders}
                empty={<EmptyState art="orders" title="مفيش أوردرات" />}
                columns={[
                  {
                    key: "no",
                    label: "الأوردر",
                    width: 110,
                    render: (order) => (
                      <Link href={`/orders/${order.id}`} style={{ fontWeight: 700, color: "var(--accent-text)", textDecoration: "none" }}>
                        {order.order_no ? `#${toArabicDigits(String(order.order_no))}` : "—"}
                      </Link>
                    ),
                  },
                  { key: "bundle", label: "الطلب", render: (order) => order.bundle ?? "طلب من صفحة الهبوط" },
                  {
                    key: "date",
                    label: "التاريخ",
                    width: 150,
                    render: (order) => (
                      <span style={{ color: "var(--text-muted)" }}>{arabicStamp(order.created_at) || "—"}</span>
                    ),
                  },
                  {
                    key: "status",
                    label: "الحالة",
                    width: 130,
                    render: (order) => {
                      const st = orderStateOf(order.status ?? "");
                      const tone = st.label.includes("تسل") ? "success" : st.label.includes("لغ") || st.label.includes("رجع") ? "error" : "info";
                      return <Badge tone={tone as "success" | "error" | "info"}>{st.label}</Badge>;
                    },
                  },
                  {
                    key: "pay",
                    label: "الدفع",
                    width: 120,
                    render: (order) => (
                      <span style={{ color: "var(--text-muted)" }}>{paymentStateOf(order.payment_status).label}</span>
                    ),
                  },
                  {
                    key: "total",
                    label: "الإجمالي",
                    align: "end",
                    width: 120,
                    render: (order) => (
                      <strong style={{ fontVariantNumeric: "tabular-nums", color: "var(--text-primary)" }}>{amountCell(order.total)}</strong>
                    ),
                  },
                ]}
              />
            </Card>
            <p style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
              القايمة من آخر 500 أوردر — أي أوردر أقدم من كده مش هيظهر هنا. نسبة التسليم بتحسب الأوردرات المحسومة بس.
            </p>
          </>
        ) : null}
      </div>
    </Shell>
  );
}

function Cell({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div
      className="kit-card"
      style={{
        background: "var(--surface-card)",
        border: "1px solid var(--border-hair)",
        borderRadius: "var(--radius-card)",
        padding: "12px 14px",
        display: "grid",
        gap: 2,
      }}
    >
      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{label}</span>
      <strong style={{ fontSize: "var(--text-xl)", color: "var(--text-primary)", fontVariantNumeric: "tabular-nums" }}>{value}</strong>
      {hint ? <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{hint}</span> : null}
    </div>
  );
}
