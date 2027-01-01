// Putting the export in the bucket, and handing back a link that expires.
//
// The bucket is private, so the link is the only way to the file and it is a signed URL with a short
// life. Nothing here reads a key from code: the service key comes from the environment by name, and a
// missing one is a refusal rather than a quiet fallback to the anon key (which could not write anyway).

export const EXPORT_BUCKET = "exports";
/** A link that lives an hour. Long enough to download, short enough that a leaked link dies. */
export const LINK_SECONDS = 3600;

export function exportEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.EXPORT_ENABLED === "on";
}

/** The service key, by name. Absent means the export cannot run, and says so. */
export function serviceKey(env: Record<string, string | undefined> = process.env): { ok: true; key: string } | { ok: false; reason: string } {
  const key = (env.SUPABASE_SERVICE_KEY ?? "").trim();
  if (!key) return { ok: false, reason: "service_key_missing: SUPABASE_SERVICE_KEY مش متضبط" };
  return { ok: true, key };
}

/** Where the file goes: workspace, then project, then a timestamp. Stable and readable. */
export function exportKey(workspaceId: string, projectId: string, at: Date): string {
  const stamp = at.toISOString().replace(/[:.]/g, "-");
  return `${workspaceId}/${projectId}/export-${stamp}.json`;
}

type Storage = {
  storage: {
    from: (bucket: string) => {
      upload: (path: string, body: string, options?: { contentType?: string; upsert?: boolean }) => Promise<{ error: { message: string } | null }>;
      createSignedUrl: (path: string, expiresIn: number) => Promise<{ data: { signedUrl: string } | null; error: { message: string } | null }>;
    };
  };
};

/** Write the file. A failure is returned, never thrown: the job reports it and the queue retries. */
export async function storeExport(sb: Storage, key: string, body: string, contentType = "application/json"): Promise<{ ok: boolean; error: string | null }> {
  const { error } = await sb.storage.from(EXPORT_BUCKET).upload(key, body, { contentType, upsert: true });
  return error ? { ok: false, error: error.message } : { ok: true, error: null };
}

/**
 * Sign a link to the file that dies after an hour.
 *
 * `workspaceId` لما بيتبعت، المفتاح لازم يبدأ بـ`<workspaceId>/`: المفتاح بيتكوّن من صف المهمة، ومفتاح
 * الخدمة بيتخطى RLS الـbucket — فمفتاح مبني من ريكوست كان هيوقّع ملف تصدير مساحة تانية. التحقق قبل
 * التوقيع، مش بعده.
 */
export async function signExport(
  sb: Storage,
  key: string,
  seconds = LINK_SECONDS,
  workspaceId?: string,
): Promise<{ ok: boolean; url: string | null; error: string | null }> {
  if (workspaceId !== undefined && !key.startsWith(`${workspaceId}/`)) {
    return { ok: false, url: null, error: "export_key_foreign: المفتاح مش تابع للمساحة اللي طلبته" };
  }
  const { data, error } = await sb.storage.from(EXPORT_BUCKET).createSignedUrl(key, seconds);
  if (error) return { ok: false, url: null, error: error.message };
  return { ok: true, url: data?.signedUrl ?? null, error: null };
}
