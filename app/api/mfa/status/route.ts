// حالة المصادقة الثانية للحساب اللي بيسأل — الشاشات بتقرا منها قبل ما تعرض أي حاجة.
//
// بتقول أربع حقائق منفصلة: الحساب مفعّل؟ الحساب ده ملزم أصلًا؟ الجلسة دي عدّت؟ وفاضل كام رمز احتياطي.
// والرد بيقول كمان الشاشة اللي المفروض تتفتح، عشان قرار «فين أروح» مايتكررش في كل شاشة بشكل مختلف.
import { NextResponse } from "next/server";
import { askerOf, readState, sessionKey, refusal } from "@/lib/mfa/server";
import { enforcementOn, gateFor, nextScreen, statusLine } from "@/lib/mfa/policy";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const who = await askerOf(request);
  if (!who.ok) return who.response;

  const key = await sessionKey(who.token);
  const state = await readState(who.client, key);
  // حالة مش مقروءة = مفيش قرار: الطلب بيقف بدل ما يعدّي على إن «مفيش مصادقة تانية».
  if (!state) return refusal("mfa_state_unavailable", "مقدرناش نتأكد من حالة المصادقة الثانية دلوقتي — جرّب تاني بعد شوية.", 503);
  const enforce = enforcementOn();
  const gate = gateFor(state, { enforce });

  return NextResponse.json(
    {
      ok: true,
      enrolled: state.enrolled,
      pending: state.pending,
      required: state.required,
      verified: state.verified,
      codes_left: state.codesLeft,
      locked_until: state.lockedUntil,
      message: statusLine(state),
      next: nextScreen(state, { enforce }),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
