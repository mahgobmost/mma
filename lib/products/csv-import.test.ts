// استيراد الـCSV: 120 صف، 5 فيهم بايظين بقصد، والنتيجة لازم تكون 115 دخلوا و5 بأسبابهم.
//
// الاختبار ده هو العقد اللي الشاشة بتوعد بيه التاجر: مفيش صف بيتسقط بصمت. لو يوم من الأيام صف
// اتسقط من غير سبب، الرقم هنا بيبان ناقص قبل ما التاجر يبان عليه.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { latinDigits, planImport, problemCounts, readCsvLines, remainingAfter, splitCsvLine, summaryLine, validateImportRows } from "./csv-import";

const root = process.cwd();
const bytesOf = (text: string): Uint8Array => new TextEncoder().encode(text);

/** ملف فيه 120 صف، و5 بايظين بقصد في سطور معروفة. */
function fileWithFiveBadRows(): Uint8Array {
  const lines: string[] = ["الاسم,السعر,الكمية"];
  for (let index = 1; index <= 120; index += 1) {
    const line = index + 1;
    if (line === 10) lines.push(`منتج ${index},abc,4`); // سعر نص
    else if (line === 25) lines.push(`,349,2`); // اسم فاضي
    else if (line === 60) lines.push("منتج 5,349,2"); // مكرر مع السطر 5
    else if (line === 90) lines.push(`منتج ${index},349`); // عمود ناقص
    else lines.push(`منتج ${index},${100 + index},3`);
  }
  const text = lines.join("\n");
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  text.split("\n").forEach((line, position) => {
    if (position + 1 === 100) {
      // سطر ترميزه مش UTF-8: بايتين مش صالحين في نص UTF-8.
      // الاسم بايتاته مش UTF-8، والباقي سليم — فالسبب الوحيد لرفض السطر هو الترميز.
      parts.push(new Uint8Array([0xff, 0xfe, ...new TextEncoder().encode(",349,3")]));
    } else {
      parts.push(encoder.encode(line));
    }
    if (position + 1 < text.split("\n").length) parts.push(new Uint8Array([0x0a]));
  });
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

describe("قراية الملف", () => {
  it("علامة التنصيص بتحمي الفاصلة، والفاصلة المنقوطة بتقسم برضه", () => {
    expect(splitCsvLine('"سيرم, 50 مل",349')).toEqual(["سيرم, 50 مل", "349"]);
    expect(splitCsvLine("الاسم;السعر;الكمية")).toEqual(["الاسم", "السعر", "الكمية"]);
    expect(splitCsvLine('"علامة ""تنصيص"" جوه"')).toEqual(['علامة "تنصيص" جوه']);
  });

  it("BOM في أول الملف مابيخليش أول عمود اسمه غلط", () => {
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, ...bytesOf("الاسم,السعر\nسيرم,349")]);
    const { lines } = readCsvLines(bytes);
    expect(lines[0]).toBe("الاسم,السعر");
  });

  it("السطر البايظ ترميزه بيترصد لوحده، والملف مابيتوقفش", () => {
    const bytes = fileWithFiveBadRows();
    const { lines, badLines, fileProblem } = readCsvLines(bytes);
    expect(lines.length).toBe(121);
    expect(badLines).toEqual([100]);
    expect(fileProblem).toContain("UTF-8");
  });
});

