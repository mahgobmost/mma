"use client";
// One field that takes a photo or a video: from the phone's own files, dragged in, picked from what
// was already uploaded, or typed as a URL. It shows the real file while it uploads, not a spinner
// that says nothing, and a refresh in the middle does not lose the file: the upload is remembered
// here and picked back up from the workspace's own list when the editor opens again.
import { useCallback, useEffect, useRef, useState } from "react";
import { checkMedia, humanBytes, kindOfPath, MEDIA_LIMITS, type MediaKind } from "@/lib/landing/media";
import { humanError } from "@/lib/ui/error-text";

type Item = { path: string; name: string; url: string; bytes: number; type: string; kind: MediaKind | null; createdAt: string | null };

const PENDING_PREFIX = "brandmind.studio.upload.";

export default function MediaField({
  value,
  onChange,
  kind = "both",
  storageKey,
  compact,
}: {
  value: string;
  onChange: (next: string) => void;
  kind?: MediaKind | "both";
  /** Where the pending upload is remembered; usually the page id plus the field key. */
  storageKey: string;
  compact?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [percent, setPercent] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const [bad, setBad] = useState<string | null>(null);
  const [library, setLibrary] = useState<Item[] | null>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [over, setOver] = useState(false);
  // Which file is one press away from being deleted. A delete asks once, in place, and says what it
  // is about to remove: an × that removes a file on the first touch is how a merchant loses a photo.
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [typed, setTyped] = useState(value);
  const fileInput = useRef<HTMLInputElement | null>(null);
  const xhr = useRef<XMLHttpRequest | null>(null);

  useEffect(() => setTyped(value), [value]);

  const loadLibrary = useCallback(async (): Promise<Item[]> => {
    const { supabase } = await import("@/lib/supabase");
    const { data } = await supabase().auth.getSession();
    const token = data.session?.access_token ?? "";
    const res = await fetch("/api/landing/media", { headers: { authorization: `Bearer ${token}` } });
    const out = (await res.json()) as { ok?: boolean; items?: Item[]; message?: string };
    if (!res.ok || !out.ok) throw new Error(out.message ?? "مقدرتش أقرا مكتبة الميديا");
    return out.items ?? [];
  }, []);

  // An upload that was running when the page went away: the file may well have landed in the bucket.
  useEffect(() => {
    const key = PENDING_PREFIX + storageKey;
    const raw = typeof window === "undefined" ? null : window.localStorage.getItem(key);
    if (!raw) return;
    let startedAt = 0;
    try {
      startedAt = Number((JSON.parse(raw) as { startedAt?: number }).startedAt ?? 0);
    } catch {
      window.localStorage.removeItem(key);
      return;
    }
    if (!startedAt) {
      window.localStorage.removeItem(key);
      return;
    }
    let alive = true;
    setNote("بشوف الرفع اللي كان شغال قبل ما الصفحة تتقفل…");
    loadLibrary()
      .then((items) => {
        if (!alive) return;
        const found = items.find((item) => item.createdAt && new Date(item.createdAt).getTime() >= startedAt - 60_000);
        if (found) {
          onChange(found.url);
          setNote("الملف اللي كان بيرفع وصل — اتحط في الخانة");
        } else {
          setNote("مفيش ملف وصل من الرفع اللي كان شغال — ارفع تاني");
        }
        window.localStorage.removeItem(key);
      })
      .catch(() => alive && setNote(null));
    return () => {
      alive = false;
    };
    // Once, on mount, for this field.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  async function upload(file: File) {
    setBad(null);
    setNote(null);
    const checked = checkMedia({ type: file.type, name: file.name, size: file.size }, kind);
    if (!checked.ok) {
      setBad(checked.message);
      return;
    }
    const key = PENDING_PREFIX + storageKey;
    try {
      window.localStorage.setItem(key, JSON.stringify({ startedAt: Date.now(), name: file.name, size: file.size }));
    } catch {
      /* a full quota costs the recovery, never the upload */
    }
    setBusy(true);
    setPercent(0);
    setNote(`بيرفع ${file.name} · ${humanBytes(file.size)}`);
    try {
      const { supabase } = await import("@/lib/supabase");
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token ?? "";
      const body = new FormData();
      body.append("file", file);
      body.append("kind", kind);
      const out = await new Promise<{ ok?: boolean; url?: string; message?: string; code?: string }>((resolve, reject) => {
        const request = new XMLHttpRequest();
        xhr.current = request;
        request.open("POST", "/api/landing/media");
        request.setRequestHeader("authorization", `Bearer ${token}`);
        request.upload.onprogress = (event) => {
          if (event.lengthComputable) setPercent(Math.round((event.loaded / event.total) * 100));
        };
        request.onload = () => {
          try {
            resolve(JSON.parse(request.responseText || "{}") as { ok?: boolean; url?: string; message?: string; code?: string });
          } catch {
            reject(new Error("رد السيرفر مش مفهوم"));
          }
        };
        request.onerror = () => reject(new Error("الرفع اتقطع — اتأكد من النت وارفع تاني"));
        request.onabort = () => reject(new Error("الرفع اتلغى"));
        request.send(body);
      });
      if (!out.ok || !out.url) {
        setBad(out.message ?? out.code ?? "الرفع فشل");
        return;
      }
      onChange(out.url);
      setPercent(100);
      setNote("اترفعت — اللينك اتحط في الخانة");
      window.localStorage.removeItem(key);
      setLibrary(null);
    } catch (error) {
      setBad(error instanceof Error ? humanError(error) : "الرفع فشل");
    } finally {
      xhr.current = null;
      setBusy(false);
    }
  }

  async function remove(item: Item) {
    setBad(null);
    setNote("بيمسح…");
    try {
      const { supabase } = await import("@/lib/supabase");
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token ?? "";
      const res = await fetch("/api/landing/media", {
        method: "DELETE",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ paths: [item.path] }),
      });
      const out = (await res.json()) as { ok?: boolean; message?: string; code?: string; deleted?: string[] };
      if (!res.ok || !out.ok) {
        setBad(out.message ?? out.code ?? "الحذف فشل");
        return;
      }
      setLibrary((was) => (was ?? []).filter((row) => row.path !== item.path));
      if (value === item.url) onChange("");
      setNote("اتمسح من المكتبة");
    } catch (error) {
      setBad(error instanceof Error ? humanError(error) : "الحذف فشل");
    } finally {
      setConfirmDelete(null);
    }
  }

  const shownKind = kindOfPath(value) ?? (kind === "both" ? null : kind);
  const limit = MEDIA_LIMITS[kind === "video" ? "video" : "image"];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          const file = event.dataTransfer.files?.[0];
          if (file) void upload(file);
        }}
        style={{
          border: `1.5px dashed ${over ? "var(--accent-solid)" : "#cfd6e4"}`,
          background: over ? "#f2f6ff" : "#fbfcfd",
          borderRadius: 12,
          padding: compact ? 8 : 10,
          display: "flex",
          flexDirection: "column",
          gap: 8,
        }}
      >
        {value ? (
          <div style={{ position: "relative", borderRadius: 10, overflow: "hidden", background: "#0b1220" }}>
            {shownKind === "video" ? (
              <video src={value} controls playsInline preload="metadata" style={{ width: "100%", maxHeight: 200, display: "block" }} />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={value} alt="" style={{ width: "100%", maxHeight: 200, objectFit: "cover", display: "block" }} />
            )}
          </div>
        ) : (
          <div style={{ fontSize: 12, color: "#5a6472", textAlign: "center", padding: "10px 4px" }}>
            اسحب {kind === "video" ? "فيديو" : kind === "image" ? "صورة" : "صورة أو فيديو"} هنا، أو اختار من جهازك
            <div style={{ marginTop: 4, fontSize: 11 }}>
              {kind === "video" ? "mp4 · webm · mov" : kind === "image" ? "jpg · png · webp · avif" : "jpg · png · webp · avif · mp4 · webm · mov"} — لحد {humanBytes(limit)}
            </div>
          </div>
        )}

        {busy && (
          <div>
            <div style={{ height: 6, borderRadius: 4, background: "#e6ebf3", overflow: "hidden" }}>
              <div style={{ width: `${percent}%`, height: "100%", background: "var(--accent-solid)", transition: "width .15s linear" }} />
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "#5a6472", marginTop: 4 }}>
              <span>{percent}%</span>
              <button
                type="button"
                onClick={() => xhr.current?.abort()}
                style={{ border: "none", background: "none", color: "#a11", font: "inherit", fontSize: 11, cursor: "pointer" }}
              >
                إلغاء
              </button>
            </div>
          </div>
        )}

        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            disabled={busy}
            style={{ flex: "1 1 auto", padding: "8px 10px", borderRadius: 10, border: "1px solid var(--accent-solid)", background: "var(--accent-solid)", color: "#fff", font: "inherit", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
          >
            اختار من جهازك
          </button>
          <button
            type="button"
            onClick={() => {
              setLibraryOpen((was) => !was);
              if (!libraryOpen && library === null) {
                setNote("بقرا مكتبة الميديا…");
                loadLibrary()
                  .then((items) => {
                    setLibrary(items);
                    setNote(items.length ? null : "المكتبة فاضية — أول ملف ترفعه هيبقى فيها");
                  })
                  .catch((error) => setBad(error instanceof Error ? humanError(error) : "مقدرتش أقرا المكتبة"));
              }
            }}
            style={{ flex: "1 1 auto", padding: "8px 10px", borderRadius: 10, border: "1px solid #cfd6e4", background: "#fff", font: "inherit", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
          >
            من المكتبة{library && library.length ? ` (${library.length})` : ""}
          </button>
          {value && (
            <button
              type="button"
              onClick={() => onChange("")}
              style={{ padding: "8px 10px", borderRadius: 10, border: "1px solid #cfd6e4", background: "#fff", color: "#a11", font: "inherit", fontSize: 12, cursor: "pointer" }}
            >
              شيل
            </button>
          )}
        </div>

        <input
          ref={fileInput}
          type="file"
          accept={kind === "video" ? "video/*" : kind === "image" ? "image/*" : "image/*,video/*"}
          style={{ display: "none" }}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void upload(file);
            event.target.value = "";
          }}
        />

        {libraryOpen && library && library.length > 0 && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(64px, 1fr))", gap: 6, maxHeight: 180, overflow: "auto" }}>
            {library
              .filter((item) => kind === "both" || item.kind === kind)
              .map((item) => (
                <div key={item.path} style={{ position: "relative" }}>
                  <button
                    type="button"
                    title={`${item.name} · ${humanBytes(item.bytes)}`}
                    onClick={() => {
                      onChange(item.url);
                      setLibraryOpen(false);
                      setNote("اتحط من المكتبة");
                    }}
                    style={{ width: "100%", padding: 0, border: item.url === value ? "2px solid var(--accent-solid)" : "1px solid #e6ebf3", borderRadius: 8, overflow: "hidden", background: "#fff", cursor: "pointer", height: 56 }}
                  >
                    {item.kind === "video" ? (
                      <video src={item.url} muted playsInline preload="metadata" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={item.url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    )}
                  </button>
                  {confirmDelete === item.path ? (
                    <button
                      type="button"
                      onClick={() => void remove(item)}
                      style={{ position: "absolute", inset: 0, borderRadius: 8, border: "1px solid #a11", background: "rgba(255,255,255,.94)", color: "#a11", font: "inherit", fontSize: 11, fontWeight: 700, cursor: "pointer" }}
                    >
                      امسح؟ اضغط تاني
                    </button>
                  ) : (
                    <button
                      type="button"
                      aria-label={`امسح ${item.name}`}
                      title="امسح من المكتبة"
                      onClick={() => setConfirmDelete(item.path)}
                      style={{ position: "absolute", top: 2, insetInlineStart: 2, width: 20, height: 20, borderRadius: 6, border: "1px solid #e6ebf3", background: "#fff", color: "#a11", fontSize: 12, lineHeight: 1, cursor: "pointer", padding: 0 }}
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
          </div>
        )}
      </div>

      <div style={{ display: "flex", gap: 6 }}>
        <input
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          onBlur={() => typed !== value && onChange(typed.trim())}
          placeholder="أو الصق رابط صورة/فيديو"
          dir="ltr"
          style={{ flex: 1, padding: 8, borderRadius: 10, border: "1px solid #cfd6e4", font: "inherit", fontSize: 12 }}
        />
      </div>

      {note && <small style={{ color: "#5a6472", fontWeight: 400 }}>{note}</small>}
      {bad && <small style={{ color: "#a11", fontWeight: 400 }}>{bad}</small>}
    </div>
  );
}
