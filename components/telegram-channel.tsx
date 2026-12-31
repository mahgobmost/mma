"use client";
// تليجرام: the channel has a place, and stays quiet.
//
// The bot token is the owner's to bring. Until it exists the row is here with an empty token and
// `enabled` false, so the wiring is visible and nothing pretends to send.
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/ui/error-text";
import { Banner } from "@/components/ui/kit";

type Row = { chat_id: string | null; bot_token: string | null; enabled: boolean };

export function TelegramChannel({ workspaceId }: { workspaceId: string }) {
  const [row, setRow] = useState<Row | null>(null);
  const [chatId, setChatId] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The box itself, and whether a person has typed in it.
  //
  // A read that lands after the first keystroke used to overwrite what was typed with the stored value — the
  // empty string, on a shop that never saved one. The save then wrote `null` while the field on the screen
  // still showed the number: the shop believed it had a chat id and Telegram kept sending nowhere. So a field
  // the person has touched is theirs until a save confirms it, and the save reads the box, not a copy of it.
  const box = useRef<HTMLInputElement>(null);
  const touched = useRef(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase().from("telegram_bindings").select("chat_id,bot_token,enabled").eq("workspace_id", workspaceId).maybeSingle();
    if (error) { setNote(humanError(error)); return; }
    const found = (data ?? null) as Row | null;
    setRow(found);
    if (!touched.current) setChatId(found?.chat_id ?? "");
  }, [workspaceId]);

  useEffect(() => { void load(); }, [load]);

  async function save() {
    setBusy(true); setNote(null);
    try {
      // The box, at the moment of pressing — not a state copy that a late read may have emptied.
      const typed = (box.current?.value ?? chatId).trim();
      // An empty row is not «telegram is set up», but anything asking «is there a row?» reads it that way.
      // With no chat id and no token there is nothing to keep: an existing empty row is removed, and nothing
      // new is written.
      if (!typed && !row?.bot_token) {
        if (row) {
          const cleared = await supabase().from("telegram_bindings").delete().eq("workspace_id", workspaceId).select("workspace_id");
          if (cleared.error) { setNote(humanError(cleared.error)); return; }
        }
        touched.current = false;
        setRow(null);
        setChatId("");
        setNote("مفيش حاجة تتحفظ — القناة مالهاش chat id ولا توكن، فمفيش صف بتتسيب.");
        return;
      }
      // Read back: a refused upsert answers with no rows and no error, and the screen said the chat id was
      // saved while the notifications kept going nowhere.
      const write = await supabase()
        .from("telegram_bindings")
        .upsert({ workspace_id: workspaceId, chat_id: typed || null, enabled: false, updated_at: new Date().toISOString() }, { onConflict: "workspace_id" })
        .select("workspace_id");
      if (write.error) { setNote(humanError(write.error)); return; }
      if (!((write.data ?? []) as unknown[]).length) { setNote("الـchat id ماتحفظش — مفيش صف رجع من القاعدة. يا إما مش من حقك تعدّل القناة، يا إما القيمة مرفوضة."); return; }
      // What is stored is what is stored: the row is read back and compared with what was sent, so «اتحفظ»
      // is only said about a value that is actually there.
      const back = await supabase().from("telegram_bindings").select("chat_id").eq("workspace_id", workspaceId).maybeSingle();
      const stored = ((back.data as { chat_id?: string | null } | null)?.chat_id ?? "").trim();
      if (back.error || stored !== typed) {
        setNote(`الـchat id ماتحفظش — القاعدة فيها «${stored || "فاضي"}» مش «${typed || "فاضي"}». جرّب تاني، ولو اتكرر يبقى مش من حقك تعدّل القناة.`);
        return;
      }
      touched.current = false;
      setChatId(typed);
      setNote(typed ? `الـchat id اتحفظ: ${typed}. القناة لسه مقفولة لحد ما التوكن يتحط.` : "الـchat id اتشال — القناة مالهاش مكان تتبعت عليه.");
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
        <input
          ref={box}
          className="field-input mt-1"
          dir="ltr"
          inputMode="numeric"
          value={chatId}
          onChange={(event) => {
            touched.current = true;
            setChatId(event.target.value);
          }}
          placeholder="مثال: 123456789"
        />
      </label>
      <button type="button" onClick={() => void save()} disabled={busy} className="btn mt-3 self-start">
        {busy ? "بنحفظ…" : "احفظ الـchat id"}
      </button>
      {/* A grey paragraph beside a button is a message nobody reads: the saved-or-not answer is a banner,
          and it closes itself like every other one. */}
      {note ? <div style={{ marginTop: 10 }}><Banner tone={note.startsWith("الـchat id اتحفظ") || note.startsWith("الـchat id اتشال") ? "success" : "error"}>{note}</Banner></div> : null}
    </section>
  );
}
