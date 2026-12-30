"use client";
// One order, in the reference's own arrangement: the number and its two states at the top right, the
// three actions at the top left, then a wide column (products · payment · notes) beside a narrow one
// (customer · source · session). The owner asked to open an order and find the same details in the
// same order, so the cards and their rows follow that screen rather than this project's taste.
//
// What the row does not hold is printed as «مش متسجل». The reference shows a campaign, an IP and a
// session for every order because its storefront records them; an order taken before we recorded
// them has none, and a zero there would be a lie.
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { nextStatuses } from "@/lib/cod/lifecycle";
import {
  NOT_RECORDED,
  PAYMENT_STATES,
  amountCell,
  durationLabel,
  formatAmount,
  orderStateOf,
  arabicStamp,
  orderedAtLine,
  paymentStateOf,
  sessionStamp,
  stampParts,
  riskOf,
} from "@/lib/orders/parity";
import { ACTION_LABEL, actionsFor, badgesOf, blockedNotice, normalizePhone, type BlockAction, type CustomerFlags } from "@/lib/orders/blocklist";
import { waybillText } from "@/lib/orders/waybill";
import { sentence } from "@/lib/ui/messages";

type Order = {
  id: string;
  workspace_id: string | null;
  order_no: number | null;
  name: string;
  phone: string;
  governorate: string;
  address: string;
  bundle: string | null;
  status: string;
  payment_status: string | null;
  total: number | null;
  shipping: number | null;
  quantity: number | null;
  unit_price: number | null;
  notes: string | null;
  notes_shared: boolean | null;
  spam_at: string | null;
  waybill_no: string | null;
  courier: string | null;
  created_at: string;
  viewed_at: string | null;
  ip: string | null;
  ip_country: string | null;
  campaign_source: string | null;
  campaign_name: string | null;
  session_source: string | null;
  session_seconds: number | null;
  sessions: number | null;
  first_seen_at: string | null;
};

type TrailEvent = { id: string; status: string | null; note: string | null; happened_at: string };

