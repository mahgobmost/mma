// مستقبل تقارير CSP — بيستقبل، بيلخّص، وبيسجّل سطر واحد. مش بيخزّن حاجة.
//
// السياسة الكاملة لسه في وضع التقرير (`lib/security/headers.ts`)، والوجهة دي هي اللي بتخليها مفيدة:
// من غير مستقبل، سياسة تقرير بتبلّغ حد. الراوت عام بطبيعته (المتصفح بيبعته بلا جلسة)، فبياخد:
//   • حد ٦٠ تقرير في الدقيقة لكل عنوان — التقارير بتتكرر بسرعة، ومفيش سبب نسمح بإغراق اللوج؛
//   • سقف ٨ كيلوبايت للجسم، وأي حاجة أكبر بتترمي قبل ما تتقرا؛
//   • ٢٠٤ في كل الحالات (حتى الرفض): المتصفح مش محتاج يعرف حاجة، ومش عايزينه يعيد المحاولة.
import { NextResponse } from "next/server";
import { summariseCspReport } from "@/lib/security/csp-report";
import { take, type BucketState } from "@/lib/gateway/rate-limit";

export const dynamic = "force-dynamic";

const LIMIT = { limit: 60, windowMs: 60_000 };
const MAX_BODY = 8 * 1024;
const buckets = new Map<string, BucketState>();

const noContent = () => new NextResponse(null, { status: 204 });

export async function POST(request: Request) {
  const ip = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
  const gate = take(buckets.get(ip), LIMIT, Date.now());
  buckets.set(ip, gate.state);
  if (!gate.allowed) return noContent();

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(declared) && declared > MAX_BODY) return noContent();

  let text = "";
  try {
    text = (await request.text()).slice(0, MAX_BODY);
  } catch {
    return noContent();
  }

  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    return noContent();
  }

  const line = summariseCspReport(body);
  if (line) console.warn(`[csp] ${line}`);
  return noContent();
}
