// A product's collection is one label on one row, and this route writes exactly that: it reads the row
// under the caller's own token (so the database's membership policies decide), sets the label, then
// reads it again and refuses to say «اتحفظ» unless the stored value is the one that was asked for.
import { NextResponse } from "next/server";
import { liveRows } from "@/lib/api/live-rows";
import { humanWriteError } from "@/lib/ui/error-text";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { isObjectBody, NOT_AN_OBJECT } from "../body";
import { callerOf, canEditWorkspace, forbiddenEdit } from "../../../../lib/api/workspace-guard";
import { rateLimit } from "@/lib/gateway/route-limit";

export const dynamic = "force-dynamic";

const LIMIT = 40;

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, message: "Supabase مش متظبط." }, { status: 500 });
  const auth = request.headers.get("authorization") ?? "";
  // The limit runs before the token is read: a flood that never signs in is still a flood, and a
  // guard placed after the auth check only counts the callers who already have an account.
  const blocked = rateLimit(request, "/api/products/collection");
  if (blocked) return blocked;
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, message: "محتاج تسجيل دخول." }, { status: 401 });

  let body: { productId?: string; collection?: string };
  try {
    const parsed: unknown = await request.json();
    // `null` parses, and reading a field off it throws into a 500 with an empty body.
    if (!isObjectBody(parsed)) return NextResponse.json({ ok: false, message: NOT_AN_OBJECT }, { status: 400 });
    body = parsed as typeof body;
  } catch {
    return NextResponse.json({ ok: false, message: "الجسم مش JSON." }, { status: 400 });
  }
  const productId = String(body.productId ?? "").trim();
  if (!productId) return NextResponse.json({ ok: false, message: "مفيش منتج محدد." }, { status: 400 });
  const raw = typeof body.collection === "string" ? body.collection.trim().slice(0, LIMIT) : "";
  const collection: string | null = raw ? raw : null;

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const read = await liveRows(
    () => sb.from("store_products").select("id,collection,deleted_at,workspace_id").eq("id", productId).is("deleted_at", null).maybeSingle(),
    () => sb.from("store_products").select("id,collection,workspace_id").eq("id", productId).maybeSingle(),
  );
  if (read.error) return NextResponse.json({ ok: false, code: "read_failed", message: humanWriteError(read.error) }, { status: 400 });
  if (!read.data) return NextResponse.json({ ok: false, code: "not_found", message: "المنتج مش موجود أو مش من حقك تعدله." }, { status: 404 });
  // التسمية تعديل: عضو مشاهدة بيقرا المنتجات ومايسمّيهاش. الحارس قبل الكتابة، مش بعدها.
  const caller = await callerOf(request);
  if (!caller.ok) return caller.response;
  if (!canEditWorkspace(caller.caller, (read.data as { workspace_id?: string | null }).workspace_id ?? null)) return forbiddenEdit();
  if ((read.data as { deleted_at?: string | null }).deleted_at) {
    return NextResponse.json({ ok: false, code: "product_deleted", message: "المنتج ده ممسوح — مش بيتعدّل. رجّعه من «الممسوح» الأول." }, { status: 409 });
  }

  const write = await liveRows(
    () => sb.from("store_products").update({ collection }).eq("id", productId).is("deleted_at", null).select("id,collection"),
    () => sb.from("store_products").update({ collection }).eq("id", productId).select("id,collection"),
  );
  if (write.error) return NextResponse.json({ ok: false, code: "write_failed", message: humanWriteError(write.error) }, { status: 400 });
  if (!((write.data ?? []) as unknown[]).length) return NextResponse.json({ ok: false, code: "write_refused", message: "مش من حقك تعدّل المنتج ده." }, { status: 403 });

  const verify = await sb.from("store_products").select("collection").eq("id", productId).maybeSingle();
  if (verify.error) return NextResponse.json({ ok: false, code: "verify_failed", message: humanWriteError(verify.error, "مقدرناش نتأكد من الحفظ.") }, { status: 500 });
  const stored = ((verify.data as { collection: string | null } | null)?.collection ?? null) || null;
  if (stored !== collection) {
    return NextResponse.json({ ok: false, code: "not_saved", message: "القيمة اللي اتحفظت مش هي اللي اتبعتت — التعديل مااتحفظش." }, { status: 409 });
  }
  return NextResponse.json({ ok: true, productId, collection: stored });
}
