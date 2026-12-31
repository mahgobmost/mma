"use client";
// The page's photos, managed where the merchant already edits the page.
//
// Add, remove, reorder, choose the hero, and write a description for each photo. The hero is its own
// choice and not "the first one": moving a photo up the gallery should not change the picture the page
// leads with, and changing the hero should not mean dragging four photos around.
//
// The description is the photo's `alt`: it is what a screen reader says and what a search engine reads,
// so an empty one falls back to the product's name rather than to nothing at all.
import { useCallback, useEffect, useState } from "react";
import ImageDrop from "@/components/studio/ImageDrop";
import type { UploadedImage } from "@/lib/landing/optimize";
import { humanBytes } from "@/lib/landing/media";
import { humanError, humanWriteError } from "@/lib/ui/error-text";

type Photo = { url: string; variants: Record<string, string>; alt: string; bytes?: number };

type Answer = {
  ok?: boolean;
  code?: string;
  message?: string;
  name?: string;
  images?: string[];
  variants?: Record<string, Record<string, string>>;
  alt?: Record<string, string>;
  heroImage?: number;
};

export default function PageImages({ sourceId, productName, onSaved }: { sourceId: string; productName?: string; onSaved?: () => void }) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [hero, setHero] = useState(0);
  const [name, setName] = useState(productName ?? "");
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);

  const token = useCallback(async (): Promise<string> => {
    const { supabase } = await import("@/lib/supabase");
    const { data } = await supabase().auth.getSession();
    return data.session?.access_token ?? "";
  }, []);

  const load = useCallback(async () => {
    setState("loading");
    setError(null);
    try {
      const res = await fetch(`/api/landing/images?sourceId=${encodeURIComponent(sourceId)}`, { headers: { authorization: `Bearer ${await token()}` } });
      const out = (await res.json()) as Answer;
      if (!res.ok || !out.ok) {
        setError(out.message ?? "مقدرتش أقرا صور الصفحة");
        setState("error");
        return;
      }
      const variants = out.variants ?? {};
      const alt = out.alt ?? {};
      setPhotos((out.images ?? []).map((url) => ({ url, variants: variants[url] ?? {}, alt: alt[url] ?? "" })));
      setHero(out.heroImage ?? 0);
      if (out.name) setName(out.name);
      setDirty(false);
      setState("ready");
    } catch (failure) {
      setError(humanError(failure, "مقدرتش أقرا صور الصفحة"));
      setState("error");
    }
  }, [sourceId, token]);

  useEffect(() => {
    void load();
  }, [load]);

  function added(items: UploadedImage[]) {
    if (!items.length) return;
    setPhotos((was) => [...was, ...items.map((image) => ({ url: image.url, variants: image.variants, alt: "", bytes: image.bytes }))]);
    setDirty(true);
    setNote(null);
  }

  function move(index: number, delta: number) {
    const to = index + delta;
    if (to < 0 || to >= photos.length) return;
    setPhotos((was) => {
      const next = [...was];
      const [moved] = next.splice(index, 1);
      if (!moved) return was;
      next.splice(to, 0, moved);
      return next;
    });
    // The hero follows the photo it was pointing at, not the position: a reorder must not change
    // which picture the page leads with.
    if (hero === index) setHero(to);
    else if (hero === to) setHero(index);
    setDirty(true);
  }

  function drop(url: string) {
    const index = photos.findIndex((photo) => photo.url === url);
    setPhotos((was) => was.filter((photo) => photo.url !== url));
    if (hero === index) setHero(0);
    else if (index >= 0 && hero > index) setHero(hero - 1);
    setRemoving(null);
    setDirty(true);
  }

  async function save() {
    setSaving(true);
    setError(null);
    setNote(null);
    try {
      const res = await fetch("/api/landing/images", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${await token()}` },
        body: JSON.stringify({
          sourceId,
          images: photos.map((photo) => photo.url),
          variants: Object.fromEntries(photos.filter((photo) => Object.keys(photo.variants).length).map((photo) => [photo.url, photo.variants])),
          alt: Object.fromEntries(photos.filter((photo) => photo.alt.trim()).map((photo) => [photo.url, photo.alt.trim()])),
          heroImage: hero,
        }),
      });
      const out = (await res.json()) as Answer;
      if (!res.ok || !out.ok) {
        setError(out.message ?? "الصور ماتحفظتش");
        return;
      }
      const variants = out.variants ?? {};
      const alt = out.alt ?? {};
      setPhotos((out.images ?? []).map((url) => ({ url, variants: variants[url] ?? {}, alt: alt[url] ?? "" })));
      setHero(out.heroImage ?? 0);
      setDirty(false);
      setNote("الصور اتحفظت — اعمل معاينة أو انشر عشان تظهر في الصفحة");
      onSaved?.();
    } catch (failure) {
      setError(humanWriteError(failure, "الصور ماتحفظتش"));
    } finally {
      setSaving(false);
    }
  }

  const fallbackAlt = name.trim() || "صورة المنتج";

  return (
    <div style={{ display: "grid", gap: 10 }}>
      {state === "loading" ? <p style={{ fontSize: 12, color: "var(--text-secondary)", margin: 0 }}>بقرا صور الصفحة…</p> : null}
      {error ? <p style={{ fontSize: 12, color: "var(--error)", margin: 0 }}>{error}</p> : null}
      {note ? <p style={{ fontSize: 12, color: "var(--accent-text)", margin: 0 }}>{note}</p> : null}

      {state === "ready" ? (
        <>
          {photos.length ? (
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
              {photos.map((photo, index) => (
                <li
                  key={photo.url}
                  style={{
                    border: `1px solid ${index === hero ? "var(--accent-solid)" : "var(--border-hair)"}`,
                    borderRadius: 10,
                    padding: 8,
                    display: "grid",
                    gap: 8,
                    background: "var(--surface-card)",
                  }}
                >
                  <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                    <img src={photo.url} alt={photo.alt || fallbackAlt} width={56} height={56} style={{ width: 56, height: 56, objectFit: "cover", borderRadius: 8, flex: "0 0 auto" }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 700 }}>
                        {index === hero ? "الصورة الرئيسية" : `صورة ${index + 1}`}
                        {photo.bytes ? <span style={{ fontWeight: 400, color: "var(--text-secondary)" }}>{` · ${humanBytes(photo.bytes)}`}</span> : null}
                      </div>
                      <div style={{ display: "flex", gap: 6, marginTop: 6, flexWrap: "wrap" }}>
                        <button
                          type="button"
                          onClick={() => {
                            setHero(index);
                            setDirty(true);
                          }}
                          disabled={index === hero}
                          style={{ minHeight: 32, padding: "0 10px", borderRadius: 8, border: "1px solid var(--border-default)", background: "var(--surface-card)", color: "var(--text-primary)", font: "inherit", fontSize: 12, cursor: index === hero ? "default" : "pointer", opacity: index === hero ? 0.6 : 1 }}
                        >
                          خليها الرئيسية
                        </button>
                        <button type="button" onClick={() => move(index, -1)} disabled={index === 0} aria-label="طلّع صورة" style={{ minHeight: 32, minWidth: 32, borderRadius: 8, border: "1px solid var(--border-default)", background: "var(--surface-card)", color: "var(--text-primary)", cursor: index === 0 ? "default" : "pointer", opacity: index === 0 ? 0.5 : 1 }}>
                          ↑
                        </button>
                        <button type="button" onClick={() => move(index, 1)} disabled={index === photos.length - 1} aria-label="نزّل صورة" style={{ minHeight: 32, minWidth: 32, borderRadius: 8, border: "1px solid var(--border-default)", background: "var(--surface-card)", color: "var(--text-primary)", cursor: index === photos.length - 1 ? "default" : "pointer", opacity: index === photos.length - 1 ? 0.5 : 1 }}>
                          ↓
                        </button>
                        {removing === photo.url ? (
                          <>
                            <button type="button" onClick={() => drop(photo.url)} style={{ minHeight: 32, padding: "0 10px", borderRadius: 8, border: "none", background: "var(--error)", color: "#fff", font: "inherit", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
                              اشيلها
                            </button>
                            <button type="button" onClick={() => setRemoving(null)} style={{ minHeight: 32, padding: "0 10px", borderRadius: 8, border: "1px solid var(--border-default)", background: "var(--surface-card)", color: "var(--text-primary)", font: "inherit", fontSize: 12, cursor: "pointer" }}>
                              سيبها
                            </button>
                          </>
                        ) : (
                          <button type="button" onClick={() => setRemoving(photo.url)} style={{ minHeight: 32, padding: "0 10px", borderRadius: 8, border: "1px solid var(--border-default)", background: "var(--surface-card)", color: "var(--text-secondary)", font: "inherit", fontSize: 12, cursor: "pointer" }}>
                            شيلها
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  <label style={{ display: "grid", gap: 4 }}>
                    <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>وصف الصورة (بيتقرا في جوجل وقارئ الشاشة)</span>
                    <input
                      value={photo.alt}
                      onChange={(event) => {
                        const next = event.target.value;
                        setPhotos((was) => was.map((item) => (item.url === photo.url ? { ...item, alt: next } : item)));
                        setDirty(true);
                      }}
                      placeholder={fallbackAlt}
                      maxLength={200}
                      style={{ width: "100%", padding: "7px 10px", borderRadius: 8, border: "1px solid var(--border-default)", font: "inherit", fontSize: 12, background: "var(--surface-card)", color: "var(--text-primary)" }}
                    />
                  </label>
                </li>
              ))}
            </ul>
          ) : (
            <p style={{ fontSize: 12, color: "var(--text-secondary)", margin: 0 }}>مفيش صور على الصفحة دي لسه — والنشر بيترفض من غير صورة واحدة.</p>
          )}

          <ImageDrop value={[]} onChange={added} count={photos.length} max={12} />

          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => void save()}
              disabled={saving || !dirty}
              style={{
                minHeight: 40,
                padding: "0 16px",
                borderRadius: 10,
                border: "none",
                background: "var(--accent-solid)",
                color: "#fff",
                font: "inherit",
                fontWeight: 700,
                cursor: saving || !dirty ? "default" : "pointer",
                opacity: saving || !dirty ? 0.55 : 1,
              }}
            >
              {saving ? "بيحفظ…" : "احفظ الصور"}
            </button>
            <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>{`${photos.length} صورة${dirty ? " · فيه تغيير مش محفوظ" : ""}`}</span>
          </div>
        </>
      ) : null}
    </div>
  );
}