describe("الخطة: 120 صف و5 بايظين", () => {
  const plan = planImport({ bytes: fileWithFiveBadRows() });

  it("115 سليم و5 مرفوضين — مفيش صف ضاع", () => {
    expect(plan.total).toBe(120);
    expect(plan.accepted.length).toBe(115);
    expect(plan.rejected.length).toBe(5);
    expect(plan.accepted.length + plan.rejected.length).toBe(plan.total);
  });

  it("كل رفض بسطر وعمود وسبب", () => {
    const byLine = new Map(plan.problems.map((problem) => [problem.line, problem]));
    expect(byLine.get(10)?.column).toBe("السعر");
    expect(byLine.get(10)?.message).toContain("مش رقم");
    expect(byLine.get(25)?.column).toBe("الاسم");
    expect(byLine.get(25)?.message).toContain("فاضي");
    expect(byLine.get(60)?.column).toBe("الاسم");
    expect(byLine.get(60)?.message).toContain("مكرر");
    expect(byLine.get(60)?.message).toContain("5");
    expect(byLine.get(90)?.message).toContain("عمود ناقص");
    expect(byLine.get(100)?.column).toBe("الترميز");
    expect(plan.problems.length).toBe(5);
  });

  it("الجملة اللي بتتقال قبل الاستيراد وبعده", () => {
    expect(summaryLine({ accepted: plan.accepted.length, rejected: plan.rejected.length, total: plan.total })).toBe("دخل 115 · اترفض 5 من 120");
  });
});

describe("قواعد الصف", () => {
  const plan = (csv: string, existing: string[] = []) => planImport({ bytes: bytesOf(csv), existing });

  it("سعر فاضي مسموح — منتج بلا سعر حالة حقيقية، والعمود نفسه لازم يكون في العنوان", () => {
    const ok = plan("الاسم,السعر\nسيرم,");
    expect(ok.accepted.length).toBe(1);
    expect(ok.accepted[0]?.price).toBeNull();

    const noColumn = plan("الاسم,الكمية\nسيرم,3");
    expect(noColumn.missingColumns).toEqual(["السعر"]);
    expect(noColumn.accepted.length).toBe(0);
  });

  it("الأرقام العربية-الهندية وفواصل الآلاف بتتقري", () => {
    expect(latinDigits("٣٤٩")).toBe("349");
    const ok = plan("الاسم,السعر,الكمية\nسيرم,\"1,200\",٣");
    expect(ok.accepted[0]?.price).toBe(1200);
    expect(ok.accepted[0]?.stock).toBe(3);
  });

  it("الاسم الموجود في المتجر أصلاً بيترفض برسالة، مش بيتضاف مرتين", () => {
    const dup = plan("الاسم,السعر\nسيرم مرطب,349", ["سيرم مرطب"]);
    expect(dup.rejected.length).toBe(1);
    expect(dup.problems[0]?.message).toContain("موجود بالفعل");
  });

  it("عمود الصورة بيترفض بسببه، ومعدود في التقرير", () => {
    const withImage = plan("الاسم,السعر,الصورة\nسيرم,349,https://example.com/a.jpg");
    expect(withImage.rejected.length).toBe(1);
    expect(withImage.problems[0]?.column).toBe("الصورة");
    expect(withImage.problems[0]?.message).toContain("ارفع صور المنتجات");
    expect(problemCounts(withImage.problems)).toEqual([{ column: "الصورة", rows: 1 }]);
  });

  it("العملة لازم 3 حروف، والكمية عدد صحيح", () => {
    const bad = plan("الاسم,السعر,العملة,الكمية\nسيرم,349,جنيه مصري,2.5");
    expect(bad.problems.map((problem) => problem.column).sort()).toEqual(["العملة", "الكمية"]);
  });

  it("سطر فاضي في النص مابيتحسبش صف", () => {
    const withBlank = plan("الاسم,السعر\nسيرم,349\n\nكريم,120");
    expect(withBlank.total).toBe(2);
  });
});

