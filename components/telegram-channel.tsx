"use client";
// تليجرام: the channel has a place, and stays quiet.
//
// The bot token is the owner's to bring. Until it exists the row is here with an empty token and
// `enabled` false, so the wiring is visible and nothing pretends to send.
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/ui/error-text";

type Row = { chat_id: string | null; bot_token: string | null; enabled: boolean };

export function TelegramChannel({ workspaceId }: { workspaceId: string }) {
  const [row, setRow] = useState<Row | null>(null);
  const [chatId, setChatId] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase().from("telegram_bindings").select("chat_id,bot_token,enabled").eq("workspace_id", workspaceId).maybeSingle();
    if (error) { setNote(humanError(error)); return; }
    const found = (data ?? null) as Row | null;
    setRow(found);
    setChatId(found?.chat_id ?? "");
  }, [workspaceId]);

  useEffect(() => { void load(); }, [load]);

  async function save() {
    setBusy(true); setNote(null);
    try {
      // Read back: a refused upsert answers with no rows and no error, and the screen said the chat id was
      // saved while the notifications kept going nowhere.
      const write = await supabase()
        .from("telegram_bindings")
        .upsert({ workspace_id: workspaceId, chat_id: chatId.trim() || null, enabled: false, updated_at: new Date().toISOString() }, { onConflict: "workspace_id" })
        .select("workspace_id");
      if (write.error) { setNote(humanError(write.error)); return; }
      if (!((write.data ?? []) as unknown[]).length) { setNote("الـchat id ماتحفظش — مفيش صف رجع من القاعدة. يا إما مش من حقك تعدّل القناة، يا إما القيمة مرفوضة."); return; }
      setNote("الـchat id اتحفظ. القناة لسه مقفولة لحد ما التوكن يتحط.");
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel">
      <h2 className="mb-1">تليجرام</h2>
      <p className="mb-3 text-xs text-muted">
        مكان الإشعارات على تليجرام. التوكن بتاع البوت مش موجود هنا — لما يتحط في إعدادات المساحة، القناة هتفتح وتشتغل.
      </p>
      <p className="mb-3 text-xs">
        الحالة: {row?.enabled ? "شغالة" : "مقفولة"} · {row?.bot_token ? "في توكن محفوظ" : "مفيش توكن لسه"}
      </p>
      <label className="text-sm">
        chat id
        <input className="field-input mt-1" dir="ltr" value={chatId} onChange={(event) => setChatId(event.target.value)} placeholder="مثال: 123456789" />
      </label>
      <button type="button" onClick={() => void save()} disabled={busy} className="btn mt-3 self-start">
        {busy ? "بنحفظ…" : "احفظ الـchat id"}
      </button>
      {note && <p className="mt-2 text-xs text-muted">{note}</p>}
    </section>
  );
}
