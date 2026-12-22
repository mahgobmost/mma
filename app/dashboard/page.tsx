"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";

type Client = { id: string; name: string; country: string | null; currency: string | null };
type Project = { id: string; client_id: string; product_name: string; country: string; status: string; created_at: string };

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
    <Shell title="مساحة العمل">
      {error && <p className="mb-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30">{error}</p>}
      <div className="grid gap-4 md:grid-cols-2">
        <section className="card border-line bg-white p-4 dark:bg-surface">
          <h2 className="mb-3 font-semibold">عميل جديد</h2>
          <form onSubmit={addClient} className="flex flex-col gap-2">
            <input className="field-input" placeholder="اسم العميل" value={clientName} onChange={(e) => setClientName(e.target.value)} />
            <div className="flex gap-2">
              <input className="field-input" placeholder="البلد" value={country} onChange={(e) => setCountry(e.target.value)} />
              <input className="field-input" placeholder="العملة" value={currency} onChange={(e) => setCurrency(e.target.value)} dir="ltr" />
            </div>
            <button className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-ink">إضافة عميل</button>
          </form>
          <ul className="mt-4 space-y-1 text-sm text-muted">
            {clients.map((c) => <li key={c.id}>• {c.name} {c.country ? `— ${c.country}` : ""}</li>)}
            {clients.length === 0 && <li>مفيش عملاء لسه.</li>}
          </ul>
        </section>

        <section className="card border-line bg-white p-4 dark:bg-surface">
          <h2 className="mb-3 font-semibold">مشروع جديد</h2>
          <form onSubmit={addProject} className="flex flex-col gap-2">
            <input className="field-input" placeholder="اسم المنتج (إجباري)" value={productName} onChange={(e) => setProductName(e.target.value)} />
            <select className="field-input" value={clientId} onChange={(e) => setClientId(e.target.value)}>
              <option value="">اختار العميل</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <button className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-ink">إنشاء المشروع</button>
          </form>
        </section>
      </div>

      <section className="mt-6">
        <h2 className="mb-3 font-semibold">المشاريع</h2>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => (
            <Link key={p.id} href={`/project/?id=${p.id}`} className="card border-line bg-white p-4 hover:border-accent dark:bg-surface">
              <div className="font-semibold">{p.product_name}</div>
              <div className="mt-1 text-xs text-muted">{p.country} · {p.status}</div>
              <div className="mt-3 text-sm text-accent">افتح البراند برين ←</div>
            </Link>
          ))}
          {projects.length === 0 && <p className="text-sm text-muted">مفيش مشاريع لسه. أنشئ عميل وبعده مشروع.</p>}
        </div>
      </section>
    </Shell>
  );
}

export default function Page() {
  return <AuthGuard><Dashboard /></AuthGuard>;
}
