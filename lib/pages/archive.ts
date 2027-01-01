// «رجّعها» من الأرشيف: عملية منفصلة عن «رجّع اللي قبلها». الرجوع من الأرشيف بيرجّع الصفحة للقايمة،
// ومابيلمسش المحتوى. القرار إن القاعدة تضمن القاعدة: الدالة `unarchive_landing_page` هي اللي بتشيل
// `archived_at` وبتحرّر الرابط لو بقى متاخد — بدل ما الواجهة تحاول كتابتين وتخمّن أي واحدة نجحت.

type RpcClient = {
  rpc: (name: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
};

export async function unarchivePage(sb: RpcClient, pageId: string): Promise<{ ok: boolean; message: string; slugFreed: boolean }> {
  if (!pageId) return { ok: false, message: "مفيش صفحة أرجّعها.", slugFreed: false };
  const call = await sb.rpc("unarchive_landing_page", { p_page: pageId });
  if (call.error) {
    if (/could not find the function|does not exist|schema cache/i.test(call.error.message)) {
      return { ok: false, message: "الرجوع من الأرشيف محتاج تحديث القاعدة (`unarchive_landing_page`) — لسه ماتطبقش على المتجر ده.", slugFreed: false };
    }
    return { ok: false, message: `الرجوع مامشيش — ${call.error.message}`, slugFreed: false };
  }
  const body = (call.data ?? {}) as { ok?: boolean; slug_freed?: boolean; already_live?: boolean; message?: string };
  if (!body.ok) return { ok: false, message: body.message ?? "الرجوع مامشيش — جرّب تاني.", slugFreed: false };
  if (body.already_live === true) return { ok: true, message: "الصفحة كانت حيّة أصلًا — مفيش حاجة اتغيرت.", slugFreed: false };
  if (body.slug_freed === true) {
    return { ok: true, message: "الصفحة رجعت، بس رابطها القديم بقى مستخدم — اختار رابط جديد قبل النشر.", slugFreed: true };
  }
  return { ok: true, message: "الصفحة رجعت للقايمة.", slugFreed: false };
}
