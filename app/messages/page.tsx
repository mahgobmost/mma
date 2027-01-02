"use client";
// رسايل العملاء من المتجر: الشاشة اللي الفورم بيكتب فيها.
//
// A form with no screen is worse than no form: the customer is told the shop will answer, and the
// message lands in a table nobody opens. This screen reads `store_messages` with the signed-in session,
// so row-level security decides which shop's messages these are, and a message is marked read rather
// than deleted — a merchant who answered a customer should still find what was asked.
import { useCallback, useEffect, useState } from "react";
import { Shell } from "../../components/shell";
import { Banner, Card, EmptyState, PageHeader } from "../../components/ui/kit";
import { supabase } from "@/lib/supabase";
import { humanError, humanWriteError } from "@/lib/ui/error-text";
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { toArabicDigits } from "@/lib/text/digits";

type Message = { id: string; name: string; phone: string | null; body: string; slug: string | null; created_at: string; read_at: string | null };

function when(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "وقت مش مسجّل";
  const two = (n: number) => String(n).padStart(2, "0");
  return toArabicDigits(`${two(date.getDate())}/${two(date.getMonth() + 1)} · ${two(date.getHours())}:${two(date.getMinutes())}`);
}

export default function MessagesPage() {
  const [rows, setRows] = useState<Message[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { id: workspaceId } = await activeWorkspaceId(supabase() as unknown as Parameters<typeof activeWorkspaceId>[0]);
    if (!workspaceId) {
      setState("ready");
      return;
    }
    const read = await supabase()
      .from("store_messages")
      .select("id,name,phone,body,slug,created_at,read_at")
      .eq("workspace_id", workspaceId)
      .is("archived_at", null)
      .order("created_at", { ascending: false })
      .limit(100);
    if (read.error) {
      setNote(humanError(read.error, "مقدرناش نقرا الرسايل — جرّب تحديث الصفحة."));
      setState("error");
      return;
    }
    setRows((read.data ?? []) as Message[]);
    setState("ready");
  }, []);

  useEffect(() => {
    load().catch((caught) => {
      setNote(humanError(caught, "مقدرناش نقرا الرسايل."));
      setState("error");
    });
  }, [load]);

  const markRead = async (id: string) => {
    setNote(null);
    const wrote = await supabase().from("store_messages").update({ read_at: new Date().toISOString() }).eq("id", id).select("id");
    if (wrote.error) {
      setNote(`التعليم فشل: ${humanWriteError(wrote.error, "جرّب تاني.")}`);
      return;
    }
    // الصف اللي رجع هو الدليل: تعليم بلا صف يعني القاعدة رفضت والسطر فضل زي ما هو.
    if (!((wrote.data ?? []) as unknown[]).length) {
      setNote("التعليم مامشيش — القاعدة مارجّعتش صف. يا إما مش من حقك، يا إما الرسالة اتغيّرت.");
      return;
    }
    setRows((current) => current.map((row) => (row.id === id ? { ...row, read_at: new Date().toISOString() } : row)));
  };

  return (
    <Shell title="رسايل العملاء">
      <PageHeader title="رسايل العملاء" description="اللي العملاء كتبوه من صفحة «كلّمنا» في المتجر" />
      {note ? <Banner tone="error" onClose={() => setNote(null)}>{note}</Banner> : null}
      {state === "loading" ? <Card title="بنقرا…"><p style={{ margin: 0, fontSize: 13 }}>لحظة.</p></Card> : null}
      {state === "ready" && rows.length === 0 ? (
        <EmptyState title="مفيش رسايل" description="لما عميل يكتب من صفحة «كلّمنا» في المتجر، رسالته هتظهر هنا." />
      ) : null}
      <div style={{ display: "grid", gap: 10 }}>
        {rows.map((row) => (
          <Card key={row.id} title={row.name}>
            <p style={{ margin: "0 0 6px", fontSize: 13, color: "var(--text-muted)" }}>
              {when(row.created_at)} · {row.phone ?? "من غير رقم"} · {row.slug ? `المتجر: ${row.slug}` : "متجر مش مسجّل"}
            </p>
            <p style={{ margin: "0 0 10px", fontSize: 14, lineHeight: 1.9, whiteSpace: "pre-wrap" }}>{row.body}</p>
            {row.read_at ? (
              <p style={{ margin: 0, fontSize: 12, color: "var(--text-muted)" }}>اتقرت</p>
            ) : (
              <button
                type="button"
                onClick={() => void markRead(row.id)}
                style={{ border: "1px solid var(--border-default)", borderRadius: 8, padding: "7px 12px", fontSize: 13, fontWeight: 700, background: "#fff", cursor: "pointer" }}
              >
                علّمها مقروءة
              </button>
            )}
          </Card>
        ))}
      </div>
    </Shell>
  );
}