function OrderPage() {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === "string" ? params.id : "";
  const [order, setOrder] = useState<Order | null>(null);
  const [trail, setTrail] = useState<TrailEvent[]>([]);
  // A read that failed is not an empty history and not a clean customer. Each one is tracked so the
  // screen can say "not read" instead of a reassuring zero.
  const [trailUnknown, setTrailUnknown] = useState(false);
  const [riskUnknown, setRiskUnknown] = useState(false);
  const [blockedUnknown, setBlockedUnknown] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [draft, setDraft] = useState("");
  const [share, setShare] = useState(false);
  const [menu, setMenu] = useState<"status" | "payment" | "more" | null>(null);
  const [risk, setRisk] = useState({ delivered: 0, returned: 0 });
  const [flags, setFlags] = useState<CustomerFlags>({ blocked: false, spam: false });

  const load = useCallback(async () => {
    if (!id) return;
    const { supabase } = await import("@/lib/supabase");
    const client = supabase();
    const { data, error: readError } = await client
      .from("landing_orders")
      .select(
        "id,workspace_id,order_no,name,phone,governorate,address,bundle,status,payment_status,total,shipping,quantity,unit_price,notes,notes_shared,spam_at,waybill_no,courier,created_at,viewed_at,ip,ip_country,campaign_source,campaign_name,session_source,session_seconds,sessions,first_seen_at",
      )
      .eq("id", id)
      .maybeSingle();
    if (readError) {
      setError(readError.message);
      return;
    }
    const row = (data ?? null) as Order | null;
    setOrder(row);
    setDraft(row?.notes ?? "");
    setShare(Boolean(row?.notes_shared));
    // Opening an order is what turns «جديد» into «تمت المشاهدة» on the desk. Recorded once, and only
    // when it was never recorded — a second open must not move the time it was first read.
    if (row && !row.viewed_at) {
      const stamp = new Date().toISOString();
      await client.from("landing_orders").update({ viewed_at: stamp }).eq("id", id).is("viewed_at", null);
      setOrder({ ...row, viewed_at: stamp });
    }
    const { data: events, error: trailError } = await client
      .from("order_tracking_events")
      .select("id,status,note,happened_at")
      .eq("order_id", id)
      .order("happened_at", { ascending: false })
      .limit(50);
    setTrail((events ?? []) as TrailEvent[]);
    setTrailUnknown(Boolean(trailError));
    if (row) {
      const { data: history, error: historyError } = await client
        .from("order_phone_history")
        .select("delivered,returned")
        .eq("phone", row.phone)
        .eq("workspace_id", row.workspace_id ?? "")
        .maybeSingle();
      const found = (history ?? null) as { delivered: number; returned: number } | null;
      setRisk({ delivered: Number(found?.delivered ?? 0), returned: Number(found?.returned ?? 0) });
      setRiskUnknown(Boolean(historyError));

      // The two marks this screen sets. Read, never written by opening the page: a block is a fact
      // about the number, a spam report is a fact about the order, and neither is assumed.
      const phone = normalizePhone(row.phone);
      const { data: blockedRows, error: blockedError } = await client
        .from("blocked_phones")
        .select("id")
        .eq("workspace_id", row.workspace_id ?? "")
        .eq("phone", phone)
        .limit(1);
      setFlags((current) => ({
        blocked: blockedError ? current.blocked : (blockedRows ?? []).length > 0,
        spam: Boolean(row.spam_at),
      }));
      setBlockedUnknown(Boolean(blockedError));
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function bearer(): Promise<string> {
    const { supabase } = await import("@/lib/supabase");
    const { data } = await supabase().auth.getSession();
    return data.session?.access_token ?? "";
  }

  async function setStatus(next: string) {
    if (!order) return;
    setBusy(true);
    setMenu(null);
    setNote("");
    try {
      const res = await fetch("/api/orders/status", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${await bearer()}` },
        body: JSON.stringify({ orderId: order.id, status: next }),
      });
      const json = (await res.json()) as { ok?: boolean; to?: string; message?: string; code?: string };
      if (!json.ok) {
        setNote(sentence(json.code, json.message));
        return;
      }
      setOrder({ ...order, status: json.to ?? next });
      setNote("اتغيّرت الحالة");
      await load();
    } catch (caught) {
      setNote(String(caught));
    } finally {
      setBusy(false);
    }
  }

  async function setPayment(next: string) {
    if (!order) return;
    setBusy(true);
    setMenu(null);
    setNote("");
    try {
      const res = await fetch("/api/orders/status", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${await bearer()}` },
        body: JSON.stringify({ orderId: order.id, paymentStatus: next }),
      });
      const json = (await res.json()) as { ok?: boolean; message?: string; code?: string };
      if (!json.ok) {
        setNote(sentence(json.code, json.message));
        return;
      }
      setOrder({ ...order, payment_status: next });
      setNote("اتغيّرت حالة الدفع");
    } catch (caught) {
      setNote(String(caught));
    } finally {
      setBusy(false);
    }
  }

  async function saveNote() {
    if (!order) return;
    setBusy(true);
    setNote("");
    try {
      const { supabase } = await import("@/lib/supabase");
      const { error: writeError } = await supabase()
        .from("landing_orders")
        .update({ notes: draft, notes_shared: share })
        .eq("id", order.id);
      if (writeError) {
        setNote(writeError.message);
        return;
      }
      setOrder({ ...order, notes: draft, notes_shared: share });
      setNote("اتحفظت الملاحظة");
    } finally {
      setBusy(false);
    }
  }

  // One call, one mark. The route writes a flag and nothing else; the reply says so, and this screen
  // re-reads the order afterwards so what it shows is what the row holds.
  async function setFlag(action: BlockAction) {
    if (!order) return;
    setBusy(true);
    setNote("");
    try {
      const res = await fetch("/api/orders/block", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${await bearer()}` },
        body: JSON.stringify({ orderId: order.id, action }),
      });
      const json = (await res.json()) as { ok?: boolean; message?: string; code?: string; blocked?: boolean };
      if (!json.ok) {
        setNote(sentence(json.code, json.message));
        return;
      }
      const next: CustomerFlags =
        action === "block" ? { ...flags, blocked: true } : action === "unblock" ? { ...flags, blocked: false } : action === "spam" ? { ...flags, spam: true } : { ...flags, spam: false };
      setFlags(next);
      setNote(
        action === "block"
          ? "الرقم اتحظر — الأوردر نفسه زي ما هو، ومفيش حاجة اتلغت."
          : action === "unblock"
            ? "الحظر اتشال عن الرقم."
            : action === "spam"
              ? "الأوردر اتعلّم سبام."
              : "علامة السبام اتشالت.",
      );
      await load();
    } catch (caught) {
      setNote(String(caught));
    } finally {
      setBusy(false);
    }
  }

  async function copyWaybill() {
    if (!order) return;
    try {
      await navigator.clipboard.writeText(waybillText(order));
      setNote("اتنسخ نص البوليصة");
    } catch {
      setNote("النسخ مش متاح في المتصفح ده.");
    }
    setMenu(null);
  }

  const state = order ? orderStateOf(order.status) : null;
  const pay = order ? paymentStateOf(order.payment_status) : null;
  const moves = order ? nextStatuses(order.status) : [];
  const riskNow = useMemo(() => riskOf(risk), [risk]);
  const actions = actionsFor(flags);

  // The subtotal is only arithmetic on two recorded numbers. When the shipping was never recorded the
  // split is unknown, so the products line shows the total and the shipping row says so.
  const subtotal = order && order.total !== null && order.shipping !== null ? order.total - order.shipping : order?.total ?? null;
  // The line is the order's own parts: what one unit cost times how many went out. When the order
  // never recorded its parts (the older rows), the line falls back to one unit at the recorded sum
  // instead of inventing a price per piece.
  const units = order?.quantity && order.quantity >= 1 ? Math.floor(order.quantity) : 1;
  const unitPrice = order?.unit_price ?? null;
  const itemCount = order ? units : 0;

  return (
    <AuthGuard>
      <Shell title="أوردر">
        <div className="eo-d">
          <style>{DETAIL_CSS}</style>
          {error && <p className="eo-d-error">{error}</p>}
          {!order && !error && <p className="eo-d-muted">بيحمّل…</p>}

          {order && state && pay && (
            <>
              <div className="eo-d-top">
                <div className="eo-d-actions">
                  <div className="eo-d-more">
                    <button type="button" className="eo-d-btn" onClick={() => setMenu(menu === "more" ? null : "more")}>
                      إجراءات أخرى ▾
                    </button>
                    {menu === "more" && (
                      <div className="eo-d-pop" role="menu">
                        <button type="button" onClick={() => { setMenu(null); window.print(); }}>طباعة الطلب</button>
                        <button type="button" onClick={() => void copyWaybill()}>نسخ رقم البوليصة</button>
                        <Link href={`/orders/${order.id}/edit/`}>تعديل بيانات الطلب</Link>
                        <button
                          type="button"
                          className="is-danger"
                          onClick={async () => {
                            if (!window.confirm("هتحذف الأوردر نهائيًا. مفيش رجوع. تأكد؟")) return;
                            const { supabase } = await import("@/lib/supabase");
                            const { error: deleteError } = await supabase().from("landing_orders").delete().eq("id", order.id);
                            if (deleteError) setNote(deleteError.message);
                            else window.location.href = "/orders/";
                          }}
                        >
                          حذف
                        </button>
                      </div>
                    )}
                  </div>
                  <Link href={`/orders/${order.id}/edit/`} className="eo-d-btn">تعديل الطلب</Link>
                  <a
                    className="eo-d-btn eo-d-btn-dark"
                    href={`https://wa.me/${order.phone.replace(/[^0-9]/g, "").replace(/^0/, "20")}?text=${encodeURIComponent(
                      `أهلاً ${order.name}، بنأكد أوردر #${order.order_no ?? ""} — ${order.bundle ?? ""} بإجمالي ${formatAmount(order.total)}. تحب نأكد الشحن؟`,
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <WhatsIcon /> التأكيد عبر واتساب
                  </a>
                </div>

                <div className="eo-d-head">
                  <div className="eo-d-title">
                    <h1>#{order.order_no ?? NOT_RECORDED}</h1>
                    <div className="eo-d-chips">
                      <div className="eo-d-chipwrap">
                        <button
                          type="button"
                          className="eo-d-chip"
                          style={{ background: tint(state.tone), color: state.tone }}
                          onClick={() => setMenu(menu === "status" ? null : "status")}
                          disabled={busy}
                        >
                          <ClockIcon /> {state.label}
                        </button>
                        {menu === "status" && (
                          <div className="eo-d-pop" role="menu" aria-label="حالة الطلب">
                            {moves.length === 0 && <p className="eo-d-pop-empty">الحالة نهائية — مفيش خطوة بعدها.</p>}
                            {moves.map((key) => {
                              const next = orderStateOf(key);
                              return (
                                <button key={key} type="button" onClick={() => void setStatus(key)}>
                                  <span className="eo-d-dot" style={{ background: next.tone }} /> {next.label}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                      <div className="eo-d-chipwrap">
                        <button
                          type="button"
                          className="eo-d-chip"
                          style={{ background: tint(pay.tone), color: pay.tone }}
                          onClick={() => setMenu(menu === "payment" ? null : "payment")}
                          disabled={busy}
                        >
                          <ClockIcon /> {pay.label}
                        </button>
                        {menu === "payment" && (
                          <div className="eo-d-pop" role="menu" aria-label="حالة الدفع">
                            {PAYMENT_STATES.map((item) => (
                              <button key={item.key} type="button" onClick={() => void setPayment(item.key)}>
                                <span className="eo-d-dot" style={{ background: item.tone }} /> {item.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      {badgesOf(flags).map((badge) => (
                        <span key={badge.key} className="eo-d-chip" style={{ background: badge.background, color: badge.tone }}>
                          {badge.label}
                        </span>
                      ))}
                    </div>
                  </div>
                  <p className="eo-d-when">{orderedAtLine(order.created_at)}</p>
                </div>
              </div>

              {note && <p className="eo-d-note">{note}</p>}

              <div className="eo-d-grid">
                <div className="eo-d-main">
                  <section className="eo-d-card">
                    <header>
                      <h3>المنتجات · {itemCount}</h3>
                    </header>
                    <div className="eo-d-line">
                      <span className="eo-d-thumb" aria-hidden>{(order.bundle || "طلب من صفحة الهبوط").trim().charAt(0)}</span>
                      <span className="eo-d-line-name">{order.bundle || "طلب من صفحة الهبوط"}</span>
                      <span className="eo-d-line-qty">
                        {units} × {amountCell(unitPrice ?? subtotal)}
                      </span>
                      <span className="eo-d-line-total">{amountCell(order.total)}</span>
                    </div>
                  </section>

                  <section className="eo-d-card">
                    <header>
                      <h3>الدفع</h3>
                      <span className="eo-d-tag">الدفع عند الاستلام</span>
                    </header>
                    <div className="eo-d-rows">
                      <div className="eo-d-row">
                        <span className="eo-d-k">المجموع الفرعي</span>
                        <span className="eo-d-m">{itemCount} المنتجات</span>
                        <span className="eo-d-v">{amountCell(subtotal)}</span>
                      </div>
                      <div className="eo-d-row">
                        <span className="eo-d-k">رسوم التوصيل</span>
                        <span className="eo-d-m">{order.shipping === null ? NOT_RECORDED : order.shipping === 0 ? "شحن مجاني" : ""}</span>
                        <span className="eo-d-v">{order.shipping === null ? "" : amountCell(order.shipping)}</span>
                      </div>
                      <div className="eo-d-row">
                        <span className="eo-d-k">الخصم</span>
                        <span className="eo-d-m">لا يوجد كوبون</span>
                        <span className="eo-d-v">لا يوجد خصم</span>
                      </div>
                      <div className="eo-d-row eo-d-total">
                        <span className="eo-d-k">الاجمالي</span>
                        <span className="eo-d-m" />
                        <span className="eo-d-v">{amountCell(order.total)}</span>
                      </div>
                    </div>
                  </section>

                  <section className="eo-d-card">
                    <header>
                      <h3>ملاحظات الطلب</h3>
                    </header>
                    <div className="eo-d-notes">
                      <textarea
                        className="eo-d-area"
                        value={draft}
                        onChange={(event) => setDraft(event.target.value)}
                        placeholder="اكتب ملاحظة…"
                        rows={3}
                      />
                      <div className="eo-d-notes-foot">
                        <label className="eo-d-switch">
                          <input type="checkbox" checked={share} onChange={(event) => setShare(event.target.checked)} />
                          <span>اظهار الملاحظة للعميل</span>
                        </label>
                        <button type="button" className="eo-d-btn" disabled={busy} onClick={() => void saveNote()}>نشر</button>
                      </div>
                    </div>
                  </section>

                  <section className="eo-d-card">
                    <header>
                      <h3>سجل الأوردر ({trail.length})</h3>
                    </header>
                    {trail.length === 0 ? (
                      <p className="eo-d-muted eo-d-pad">
                        {trailUnknown
                          ? "سجل الأوردر مش مقروء دلوقتي — ده مش معناه إن مفيش أحداث. أعد تحميل الصفحة."
                          : "مفيش أحداث مسجلة لسه — التتبع بيبدأ من أول تغيير حالة أو بوليصة."}
                      </p>
                    ) : (
                      <ol className="eo-d-trail">
                        {trail.map((event) => (
                          <li key={event.id}>
                            <b>{event.status ? orderStateOf(event.status).label : "—"}</b>
                            <span> · {arabicStamp(event.happened_at)}</span>
                            {event.note && <span> · {event.note}</span>}
                          </li>
                        ))}
                      </ol>
                    )}
                  </section>
                </div>

                <div className="eo-d-side">
                  <section className="eo-d-card">
                    <header>
                      <h3>بيانات العميل</h3>
                    </header>
                    <div className="eo-d-cust">
                      <div className="eo-d-field">
                        <span className="eo-d-icon" aria-hidden><PersonIcon /></span>
                        <span className="eo-d-strong">{order.name}</span>
                      </div>
                      <p className="eo-d-label">بيانات التواصل</p>
                      <div className="eo-d-field">
                        <span className="eo-d-icon" aria-hidden><PhoneIcon /></span>
                        <a className="eo-d-phone" href={`tel:${order.phone}`} dir="ltr">{order.phone}</a>
                      </div>
                      <div className="eo-d-riskrow">
                        <span className="eo-d-label" style={{ margin: 0 }}>نسبة التسليم للعميل</span>
                        <span className="eo-d-risk" style={{ color: riskUnknown ? "#616161" : riskNow.tone }}>
                          {riskUnknown ? "مش مقروء" : riskNow.label}
                        </span>
                      </div>
                      <span className="eo-d-dashes">
                        {[0, 1, 2, 3, 4].map((index) => (
                          <i key={index} style={{ background: !riskUnknown && index < dashes(riskNow.level) ? riskNow.tone : "#E3E8EF" }} />
                        ))}
                      </span>
                      <p className="eo-d-label">عنوان الشحن</p>
                      <div className="eo-d-field">
                        <span className="eo-d-icon" aria-hidden><PinIcon /></span>
                        <span>
                          <span className="eo-d-block">{order.address}</span>
                          <span className="eo-d-block">{order.governorate}</span>
                          <span className="eo-d-block" dir="ltr">{order.phone}</span>
                        </span>
                      </div>

                      <div className="eo-d-flags">
                        <button type="button" className="eo-d-btn" disabled={busy} onClick={() => void setFlag(actions.spam)}>
                          {ACTION_LABEL[actions.spam]}
                        </button>
                        <button type="button" className="eo-d-btn" disabled={busy} onClick={() => void setFlag(actions.block)}>
                          {ACTION_LABEL[actions.block]}
                        </button>
                      </div>
                      {blockedNotice(flags) && <p className="eo-d-blocked">{blockedNotice(flags)}</p>}
                      {blockedUnknown && (
                        <p className="eo-d-muted" style={{ fontSize: 11, marginTop: 6 }}>
                          حالة الحظر مش مقروءة دلوقتي — ده مش معناه إن الرقم مش محظور.
                        </p>
                      )}
                    </div>
                  </section>

                  <section className="eo-d-card">
                    <header>
                      <h3>مصدر الطلب</h3>
                    </header>
                    <div className="eo-d-rows eo-d-rows-side">
                      <div className="eo-d-row"><span className="eo-d-k">مصدر الحملة</span><span className="eo-d-v">{order.campaign_source || NOT_RECORDED}</span></div>
                      <div className="eo-d-row"><span className="eo-d-k">اسم الحملة</span><span className="eo-d-v">{order.campaign_name || NOT_RECORDED}</span></div>
                      <div className="eo-d-row"><span className="eo-d-k">IP</span><span className="eo-d-v" dir="ltr">{order.ip || NOT_RECORDED}</span></div>
                      <div className="eo-d-row"><span className="eo-d-k">الدولة</span><span className="eo-d-v">{order.ip_country ? order.ip_country.toUpperCase() : NOT_RECORDED}</span></div>
                    </div>
                  </section>

                  <section className="eo-d-card">
                    <header>
                      <h3>تفاصيل الجلسة</h3>
                    </header>
                    <div className="eo-d-rows eo-d-rows-side">
                      <div className="eo-d-row">
                        <span className="eo-d-k">زيارة متجرك من</span>
                        <span className="eo-d-v">
                          {order.session_source ? <span className="eo-d-link">{order.session_source}</span> : NOT_RECORDED}
                        </span>
                      </div>
                      <div className="eo-d-row"><span className="eo-d-k">الوقت المستغرق في الشراء</span><span className="eo-d-v">{durationLabel(order.session_seconds)}</span></div>
                      <div className="eo-d-row"><span className="eo-d-k">عدد الجلسات</span><span className="eo-d-v">{order.sessions ?? NOT_RECORDED}</span></div>
                      <div className="eo-d-row"><span className="eo-d-k">اول زيارة في</span><span className="eo-d-v">{order.first_seen_at ? sessionStamp(order.first_seen_at) : NOT_RECORDED}</span></div>
                      <div className="eo-d-row"><span className="eo-d-k">اول طلب في</span><span className="eo-d-v">{sessionStamp(order.created_at)}</span></div>
                      <div className="eo-d-row"><span className="eo-d-k">الصفحات التي زارها</span><span className="eo-d-v">{NOT_RECORDED}</span></div>
                    </div>
                  </section>
                </div>
              </div>

              <div className="eo-d-print">
                <pre style={{ whiteSpace: "pre-wrap", fontSize: 13, margin: 0 }}>{waybillText(order)}</pre>
              </div>
            </>
          )}
        </div>
      </Shell>
    </AuthGuard>
  );
}

function dashes(level: string): number {
  if (level === "low") return 5;
  if (level === "moderate") return 3;
  if (level === "high") return 1;
  return 0;
}

function tint(hex: string): string {
  const value = hex.replace("#", "");
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, 0.1)`;
}

// The three marks the customer card wears, drawn as lines like the reference's, not as emoji: an emoji
// carries its own colour and size and cannot follow the row it sits in.
function PersonIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <circle cx="12" cy="8" r="3.4" />
      <path d="M5 20c0-3.6 3.1-5.6 7-5.6s7 2 7 5.6" />
    </svg>
  );
}
function PhoneIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <path d="M6.5 3h3l1.5 4-2 1.5a11 11 0 0 0 5.5 5.5l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.5 5.2 2 2 0 0 1 6.5 3Z" />
    </svg>
  );
}
function PinIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <path d="M12 21s6.5-6.1 6.5-10.5a6.5 6.5 0 1 0-13 0C5.5 14.9 12 21 12 21Z" />
      <circle cx="12" cy="10.2" r="2.3" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

function WhatsIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
      <path d="M21 12a9 9 0 1 1-4.2-7.6L21 3l-1.4 4.2A8.9 8.9 0 0 1 21 12Z" />
      <path d="M8.5 9.5c0 3 2 5 5 5 .6 0 1.4-.6 1.4-1.2l-1.7-.9-.9.9c-1-.4-1.7-1.1-2.1-2.1l.9-.9-.9-1.7c-.6 0-1.2.8-1.2 1.4Z" />
    </svg>
  );
}

// The reference's detail measurements: 606px wide column, 320px side column, 12px cards on the same
// border, 13.5px/600 section titles, 12.5px grey labels beside 13px values.
const DETAIL_CSS = `
.eo-d { display: flex; flex-direction: column; gap: 12px; color: #303030; }
/* The reference puts the order number and its two states on the right and the three actions on the
   left. The markup keeps the title first (it is what the page is about); row-reverse puts the title on
   the right where the reference has it. */
.eo-d-top { display: flex; flex-direction: row-reverse; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.eo-d-actions { display: flex; gap: 8px; align-items: center; }
.eo-d-more { position: relative; }
.eo-d-btn { display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 5px 12px; border-radius: 8px; border: 1px solid #CDD5DF; background: #fff; color: #303030; font-size: 13px; font-weight: 600; text-decoration: none; cursor: pointer; font-family: inherit; }
.eo-d-btn-dark { background: #303030; color: #fff; border-color: #303030; }
.eo-d-btn:disabled { opacity: .5; cursor: not-allowed; }
.eo-d-pop { position: absolute; top: 38px; right: 0; z-index: 40; background: #fff; border: 1px solid #E3E8EF; border-radius: 10px; box-shadow: 0 12px 28px rgba(16,24,40,0.14); padding: 6px; min-width: 200px; }
.eo-d-pop button, .eo-d-pop a { display: flex; align-items: center; gap: 8px; width: 100%; border: 0; background: transparent; padding: 8px 10px; border-radius: 8px; font-size: 13px; font-family: inherit; color: #303030; text-align: right; cursor: pointer; text-decoration: none; }
.eo-d-pop button:hover, .eo-d-pop a:hover { background: #F7F9FB; }
.eo-d-pop .is-danger { color: #D72C0D; }
.eo-d-pop-empty { margin: 0; padding: 8px 10px; font-size: 12.5px; color: #616161; }
.eo-d-dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
.eo-d-head { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; }
.eo-d-title { display: flex; align-items: center; gap: 8px; }
.eo-d-title h1 { font-size: 20px; font-weight: 700; margin: 0; }
.eo-d-chips { display: flex; gap: 6px; }
.eo-d-chipwrap { position: relative; }
.eo-d-chip { display: inline-flex; align-items: center; gap: 4px; height: 26px; padding: 0 12px; border: 0; border-radius: 8px; font-size: 12.5px; font-weight: 500; cursor: pointer; font-family: inherit; }
.eo-d-when { margin: 0; font-size: 12.5px; color: #616161; }
.eo-d-note { margin: 0; font-size: 12.5px; color: #616161; }
.eo-d-error { margin: 0; font-size: 13px; color: #BD1F13; }
.eo-d-muted { color: #616161; font-size: 13px; margin: 0; }
.eo-d-pad { padding: 12px 16px; }
.eo-d-grid { display: grid; grid-template-columns: minmax(0, 606px) 320px; gap: 16px; align-items: start; }
.eo-d-main { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.eo-d-side { display: flex; flex-direction: column; gap: 12px; }
.eo-d-card { background: #fff; border: 1px solid #E3E8EF; border-radius: 12px; box-shadow: 0 1px 0 rgba(26,26,26,0.07), 0 1px 2px rgba(26,26,26,0.04); }
.eo-d-card > header { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 12px 16px; border-bottom: 1px solid #E3E8EF; }
.eo-d-card > header h3 { margin: 0; font-size: 13.5px; font-weight: 600; }
.eo-d-tag { border: 1px solid #CDD5DF; border-radius: 6px; font-size: 11px; padding: 2px 8px; color: #303030; }
.eo-d-line { display: flex; align-items: center; gap: 12px; padding: 14px 16px; }
.eo-d-thumb { width: 48px; height: 48px; border-radius: 8px; background: rgba(14,164,79,0.1); color: #0EA44F; display: inline-flex; align-items: center; justify-content: center; font-size: 18px; font-weight: 700; flex: 0 0 auto; }
.eo-d-line-name { font-size: 13px; flex: 1; min-width: 0; }
.eo-d-line-qty { font-size: 13px; color: #616161; }
.eo-d-line-total { font-size: 13px; font-weight: 600; }
.eo-d-rows { display: flex; flex-direction: column; gap: 8px; padding: 14px 16px; }
.eo-d-rows-side { padding: 12px 16px; }
.eo-d-row { display: grid; grid-template-columns: 1fr auto auto; gap: 10px; align-items: center; font-size: 13px; }
.eo-d-rows-side .eo-d-row { grid-template-columns: 1fr auto; }
.eo-d-k { color: #303030; }
.eo-d-m { color: #616161; font-size: 12.5px; }
.eo-d-v { color: #303030; font-weight: 500; }
.eo-d-total { border-top: 1px solid #E3E8EF; padding-top: 10px; margin-top: 2px; }
.eo-d-total .eo-d-k, .eo-d-total .eo-d-v { font-size: 14px; font-weight: 700; }
.eo-d-notes { padding: 14px 16px; display: flex; flex-direction: column; gap: 10px; }
.eo-d-area { border: 1px solid #E3E8EF; border-radius: 10px; padding: 10px 12px; font-family: inherit; font-size: 13px; resize: vertical; }
.eo-d-notes-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.eo-d-switch { display: inline-flex; align-items: center; gap: 8px; font-size: 12.5px; color: #616161; }
.eo-d-cust { padding: 14px 16px; display: flex; flex-direction: column; gap: 8px; }
.eo-d-flags { display: flex; gap: 8px; margin-top: 6px; }
.eo-d-flags .eo-d-btn { flex: 1; justify-content: center; font-size: 12.5px; padding: 5px 8px; }
.eo-d-blocked { margin: 0; font-size: 12px; color: #BD1F13; background: rgba(189, 31, 19, 0.07); border-radius: 8px; padding: 8px 10px; }
.eo-d-field { display: flex; align-items: flex-start; gap: 8px; font-size: 13px; }
.eo-d-icon { width: 16px; color: #98A2B3; flex: 0 0 auto; display: inline-flex; align-items: center; }
.eo-d-strong { font-weight: 600; }
.eo-d-phone { color: #0ABB45; font-weight: 600; text-decoration: none; font-size: 13px; }
.eo-d-label { margin: 0; font-size: 12px; font-weight: 600; color: #616161; }
.eo-d-riskrow { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.eo-d-risk { font-size: 12px; font-weight: 500; }
.eo-d-dashes { display: inline-flex; gap: 3px; }
.eo-d-dashes i { width: 24px; height: 4px; border-radius: 2px; display: inline-block; }
.eo-d-block { display: block; font-size: 13px; }
.eo-d-link { background: rgba(36,99,235,0.08); color: #2463EB; border-radius: 6px; padding: 2px 8px; font-size: 13px; font-weight: 600; }
.eo-d-trail { margin: 0; padding: 12px 16px 14px; list-style: none; display: flex; flex-direction: column; gap: 6px; font-size: 12.5px; color: #616161; }
.eo-d-print { display: none; }
@media print {
  .eo-d-top, .eo-d-grid { display: none !important; }
  .eo-d-print { display: block; }
}
@media (max-width: 1100px) {
  .eo-d-grid { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 720px) {
  /* The five-bar meter reads as a broken dashed line at this width, so the words carry it alone. */
  .eo-d-dashes { display: none; }
}
`;

export default function Page() {
  return <OrderPage />;
}
