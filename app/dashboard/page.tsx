"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";

type Client = { id: string; name: string; country: string | null; currency: string | null };
type Project = { id: string; client_id: string; product_name: string; country: string; status: string; created_at: string };

const STATUS: Record<string, { label: string; tone: string }> = {
  draft: { label: "مسودة", tone: "" },
  active: { label: "شغال", tone: "ok" },
  archived: { label: "مؤرشف", tone: "" },
};

function Dashboard() {
  const [clients, setClients] = useState<Client[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [clientName, setClientName] = useState("");
  const [country, setCountry] = useState("مصر");
  const [currency, setCurrency] = useState("EGP");
  const [productName, setProductName] = useState("");
  const [clientId, setClientId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [showForms, setShowForms] = useState(false);

  const load = useCallback(async () => {
    const sb = supabase();
    const { data: cl, error: e1 } = await sb.from("clients").select("id,name,country,currency").is("deleted_at", null).order("created_at");
    const { data: pr, error: e2 } = await sb.from("projects").select("id,client_id,product_name,country,status,created_at").is("deleted_at", null).order("created_at", { ascending: false });
    if (e1 || e2) setError("مقدرناش نقرأ البيانات. تأكد إن الميجريشن متطبق.");
    setClients((cl ?? []) as Client[]);
    setProjects((pr ?? []) as Project[]);
  }, []);

  useEffect(() => { load(); }, [load]);

  const clientNames = useMemo(() => {
    const map = new Map<string, string>();
    clients.forEach((c) => map.set(c.id, c.name));
    return map;
  }, [clients]);

  async function addClient(e: React.FormEvent) {
    e.preventDefault();
    if (!clientName.trim()) return;
    const { error } = await supabase().from("clients").insert({ name: clientName.trim(), country, currency });
    if (error) setError(error.message); else { setClientName(""); load(); }
  }

  async function addProject(e: React.FormEvent) {
    e.preventDefault();
    if (!productName.trim() || !clientId) return;
    const { error } = await supabase().from("projects").insert({ client_id: clientId, product_name: productName.trim(), country });
    if (error) setError(error.message); else { setProductName(""); load(); }
  }

  return (
    <Shell title="المشاريع">
      {error && <p className="mb-6 border border-line px-3 py-2 text-sm" style={{ color: "var(--danger)" }}>{error}</p>}

      <div className="mb-10 grid grid-cols-2 gap-8 sm:grid-cols-4">
        <div>
          <div className="stat-label">العملاء</div>
          <div className="stat-value mt-1">{clients.length}</div>
        </div>
        <div>
          <div className="stat-label">المشاريع</div>
          <div className="stat-value mt-1">{projects.length}</div>
        </div>
        <div>
          <div className="stat-label">مسودات</div>
          <div className="stat-value mt-1">{projects.filter((p) => p.status === "draft").length}</div>
        </div>
        <div>
          <div className="stat-label">نشطة</div>
          <div className="stat-value mt-1">{projects.filter((p) => p.status === "active").length}</div>
        </div>
      </div>

      <div className="mb-4 flex items-center justify-between">
        <h2>قائمة المشاريع</h2>
        <button onClick={() => setShowForms((v) => !v)} className="btn">
          {showForms ? "إغلاق" : clients.length ? "عميل أو مشروع جديد" : "أول عميل"}
        </button>
      </div>

      {projects.length === 0 ? (
        <div className="empty">
          <p className="empty-title">مفيش مشاريع بعد</p>
          <p className="empty-hint">ابدأ بعميل، وبعده مشروع منتج — كل مشروع له براند برين لوحده.</p>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <table className="table">
            <thead>
              <tr>
                <th>المشروع</th>
                <th>العميل</th>
                <th className="hidden sm:table-cell">البلد</th>
                <th>الحالة</th>
                <th className="num hidden sm:table-cell">أُنشئ</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((p) => {
                const st = STATUS[p.status] ?? { label: p.status, tone: "" };
                return (
                  <tr key={p.id}>
                    <td>
                      <Link href={`/project/?id=${p.id}`} className="font-medium underline-offset-4 hover:underline" style={{ color: "var(--ink)" }}>
                        {p.product_name}
                      </Link>
                    </td>
                    <td className="text-muted">{clientNames.get(p.client_id) ?? "—"}</td>
                    <td className="hidden text-muted sm:table-cell">{p.country}</td>
                    <td><span className="status" data-tone={st.tone}>{st.label}</span></td>
                    <td className="num hidden text-muted sm:table-cell">{new Date(p.created_at).toLocaleDateString("ar-EG")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {showForms && (
        <div className="mt-10 grid gap-6 md:grid-cols-2">
          <section className="panel">
            <h3 className="mb-4">عميل جديد</h3>
            <form onSubmit={addClient} className="flex flex-col gap-4">
              <div>
                <label className="field-label" htmlFor="client-name">اسم العميل</label>
                <input id="client-name" className="field-input" value={clientName} onChange={(e) => setClientName(e.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="field-label" htmlFor="client-country">البلد</label>
                  <input id="client-country" className="field-input" value={country} onChange={(e) => setCountry(e.target.value)} />
                </div>
                <div>
                  <label className="field-label" htmlFor="client-currency">العملة</label>
                  <input id="client-currency" className="field-input" value={currency} onChange={(e) => setCurrency(e.target.value)} dir="ltr" />
                </div>
              </div>
              <button className="btn btn-primary self-start">إضافة عميل</button>
            </form>

            {clients.length > 0 && (
              <div className="mt-6 border-t border-line pt-4">
                <div className="stat-label mb-2">العملاء المسجلين</div>
                <ul className="text-sm">
                  {clients.map((c) => (
                    <li key={c.id} className="flex items-center justify-between border-b border-line py-2 last:border-0">
                      <span>{c.name}</span>
                      <span className="text-xs text-muted">{c.country ?? "—"} · {c.currency ?? "—"}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section className="panel">
            <h3 className="mb-4">مشروع جديد</h3>
            {clients.length === 0 ? (
              <div className="empty">
                <p className="empty-title">محتاج عميل الأول</p>
                <p className="empty-hint">كل مشروع تابع لعميل — ضيف عميل من الفورم المجاور.</p>
              </div>
            ) : (
              <form onSubmit={addProject} className="flex flex-col gap-4">
                <div>
                  <label className="field-label" htmlFor="product-name">اسم المنتج</label>
                  <input id="product-name" className="field-input" value={productName} onChange={(e) => setProductName(e.target.value)} />
                </div>
                <div>
                  <label className="field-label" htmlFor="project-client">العميل</label>
                  <select id="project-client" className="field-input" value={clientId} onChange={(e) => setClientId(e.target.value)}>
                    <option value="">اختار العميل</option>
                    {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <button className="btn btn-primary self-start">إنشاء المشروع</button>
              </form>
            )}
          </section>
        </div>
      )}
    </Shell>
  );
}

export default function Page() {
  return <AuthGuard><Dashboard /></AuthGuard>;
}
