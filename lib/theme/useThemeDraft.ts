// lib/theme/useThemeDraft.ts
//
// Draft / publish / undo for a store theme, stored inside the same
// landing_pages.body JSONB the store already reads. No migration:
//
//   body.theme            published theme id      (the visitor reads this)
//   body.themeOverrides   published overrides     (the visitor reads this)
//   body.themeDraft       { theme, overrides, updatedAt, updatedBy }   draft only
//   body.themeHistory     last 20 published snapshots (undo/redo)
//
// The visitor never sees a draft: the store reads `theme`/`themeOverrides`, and
// only the owner's preview route reads `themeDraft`.

import { useCallback, useState } from "react";

type Snapshot = { theme: string; overrides: Record<string, string | number>; at: string; by?: string };
export type Draft = { theme: string; overrides: Record<string, string | number>; updatedAt?: string; updatedBy?: string };
type Body = {
  theme?: string;
  themeOverrides?: Record<string, string | number>;
  themeDraft?: Draft;
  themeHistory?: Snapshot[];
  [k: string]: unknown;
};

const HISTORY_CAP = 20;

async function readBody(sb: any, pageId: string) {
  const { data, error } = await sb.from("landing_pages").select("body").eq("id", pageId).maybeSingle();
  if (error) throw new Error(`قراءة الصفحة فشلت: ${error.message}`);
  return (data?.body ?? {}) as Body;
}

async function writeBody(sb: any, pageId: string, body: Body) {
  // one row, one update: the whole document is replaced atomically
  const { data, error } = await sb.from("landing_pages").update({ body }).eq("id", pageId).select("id");
  if (error) throw new Error(`الحفظ فشل: ${error.message}`);
  if (!(data ?? []).length) throw new Error("الحفظ فشل: مفيش صف اتغيّر — صلاحية التعديل ناقصة أو الصفحة اتشالت.");
}

export function useThemeDraft(sb: any, pageId: string | null, userId?: string) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** read what the editor should show: the draft if there is one, else the published state */
  const load = useCallback(async (): Promise<{ draft: Draft; published: Draft; history: Snapshot[] }> => {
    if (!pageId) throw new Error("مفيش صفحة متجر على الحساب ده.");
    const body = await readBody(sb, pageId);
    const published: Draft = { theme: body.theme ?? "prestige", overrides: body.themeOverrides ?? {} };
    return {
      draft: body.themeDraft ?? { ...published },
      published,
      history: body.themeHistory ?? [],
    };
  }, [sb, pageId]);

  /** save the draft only — the storefront does not move */
  const saveDraft = useCallback(async (draft: Draft) => {
    if (!pageId) return;
    setSaving(true); setError(null);
    try {
      const body = await readBody(sb, pageId);
      // optimistic lock: someone else edited the draft since we loaded it
      if (body.themeDraft?.updatedAt && draft.updatedAt && body.themeDraft.updatedAt !== draft.updatedAt) {
        throw new Error("فيه حد عدّل المسودة بعد ما فتحتها. حمّل النسخة الجديدة قبل الحفظ.");
      }
      const next: Draft = { ...draft, updatedAt: new Date().toISOString(), updatedBy: userId };
      await writeBody(sb, pageId, { ...body, themeDraft: next });
      return next;
    } catch (e: any) {
      setError(e?.message ?? "الحفظ فشل.");
      throw e;
    } finally { setSaving(false); }
  }, [sb, pageId, userId]);

  /** publish: draft -> published, in one write, and push a history snapshot */
  const publish = useCallback(async () => {
    if (!pageId) return;
    setSaving(true); setError(null);
    try {
      const body = await readBody(sb, pageId);
      const draft = body.themeDraft;
      if (!draft) throw new Error("مفيش مسودة تنشر.");
      const snapshot: Snapshot = {
        theme: body.theme ?? "prestige",
        overrides: body.themeOverrides ?? {},
        at: new Date().toISOString(),
        by: userId,
      };
      const history = [snapshot, ...(body.themeHistory ?? [])].slice(0, HISTORY_CAP);
      await writeBody(sb, pageId, {
        ...body,
        theme: draft.theme,
        themeOverrides: draft.overrides ?? {},
        themeDraft: { ...draft, updatedAt: new Date().toISOString() },
        themeHistory: history,
      });
      return snapshot;
    } catch (e: any) {
      setError(e?.message ?? "النشر فشل.");
      throw e;
    } finally { setSaving(false); }
  }, [sb, pageId, userId]);

  /**
   * undo: pop the last published snapshot back INTO THE DRAFT.
   * It deliberately does not touch the published state — a misclick on undo must
   * never change the live store; publishing is a separate, explicit step.
   */
  const undo = useCallback(async () => {
    if (!pageId) return;
    setSaving(true); setError(null);
    try {
      const body = await readBody(sb, pageId);
      const [last, ...rest] = body.themeHistory ?? [];
      if (!last) throw new Error("مفيش حاجة ترجع عنها.");
      const draft: Draft = {
        theme: last.theme,
        overrides: last.overrides ?? {},
        updatedAt: new Date().toISOString(),
        updatedBy: userId,
      };
      await writeBody(sb, pageId, { ...body, themeDraft: draft, themeHistory: rest });
      return draft;
    } catch (e: any) {
      setError(e?.message ?? "التراجع فشل.");
      throw e;
    } finally { setSaving(false); }
  }, [sb, pageId, userId]);

  return { load, saveDraft, publish, undo, saving, error, clearError: () => setError(null) };
}
