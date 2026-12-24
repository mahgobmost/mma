// The social endpoint: posts in, copy out.
//
// The model writes the copy; this route checks it against each channel's limits and the
// owner's rules, then answers with two views of the same set — the clean copy to paste, and
// the annotated copy with channel, journey stage and source on every post. A set that fails
// is answered with the reasons and the questions, never trimmed down silently.
import { NextResponse } from "next/server";
import { CHANNELS, JOURNEYS } from "../../../lib/distribution";
import { checkPosts, renderPosts } from "../../../lib/social/render";

export const dynamic = "force-dynamic";

/** The channel and journey lists, so a screen builds its form without copying them. */
export async function GET() {
  return NextResponse.json({ ok: true, channels: CHANNELS, journeys: JOURNEYS });
}

export async function POST(request: Request) {
  let body: { posts?: unknown; brandName?: string; link?: string; bannedWords?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body", message: "الطلب مش JSON صالح." }, { status: 400 });
  }

  const brandName = String(body.brandName ?? "").trim();
  if (!brandName) {
    return NextResponse.json({ ok: false, code: "missing_brand", message: "اسم البراند مطلوب — البوستات بتتكتب باسمه." }, { status: 400 });
  }
  // The link is the store's own order link, never one the model wrote.
  const link = String(body.link ?? "").trim();
  if (link && !/^https?:\/\/[^\s]+$/i.test(link)) {
    return NextResponse.json({ ok: false, code: "bad_link", message: "رابط الطلب لازم يكون رابط كامل يبدأ بـhttps." }, { status: 400 });
  }

  const bannedWords = Array.isArray(body.bannedWords) ? body.bannedWords.map((w) => String(w ?? "")).filter(Boolean) : [];
  const checked = checkPosts(body.posts, { bannedWords });

  if (!checked.ok) {
    return NextResponse.json(
      {
        ok: false,
        code: "posts_incomplete",
        message: "في بوستات مش عدّت الشروط — الأسباب والأسئلة تحت.",
        errors: checked.errors,
        dropped: checked.dropped,
        kept: checked.posts.length,
      },
      { status: 422 },
    );
  }

  const rendered = renderPosts(checked.posts, { brandName, link: link || undefined });
  return NextResponse.json({
    ok: true,
    publish: rendered.publish,
    annotated: rendered.annotated,
    coverage: rendered.coverage,
    missing: rendered.missing,
    questions: rendered.questions,
  });
}
