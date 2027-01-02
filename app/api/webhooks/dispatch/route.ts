// عامل التسليم: بياخد دفعة مستحقة من القاعدة، بيوقّع، بيبعت، وبيسجّل النتيجة.
//
// الحارس زي `/api/jobs/tick` بالحرف: الكرون جوّه الـWorker بهيدر داخلي، أو من برّه بالسر —
// والاتنين من `lib/gateway/cron-auth.ts` (مقارنة ثابتة الوقت، ومقفول بـCRON_ENABLED).
// مفيش مستخدم بيشغّل ده: التسليم شغل النظام، والصفوف مقفولة في القاعدة بـ`for update skip locked`.
import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_URL, isConfigured } from "@/lib/config";
import { authorized, internalCron } from "@/lib/gateway/cron-auth";
import { serviceKey } from "@/lib/exports/store";
import { dispatchDue, SEND_TIMEOUT_MS, type DueDelivery, type EndpointRow } from "@/lib/webhooks/dispatch";

export const dynamic = "force-dynamic";

const BATCH = 20;

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });

  const auth = request.headers.get("authorization") ?? "";
  const cron = internalCron(request) ? { ok: true, reason: null } : authorized(auth, process.env.CRON_SECRET);
  if (!cron.ok) {
    return NextResponse.json({ ok: false, code: "not_authorized", message: `مش من حقك تشغّل التسليم — ${cron.reason}` }, { status: 401 });
  }

  const key = serviceKey();
  if (!key.ok) return NextResponse.json({ ok: false, code: "service_key_missing", message: key.reason }, { status: 500 });
  const sb: SupabaseClient = createClient(SUPABASE_URL, key.key, { auth: { persistSession: false, autoRefreshToken: false } });

  const result = await dispatchDue(
    {
      claim: async (limit) => {
        const due = await sb.rpc("webhook_claim", { p_limit: limit });
        if (due.error) throw new Error(due.error.message);
        return (due.data ?? []) as DueDelivery[];
      },
      endpoint: async (id) => {
        const row = await sb.from("webhook_endpoints").select("id,url,active,disabled_at").eq("id", id).maybeSingle();
        return (row.data as EndpointRow | null) ?? null;
      },
      // السر بيفك في القاعدة (service_role بس) — التطبيق مابيشوفش المفتاح ولا الصف المشفّر.
      secret: async (id) => {
        const secret = await sb.rpc("webhook_secret", { p_endpoint_id: id });
        if (secret.error) return null;
        return (secret.data as string | null) ?? null;
      },
      send: async (url, init) => {
        // مهلة: endpoint بطيء مايعلّقش الدورة. الرسالة اللي بتفشل بتتسجل بفشلها وبتتعاد بفواصل.
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), SEND_TIMEOUT_MS);
        try {
          const response = await fetch(url, { ...init, signal: controller.signal });
          return { status: response.status };
        } finally {
          clearTimeout(timer);
        }
      },
      record: async (deliveryId, ok, status, error) => {
        const written = await sb.rpc("webhook_record", { p_delivery_id: deliveryId, p_ok: ok, p_status_code: status, p_error: error });
        if (written.error) throw new Error(written.error.message);
        return written.data;
      },
    },
    BATCH,
  );

  return NextResponse.json({ ok: true, ...result });
}
