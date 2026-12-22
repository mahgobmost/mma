"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";

type Client = { id: string; name: string; country: string | null; currency: string | null };
type Project = { id: string; client_id: string; product_name: string; country: string; status: string; created_at: string };

const STATUS_LABEL: Record<string, string> = {
  draft: "مسودة",
  active: "شغال",
  archived: "مؤرشف",
};

function EmptyState({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-line bg-white/60 px-6 py-10 text-center dark:bg-surface/40">
      <div className="mb-1 grid h-10 w-10 place-items-center rounded-xl bg-accent/10 text-lg text-accent" aria-hidden>+</div>
      <p className="text-sm font-semibold">{title}</p>
      <p className="text-xs text-muted">{hint}</p>
    </div>
  );
}

function Dashboard() {
  const [clients, setClients] = useState<Client[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [clientName, setClientName] = useState("");
  const [country, setCountry] = useState("مصر");
  const [currency, setCurrency] = useState("EGP");
  const [productName, setProductName] = useState("");
  const [clientId, setClientId] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const sb = supabase();
    const { data: cl, error: e1 } = await sb.from("clients").select("id,name,country,currency").is("deleted_at", null).order("created_at");
    const { data: pr, error: e2 } = await sb.from("projects").select("id,client_id,product_name,country,status,created_at").is("deleted_at", null).order("created_at", { ascending: false });
    if (e1 || e2) setError("مقدرناش نقرأ البيانات. تأكد إن الميجريشن متطبق.");
    setClients((cl ?? []) as Client[]);
    setProjects((pr ?? []) as Project[]);
  }, []);

  useEffect(() => { load(); }, [load]);

  const clientName_ = useMemo(() => {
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

  const canCreateProject = clients.length > 0;

  return (
    <Shell title="مساحة العمل">
      {error && <p className="mb-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">{error}</p>}

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="card p-4">
          <div className="text-xs text-muted">العملاء</div>
          <div className="mt-1 text-2xl font-bold tabular-nums">{clients.length}</div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-muted">المشاريع</div>
          <div className="mt-1 text-2xl font-bold tabular-nums">{projects.length}</div>
        </div>
        <div className="card col-span-2 p-4 sm:col-span-1">
          <div className="text-xs text-muted">مشاريع مسودة</div>
          <div className="mt-1 text-2xl font-bold tabular-nums">{projects.filter((p) => p.status === "draft").length}</div>
        </div>
      </div>

      <section className="mb-8">
        <div className="mb-3 flex items-center justify-between">
          <h2>المشاريع</h2>
          {canCreateProject && (
            <span className="text-xs text-muted">افتح أي مشروع تكمّل بيانات البراند برين</span>
          )}
        </div>
        {projects.length === 0 ? (
          <EmptyState title="مفيش مشاريع لسه" hint="ابدأ بعميل، وبعده أنشئ مشروع منتج — كل مشروع له براند برين لوحده." />
        ) : (
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {projects.map((p) => (
              <Link key={p.id} href={`/project/?id=${p.id}`} className="card group block p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-semibold">{p.product_name}</div>
                  <span className="chip shrink-0 text-muted">{STATUS_LABEL[p.status] ?? p.status}</span>
                </div>
                <div className="mt-1 text-xs text-muted">
                  {clientName_.get(p.client_id) ?? "—"} · {p.country}
                </div>
                <div className="mt-3 text-sm font-semibold text-accent">افتح البراند برين ←</div>
              </Link>
            ))}
          </div>
        )}
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="card p-4">
          <h2 className="mb-3">عميل جديد</h2>
          <form onSubmit={addClient} className="flex flex-col gap-2">
            <input className="field-input" placeholder="اسم العميل" value={clientName} onChange={(e) => setClientName(e.target.value)} />
            <div className="flex gap-2">
              <input className="field-input" placeholder="البلد" value={country} onChange={(e) => setCountry(e.target.value)} />
              <input className="field-input" placeholder="العملة" value={currency} onChange={(e) => setCurrency(e.target.value)} dir="ltr" />
            </div>
            <button className="btn btn-primary mt-1">إضافة عميل</button>
          </form>
          <div className="mt-4 border-t border-line pt-3">
            <div className="mb-2 text-xs text-muted">العملاء المسجلين</div>
            {clients.length === 0 ? (
              <p className="text-sm text-muted">مفيش عملاء لسه — ضيف أول عميل من الفورم فوق.</p>
            ) : (
              <ul className="divide-y divide-line text-sm">
                {clients.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-2 py-1.5">
                    <span>{c.name}</span>
                    <span className="text-xs text-muted">{c.country ?? "—"} · {c.currency ?? "—"}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="card p-4">
          <h2 className="mb-3">مشروع جديد</h2>
          {canCreateProject ? (
            <form onSubmit={addProject} className="flex flex-col gap-2">
              <input className="field-input" placeholder="اسم المنتج (إجباري)" value={productName} onChange={(e) => setProductName(e.target.value)} />
              <select className="field-input" value={clientId} onChange={(e) => setClientId(e.target.value)}>
                <option value="">اختار العميل</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <button className="btn btn-primary mt-1">إنشاء المشروع</button>
            </form>
          ) : (
            <EmptyState title="محتاج عميل الأول" hint="أي مشروع لازم يكون تابع لعميل. ضيف عميل وبعدها الفورم هيتفتح." />
          )}
        </section>
      </div>
    </Shell>
  );
}

export default function Page() {
  return <AuthGuard><Dashboard /></AuthGuard>;
}
