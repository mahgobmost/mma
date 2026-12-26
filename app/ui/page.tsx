"use client";
// The component kit on one page: what exists, how it looks, and what each one does when it is empty.
// A kit nobody can see is a kit nobody uses, so every component here is shown with real props.
import { useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { AgentConsole, BarChart, Card, DataTable, Kanban, LineChart, Logs, PromptEditor, RichText, Stat, Timeline } from "@/components/ui";
import type { KanbanCard, LogLine } from "@/components/ui";
import type { Section } from "@/lib/dsl/prompt";

const rows = [
  { id: "1", name: "ساعة T3000", orders: 42, revenue: 50400 },
  { id: "2", name: "سيروم", orders: 18, revenue: 21600 },
];

const now = new Date().toISOString();
const lines: LogLine[] = [
  { at: now, level: "ok", agent: "agent_8", text: "المرحلة ٨ خلصت · ٨٨٪" },
  { at: now, level: "warn", agent: "agent_9", text: "المرحلة ٩ اتعلّمت للمراجعة: دليل ناقص" },
  { at: now, level: "error", agent: "agent_10", text: "المرحلة ١٠ اترفضت: مخرج بلا مصدر" },
];

export default function UiPage() {
  const [cards, setCards] = useState<KanbanCard[]>([
    { id: "c1", title: "بحث السوق", note: "agent_8", column: "done" },
    { id: "c2", title: "الجمهور", note: "agent_9", column: "running" },
    { id: "c3", title: "التموضع", note: "agent_10", column: "todo" },
  ]);
  const [html, setHtml] = useState("<p>كوبي تجريبي</p>");
  const [sections, setSections] = useState<Partial<Record<Section, string>>>({ role: "أنت كوبي رايتر", mission: "" });

  return (
    <AuthGuard>
      <Shell title="مكونات الواجهة">
        <div style={{ display: "grid", gap: 14 }}>
          <Card title="البطاقات والأرقام" note="الرقم اللي مفيش له قياس بيقول «—» مش صفر.">
            <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))" }}>
              <Stat label="الإيراد" value="٧٢٠٠٠ ج" tone="ok" hint="من ٦٠ أوردر" />
              <Stat label="الربح" value="—" tone="muted" hint="محتاج تكلفة المنتج" />
              <Stat label="صحة الحملات" value="٢.١٥×" tone="warn" hint="ROAS" />
            </div>
          </Card>

          <Card title="الجدول">
            <DataTable
              columns={[
                { key: "name", title: "المنتج" },
                { key: "orders", title: "أوردرات", width: 90 },
                { key: "revenue", title: "إيراد", render: (row) => `${Number(row.revenue).toLocaleString("ar-EG")} ج` },
              ]}
              rows={rows}
              rowKey={(row) => String(row.id)}
            />
          </Card>

          <Card title="الرسوم">
            <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
              <BarChart points={[{ label: "سبت", value: 12 }, { label: "حد", value: 20 }, { label: "اتنين", value: null }]} />
              <LineChart points={[{ label: "١", value: 4 }, { label: "٢", value: 9 }, { label: "٣", value: 7 }]} />
            </div>
          </Card>

          <Card title="البورد">
            <Kanban
              columns={[{ key: "todo", title: "لسه" }, { key: "running", title: "شغال" }, { key: "done", title: "خلص" }]}
              cards={cards}
              onMove={(id, column) => setCards((list) => list.map((card) => (card.id === id ? { ...card, column } : card)))}
            />
          </Card>

          <Card title="الخط الزمني">
            <Timeline items={[{ at: now, title: "اتعمل التشغيل", tone: "ok" }, { at: now, title: "المرحلة ٩ اتعلّمت", detail: "دليل ناقص", tone: "warn" }]} />
          </Card>

          <Card title="كونسول الوكلاء والسجل">
            <AgentConsole agents={[{ key: "agent_8", name: "بحث السوق", status: "done" }, { key: "agent_9", name: "الجمهور", status: "flagged", last: "دليل ناقص" }]} />
            <div style={{ height: 10 }} />
            <Logs lines={lines} />
          </Card>

          <Card title="المحرر ومحرر البرومت">
            <RichText value={html} onChange={setHtml} placeholder="اكتب الكوبي هنا" />
            <div style={{ height: 10 }} />
            <PromptEditor sections={sections} onChange={(section, text) => setSections((s) => ({ ...s, [section]: text }))} />
          </Card>
        </div>
      </Shell>
    </AuthGuard>
  );
}