describe("الدفعات: ملف كبير بيتوقف برقم، مش في صمت", () => {
  it("remaining = المطلوب ناقص اللي اتشال واللي دخل", () => {
    expect(remainingAfter({ total: 100000, done: 0, imported: 500 })).toBe(99500);
    expect(remainingAfter({ total: 120, done: 5, imported: 115 })).toBe(0);
    expect(remainingAfter({ total: 120, done: 5, imported: 115, })).toBe(0);
    // مابينزلش تحت الصفر لو الرد اتكرر
    expect(remainingAfter({ total: 10, done: 10, imported: 10 })).toBe(0);
  });

  it("ملف 100 ألف صف: 200 دفعة، وكل دفعة بتقول فاضل كام", () => {
    const lines = ["الاسم,السعر"];
    for (let index = 1; index <= 100000; index += 1) lines.push(`منتج ${index},${100 + (index % 900)}`);
    const started = Date.now();
    const plan = planImport({ bytes: new TextEncoder().encode(lines.join("\n")) });
    const ms = Date.now() - started;
    expect(plan.total).toBe(100000);
    expect(plan.accepted.length).toBe(100000);
    expect(plan.rejected.length).toBe(0);
    const windows = Math.ceil(plan.accepted.length / 500);
    expect(windows).toBe(200);
    // القراية والفحص لـ100 ألف صف لازم يخلصوا في وقت معقول في المتصفح — ده اللي بيخلي الدفعات ممكنة.
    expect(ms).toBeLessThan(20000);
  });

  it("الفحص المشترك بيدي نفس نتيجة ملف كامل — المعاينة والتقرير مابيختلفوش", () => {
    const csv = "الاسم,السعر\nسيرم,349\n,120\nسيرم,349";
    const fromFile = planImport({ bytes: new TextEncoder().encode(csv) });
    const fromRows = validateImportRows([
      { line: 2, name: "سيرم", price: "349", salePrice: null, currency: null, stock: null, collection: null, description: null },
      { line: 3, name: "", price: "120", salePrice: null, currency: null, stock: null, collection: null, description: null },
      { line: 4, name: "سيرم", price: "349", salePrice: null, currency: null, stock: null, collection: null, description: null },
    ]);
    expect(fromRows.accepted.length).toBe(fromFile.accepted.length);
    expect(fromRows.problems.map((problem) => problem.column).sort()).toEqual(fromFile.problems.map((problem) => problem.column).sort());
  });
});

describe("الراوت والشاشة", () => {
  const route = readFileSync(join(root, "app/api/products/import/route.ts"), "utf8");
  const page = readFileSync(join(root, "app/products/import/page.tsx"), "utf8");
  const products = readFileSync(join(root, "app/products/page.tsx"), "utf8");

  it("الراوت بيحرس المتجر وبيفلتر بيه في الاستعلام", () => {
    expect(route).toContain("callerOf(request)");
    expect(route).toContain("canEditWorkspace(guard.caller, workspaceId)");
    expect(route).toContain('.eq("workspace_id", workspaceId)');
  });

  it("الكتابة بتقرا الصف اللي رجع، ومفيش لف بنداء قاعدة بيانات جوه الراوت", () => {
    expect(route).toContain('.select("id")');
    expect(route).not.toMatch(/for \([^)]*\)[^{]*\{[^}]*await sb[\s\S]*?\}/);
    expect(route).not.toMatch(/while \([^)]*\)[^{]*\{[^}]*await sb/);
  });

  it("الرد بيقول دخل كام وفاضل كام — مش «ok» وخلاص", () => {
    expect(route).toContain("imported,");
    expect(route).toContain("remaining,");
    expect(route).toContain("complete: remaining === 0");
    expect(route).toContain("remainingAfter(");
  });

  it("الشاشة بتقسّم لدفعات وبتوقف برقم لما تحصل مشكلة", () => {
    expect(page).toContain("const WINDOW = 500");
    expect(page).toContain("while (sent < accepted.length)");
    expect(page).toContain("remaining");
    expect(page).toContain("فاضل");
    expect(page).toContain("كمّل الاستيراد");
  });

  it("المعاينة الأول وبعدين الكتابة", () => {
    expect(page).toContain('form.append("file", picked)');
    expect(page).toContain("JSON.stringify({ workspace: pickedWorkspace, total: from.total");
    expect(page).toContain("هيدخل");
    expect(page).toContain("سطر ${problem.line}");
  });

  it("زرار الاستيراد مقفول بسبب ظاهر لما مفيش صف سليم", () => {
    expect(page).toContain("why={!canImport");
  });

  it("الاستيراد متوصل من شاشة المنتجات", () => {
    expect(products).toContain('href="/products/import"');
    expect(products).toContain("استيراد CSV");
  });
});
