"use client";
// One order, the way the desk needs it: who, where, how much, and the one thing you do next — change
// its status. Every field is the row's own; nothing here is computed from a guess.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { STATUSES, money, statusOf } from "@/lib/orders/status";
import { nextStatuses } from "@/lib/cod/lifecycle";
import { internalReference, waybillText } from "@/lib/orders/waybill";
import { sentence } from "@/lib/ui/messages";

type Order = {
  id: string;
  name: string;
  phone: string;
  governorate: string;
  address: string;
  bundle: string | null;
  status: string;
  created_at: string;
  total: number | null;
  shipping: number | null;
  notes: string | null;
  waybill_no: string | null;
  courier: string | null;
};

type TrailEvent = { id: string; status: string | null; note: string | null; happened_at: string };

function OrderPage() {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === "string" ? params.id : "";
  const [order, setOrder] = useState<Order | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [trail, setTrail] = useState<TrailEvent[]>([]);
  const [courier, setCourier] = useState("");
  const [waybillNo, setWaybillNo] = useState("");
  const [trailNote, setTrailNote] = useState("");
  const [waybillMsg, setWaybillMsg] = useState("");

  const load = useCallback(async () => {
    if (!id) return;
    const { supabase } = await import("@/lib/supabase");
    const { data, error: readError } = await supabase()
      .from("landing_orders")
      .select("id,name,phone,governorate,address,bundle,status,created_at,total,shipping,notes,waybill_no,courier")
      .eq("id", id)
      .maybeSingle();
    if (readError) {
      setError(readError.message);
      return;
    }
    setOrder((data ?? null) as Order | null);
    setCourier((current) => current || String((data as Order | null)?.courier ?? ""));
    setWaybillNo((current) => current || String((data as Order | null)?.waybill_no ?? ""));
    // The parcel's own trail. A read that fails leaves the list empty and says nothing it does not know.
    const { data: events } = await supabase()
      .from("order_tracking_events")
      .select("id,status,note,happened_at")
      .eq("order_id", id)
      .order("happened_at", { ascending: false })
      .limit(50);
    setTrail((events ?? []) as TrailEvent[]);
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  // The move is made by the route, not written onto the row from here: the route is where the state
  // machine lives, and it is what stamps `confirmed_at` / `shipped_at` and counts shipping attempts.
  async function setStatus(next: string) {
    if (!order) return;
    setBusy(true);
    setNote("");
    try {
      const { supabase } = await import("@/lib/supabase");
      const { data: session } = await supabase().auth.getSession();
      const token = session.session?.access_token ?? "";
      const res = await fetch("/api/orders/status", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ orderId: order.id, status: next }),
      });
      const json = (await res.json()) as { ok?: boolean; to?: string; message?: string; code?: string };
      if (!json.ok) {
        setNote(sentence(json.code, json.message));
        return;
      }
      setOrder({ ...order, status: json.to ?? next });
      setNote("اتغيّرت الحالة");
    } catch (caught) {
      setNote(String(caught));
    } finally {
      setBusy(false);
    }
  }

  async function saveWaybill() {
    if (!order) return;
    setBusy(true);
    setWaybillMsg("");
    try {
      const { supabase } = await import("@/lib/supabase");
      const { data: session } = await supabase().auth.getSession();
      const token = session.session?.access_token ?? "";
      const res = await fetch("/api/orders/waybill", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ orderId: order.id, waybillNo, courier, note: trailNote }),
      });
      const json = (await res.json()) as { ok?: boolean; message?: string; code?: string; waybillNo?: string | null; courier?: string | null };
      if (!json.ok) {
        setWaybillMsg(sentence(json.code, json.message));
        return;
      }
      setWaybillMsg("اتحفظت البوليصة");
      setTrailNote("");
      setOrder({ ...order, waybill_no: json.waybillNo ?? order.waybill_no, courier: json.courier ?? order.courier });
      await load();
    } catch (caught) {
      setWaybillMsg(String(caught));
    } finally {
      setBusy(false);
    }
  }

  async function copyWaybill() {
    if (!order) return;
    try {
      await navigator.clipboard.writeText(waybillText(order));
      setWaybillMsg("اتنسخت — الصقها عند شركة الشحن");
    } catch {
      setWaybillMsg("النسخ مش متاح في المتصفح ده — حدد النص من البوليصة تحت.");
    }
  }

  const badge = order ? statusOf(order.status) : null;
  // Only the moves the machine allows: a terminal order offers no button at all.
  const moves = order ? nextStatuses(order.status) : [];

  return (
    <AuthGuard>
      <Shell title="أوردر">
        <Link href="/orders" className="text-xs" style={{ display: "inline-block", marginBottom: 10 }}>→ كل الأوردرات</Link>
        {error && <p className="text-sm" style={{ color: "var(--destructive)" }}>{error}</p>}
        {!order && !error && <p className="text-sm text-muted">بيحمّل…</p>}
        {order && (
          <div style={{ display: "grid", gap: 12 }}>
            <div className="card" style={{ padding: 14, border: "1px solid var(--border)", borderRadius: 12 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 8 }}>
                <strong style={{ fontSize: 16 }}>{order.name}</strong>
                {badge && (
                  <span style={{ fontSize: 11, fontWeight: 800, padding: "2px 8px", borderRadius: 999, color: badge.tone, border: `1px solid ${badge.tone}` }}>
                    {badge.label}
                  </span>
                )}
                <span className="text-xs text-muted" style={{ marginInlineStart: "auto" }} dir="ltr">{order.id.slice(0, 8).toUpperCase()}</span>
              </div>
              <dl style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "6px 12px", fontSize: 13, margin: 0 }}>
                <dt className="text-muted">التليفون</dt>
                <dd style={{ margin: 0, textAlign: "start" }}><a href={`tel:${order.phone}`} dir="ltr" style={{ display: "inline-block" }}>{order.phone}</a></dd>
                <dt className="text-muted">المحافظة</dt>
                <dd style={{ margin: 0 }}>{order.governorate}</dd>
                <dt className="text-muted">العنوان</dt>
                <dd style={{ margin: 0 }}>{order.address}</dd>
                <dt className="text-muted">العرض</dt>
                <dd style={{ margin: 0 }}>{order.bundle || "—"}</dd>
                <dt className="text-muted">الشحن</dt>
                <dd style={{ margin: 0 }}>{order.shipping === null ? "مش مسجّل" : order.shipping === 0 ? "مجاني" : money(order.shipping)}</dd>
                <dt className="text-muted">الإجمالي</dt>
                <dd style={{ margin: 0 }}>{money(order.total)}</dd>
                <dt className="text-muted">التاريخ</dt>
                <dd style={{ margin: 0 }}>{new Date(order.created_at).toLocaleString("ar-EG")}</dd>
                {order.notes && <><dt className="text-muted">ملاحظات</dt><dd style={{ margin: 0 }}>{order.notes}</dd></>}
              </dl>
            </div>

            <div className="card" style={{ padding: 14, border: "1px solid var(--border)", borderRadius: 12 }}>
              <strong style={{ fontSize: 13, display: "block", marginBottom: 8 }}>غيّر الحالة</strong>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {moves.map((key) => {
                  const item = STATUSES.find((entry) => entry.key === key);
                  return (
                    <button key={key} className="chip" disabled={busy} onClick={() => void setStatus(key)} style={{ fontWeight: 600 }}>
                      {item?.label ?? key}
                    </button>
                  );
                })}
                {moves.length === 0 && <span className="text-xs text-muted">الحالة نهائية — مفيش خطوة بعدها.</span>}
              </div>
              {note && <p className="text-xs" style={{ marginTop: 8, color: "var(--muted-foreground, #5b6470)" }}>{note}</p>}
            </div>

            <div className="card" style={{ padding: 14, border: "1px solid var(--border)", borderRadius: 12 }}>
              <strong style={{ fontSize: 13, display: "block", marginBottom: 8 }}>الشحن والتتبع</strong>
              <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
                <label className="text-xs">شركة الشحن
                  <input className="field-input mt-1" value={courier} onChange={(e) => setCourier(e.target.value)} placeholder="اسم الشركة اللي هتاخد الأوردر" />
                </label>
                <label className="text-xs">رقم البوليصة (من شركة الشحن)
                  <input className="field-input mt-1" dir="ltr" value={waybillNo} onChange={(e) => setWaybillNo(e.target.value)} placeholder="سيبه فاضي لو لسه مفيش رقم" />
                </label>
                <label className="text-xs">إيه اللي حصل؟ (اختياري)
                  <input className="field-input mt-1" value={trailNote} onChange={(e) => setTrailNote(e.target.value)} placeholder="كلمتها، مش بترد · العنوان غلط" />
                </label>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
                <button className="btn btn-primary" disabled={busy} onClick={() => void saveWaybill()}>احفظ البوليصة</button>
                <button className="btn btn-quiet" disabled={busy} onClick={() => void copyWaybill()}>انسخ البوليصة</button>
                <button className="btn btn-quiet" disabled={busy} onClick={() => window.print()}>اطبع البوليصة</button>
              </div>
              {waybillMsg && <p className="text-xs" style={{ marginTop: 8, color: "var(--muted-foreground, #5b6470)" }}>{waybillMsg}</p>}
              <p className="text-xs text-muted" style={{ marginTop: 8 }}>
                {order.waybill_no ? (
                  <>الرقم المسجل <span dir="ltr">{order.waybill_no}</span> هو رقم شركة الشحن زي ما كتبته.</>
                ) : (
                  <>
                    لسه مفيش رقم بوليصة من الشركة. البوليصة بتطبع رقمنا الداخلي{" "}
                    <span dir="ltr">{internalReference(order.id, new Date(order.created_at))}</span> — ومكتوب عليها إنه رقمنا، مش رقم الشركة.
                  </>
                )}
              </p>

              <strong style={{ fontSize: 13, display: "block", margin: "14px 0 6px" }}>اللي حصل للأوردر ({trail.length})</strong>
              {trail.length === 0 ? (
                <p className="text-xs text-muted">مفيش أحداث مسجلة لسه — التتبع بيبدأ من أول بوليصة أو تغيير حالة.</p>
              ) : (
                <ol style={{ display: "grid", gap: 6, margin: 0, paddingInlineStart: 18 }}>
                  {trail.map((event) => (
                    <li key={event.id} className="text-xs">
                      <strong>{event.status ? statusOf(event.status).label : "—"}</strong>
                      <span className="text-muted"> · {new Date(event.happened_at).toLocaleString("ar-EG")}</span>
                      {event.note && <span className="text-muted"> · {event.note}</span>}
                    </li>
                  ))}
                </ol>
              )}
            </div>

            <div className="waybill-print" style={{ display: "none" }}>
              <pre style={{ whiteSpace: "pre-wrap", fontSize: 13, margin: 0 }}>{waybillText(order)}</pre>
            </div>
          </div>
        )}
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <OrderPage />;
}
