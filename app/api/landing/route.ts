// The landing page endpoint: slots in, a whole page out.
//
// The model never returns HTML here. It returns the slots (text), this route checks them,
// renders the repository's template, and answers with the page plus what it had to drop
// and the questions it had to ask. A page that cannot be rendered is an error with the
// reason, never a half-page.
import { NextResponse } from "next/server";
import { checkSlots, renderLanding, SLOTS } from "../../../lib/landing/render";

export const dynamic = "force-dynamic";

/** The slot schema, so a screen can build the form without copying the list. */
export async function GET() {
  return NextResponse.json({ ok: true, slots: SLOTS });
}

export async function POST(request: Request) {
  let body: { slots?: unknown; brandName?: string; ctaHref?: string; productName?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body", message: "الطلب مش JSON صالح." }, { status: 400 });
  }

  const brandName = String(body.brandName ?? "").trim();
  const ctaHref = String(body.ctaHref ?? "").trim();
  if (!brandName) {
    return NextResponse.json({ ok: false, code: "missing_brand", message: "اسم البراند مطلوب — الصفحة بتتكتب باسمه." }, { status: 400 });
  }
  // The link is the store's own order link, never one the model wrote: a page that sends
  // buyers to a made-up URL is worse than a page with no button.
  if (!/^https?:\/\/[^\s]+$/i.test(ctaHref)) {
    return NextResponse.json({ ok: false, code: "bad_cta", message: "رابط الطلب لازم يكون رابط كامل يبدأ بـhttps." }, { status: 400 });
  }

  const checked = checkSlots(body.slots);
  if (!checked.ok) {
    const questions = checked.missing.filter((m) => m.required).map((m) => `${m.label}: ${m.question}`);
    return NextResponse.json(
      { ok: false, code: "slots_incomplete", message: "الصفحة محتاجة حقول ناقصة — الأسئلة تحت.", questions, errors: checked.errors },
      { status: 422 },
    );
  }

  const page = renderLanding(checked.values, { brandName, ctaHref, productName: body.productName }, checked.missing);
  return NextResponse.json({ ok: true, html: page.html, omitted: page.omitted, questions: page.questions, errors: checked.errors });
}
