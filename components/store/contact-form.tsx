"use client";
// فورم «كلّمنا»: الاسم والموبايل والرسالة، وجملة واحدة بعد الإرسال.
//
// The page told the customer to talk to the shop and gave her no way to do it. The form says what it
// needs before it is sent (a name and words), and the answer it shows is the server's, not an
// optimistic «تم» over a write that never landed.
import { useState } from "react";

export function ContactForm({ slug, accent, ink, line }: { slug: string; accent: string; ink: string; line: string }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const send = async () => {
    setBusy(true);
    setNote(null);
    try {
      const response = await fetch("/api/store/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, name, phone, message: body }),
      });
      const data = (await response.json().catch(() => ({}))) as { ok?: boolean; message?: string };
      if (!response.ok || data.ok !== true) {
        setNote({ ok: false, text: data.message ?? "الرسالة ماتبعتتش — جرّب تاني." });
        return;
      }
      setNote({ ok: true, text: data.message ?? "وصلت رسالتك للمتجر." });
      setName("");
      setPhone("");
      setBody("");
    } catch {
      setNote({ ok: false, text: "مش قادرين نبعت دلوقتي — اتأكد من النت وجرّب تاني." });
    } finally {
      setBusy(false);
    }
  };

  const field: React.CSSProperties = { minWidth: 0, width: "100%", boxSizing: "border-box", border: `1px solid ${line}`, borderRadius: 10, padding: "10px 12px", fontSize: 14, background: "#fff", color: ink };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy) void send();
      }}
      style={{ display: "grid", gap: 10, border: `1px solid ${line}`, borderRadius: 14, padding: 16, background: "#fff" }}
    >
      <label style={{ display: "grid", gap: 6, fontSize: 13, color: ink }}>
        اسمك
        <input value={name} onChange={(event) => setName(event.target.value)} style={field} autoComplete="name" />
      </label>
      <label style={{ display: "grid", gap: 6, fontSize: 13, color: ink }}>
        موبايلك (اختياري — عشان نرد عليك)
        <input value={phone} onChange={(event) => setPhone(event.target.value)} style={field} inputMode="tel" autoComplete="tel" />
      </label>
      <label style={{ display: "grid", gap: 6, fontSize: 13, color: ink }}>
        رسالتك
        <textarea value={body} onChange={(event) => setBody(event.target.value)} rows={4} style={{ ...field, resize: "vertical" }} />
      </label>
      <button
        type="submit"
        disabled={busy}
        style={{ border: "none", borderRadius: 10, padding: "11px 16px", fontSize: 14, fontWeight: 700, cursor: busy ? "progress" : "pointer", background: accent, color: "#fff" }}
      >
        {busy ? "بيبعت…" : "ابعت الرسالة"}
      </button>
      {note ? (
        // **الرفض `role="alert"` مش `status`:** «status» بيتقرا بلطف لما المستخدم مش مستني؛ الرسالة اللي
        // مابعتتش خبر لازم يتقال فورًا، وإلا الزائر بيفتكر إنها راحت.
        <p role={note.ok ? "status" : "alert"} style={{ margin: 0, fontSize: 13, color: note.ok ? "#0f7a3d" : "#b42318" }}>{note.text}</p>
      ) : null}
    </form>
  );
}
