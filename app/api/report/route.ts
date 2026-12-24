// The report endpoint: the run's stored output in, the seven-section document out.
//
// The page is built here, from what the database has. Nothing is asked of a model, so a
// report can be produced while the model allowance is spent — and it can never contain a
// sentence nobody wrote.
import { NextResponse } from "next/server";
import { buildReport, type ReportInput } from "../../../lib/report/build";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: ReportInput;
  try {
    body = (await request.json()) as ReportInput;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body", message: "الطلب مش JSON صالح." }, { status: 400 });
  }

  if (!body?.project?.name || !String(body.project.name).trim()) {
    return NextResponse.json({ ok: false, code: "missing_project", message: "اسم المشروع مطلوب." }, { status: 400 });
  }
  if (!Array.isArray(body.stages) || body.stages.length === 0) {
    return NextResponse.json({ ok: false, code: "no_stages", message: "مفيش مراحل في الطلب — التقرير بيتكتب من مخرج المراحل." }, { status: 400 });
  }

  const report = buildReport(body);
  return NextResponse.json({
    ok: true,
    html: report.html,
    numbers: report.numbers,
    numbersLine: report.numbersLine,
    questions: report.questions,
    notStored: report.notStored,
  });
}
