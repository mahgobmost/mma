// استيراد المنتجات من CSV: كل صف بيتقرا، وكل صف مرفوض بيقول ليه وبأنهي سطر وأنهي عمود.
//
// القاعدة اللي الملف ده موجود عشانها: **مفيش صف بيتسقط بصمت**. استيراد 120 صف ونجاح 115 من غير ما
// التاجر يعرف الخمسة راحوا فين = تاجر فاكر إن عنده 120 منتج وعنده 115، وده أسوأ من إن الاستيراد
// يفشل. فالمعاينة والتقرير بيقروا من نفس الدالة دي، عشان اللي اتقال قبل الاستيراد هو اللي بيتقال بعده.
//
// القراية سطر بسطر: صف فيه سطر جديد جوه علامة تنصيص بيتقسم، وبيترفض برسالة تقول عدد الخلايا مش
// مطابق للعنوان — رفض واضح أرحم من صف بيتقرا نصه.
import { NAME_MAX, nameLengthOf } from "./name-length";
import { readMoneyInput } from "./money-fields";

export type CsvProblem = { line: number; column: string; message: string };

export type ImportRow = {
  /** رقم السطر في الملف زي ما Excel بيعدّه (العنوان سطر 1). */
  line: number;
  name: string;
  price: number | null;
  salePrice: number | null;
  currency: string;
  stock: number | null;
  collection: string | null;
  description: string | null;
  problems: CsvProblem[];
};

export type ImportPlan = {
  /** عدد صفوف البيانات (مش العنوان). */
  total: number;
  accepted: ImportRow[];
  rejected: ImportRow[];
  problems: CsvProblem[];
  /** أعمدة مطلوبة مش موجودة في العنوان — كل الصفوف بترفض بسببها. */
  missingColumns: string[];
  /** عيب في الملف كله (ترميز)، مش في صف. */
  fileProblem: string | null;
  header: string[];
};

type ColumnKey = "name" | "price" | "salePrice" | "currency" | "stock" | "collection" | "description" | "image";

const ALIASES: Record<ColumnKey, string[]> = {
  name: ["name", "product", "product name", "اسم", "الاسم", "اسم المنتج"],
  price: ["price", "السعر", "سعر", "سعر البيع"],
  salePrice: ["sale_price", "sale price", "سعر العرض", "سعر بعد الخصم"],
  currency: ["currency", "العملة"],
  stock: ["stock", "quantity", "qty", "الكمية", "المخزون"],
  collection: ["collection", "المجموعة", "التصنيف"],
  description: ["description", "الوصف"],
  image: ["image", "image_url", "img", "صورة", "الصورة", "رابط الصورة"],
};

/** اللي لازم يكون موجود في العنوان، وإلا مفيش صف ينفع. */
const REQUIRED: Array<{ key: ColumnKey; label: string }> = [
  { key: "name", label: "الاسم" },
  { key: "price", label: "السعر" },
];

const normalize = (cell: string): string => cell.trim().toLowerCase().replace(/\s+/g, " ");

/** الأرقام العربية-الهندية بتتحوّل لاتينية قبل أي قراية رقم. */
export function latinDigits(raw: string): string {
  return String(raw ?? "").replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))).replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)));
}

/**
 * الملف كنص، ومعاه عيب الترميز لو فيه. السطر اللي مش UTF-8 بيترصد لوحده بدل ما يوقّع الملف كله:
 * صف واحد مكتوب بترميز غلط مش سبب لرفض 119 صف سليم.
 */
export function readCsvLines(bytes: Uint8Array): { lines: string[]; badLines: number[]; fileProblem: string | null } {
  const decode = (slice: Uint8Array): string | null => {
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(slice);
    } catch {
      return null;
    }
  };
  const whole = decode(bytes);
  if (whole !== null) {
    const text = whole.charCodeAt(0) === 0xfeff ? whole.slice(1) : whole;
    return { lines: text.split(/\r\n|\n|\r/), badLines: [], fileProblem: null };
  }
  const lines: string[] = [];
  const badLines: number[] = [];
  let start = 0;
  for (let at = 0; at <= bytes.length; at += 1) {
    const isBreak = at === bytes.length || bytes[at] === 0x0a;
    if (!isBreak) continue;
    const slice = bytes.subarray(start, at);
    const text = decode(slice);
    if (text === null) {
      badLines.push(lines.length + 1);
      lines.push(new TextDecoder("utf-8").decode(slice));
    } else {
      lines.push(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
    }
    start = at + 1;
  }
  while (lines.length && lines[lines.length - 1] === "") lines.pop();
  return {
    lines,
    badLines,
    fileProblem: "الملف مش UTF-8 — فيه سطور هتطلع رموز بدل حروف. احفظه UTF-8 من Excel وارفع تاني.",
  };
}

/** خلايا سطر واحد. علامة التنصيص بتحمي الفاصلة، و«""» بتقرا علامة تنصيص واحدة. */
export function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (let at = 0; at < line.length; at += 1) {
    const char = line[at];
    if (quoted) {
      if (char === '"') {
        if (line[at + 1] === '"') {
          cell += '"';
          at += 1;
        } else {
          quoted = false;
        }
        continue;
      }
      cell += char;
      continue;
    }
    if (char === '"') {
      quoted = true;
      continue;
    }
    if (char === "," || char === ";") {
      cells.push(cell);
      cell = "";
      continue;
    }
    cell += char;
  }
  cells.push(cell);
  return cells.map((value) => value.trim());
}

/** الاسم اللي بيتقارن بيه التكرار: مسافات متساوية وحروف صغيرة، والاسم زي ما هو بيتخزن. */
export function nameKey(name: string): string {
  return normalize(name);
}

/** صف جاي من الشاشة (بعد ما اتقرا في المتصفح) — نفس الشكل اللي الخطة بتنتجه. */
export type ImportRowInput = {
  line: number;
  name: string;
  price: string | number | null;
  salePrice: string | number | null;
  currency: string | null;
  stock: string | number | null;
  collection: string | null;
  description: string | null;
};

const moneyOf = (value: string | number | null, label: string): { value: number | null; problem: string | null } => {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0) return { value: null, problem: `${label} مش رقم صالح — لازم يكون رقم من غير سالب.` };
    return { value, problem: null };
  }
  const read = readMoneyInput(latinDigits(String(value ?? "")), label);
  return { value: read.value, problem: read.problem };
};

/**
 * الفحص الوحيد للصفوف — بيستخدمه الملف قبل الاستيراد والراوت قبل الكتابة. النسختين لازم يقولوا
 * نفس السبب لنفس الصف: تاجر شاف «دخل 115» في المعاينة لازم يشوف 115 في التقرير كمان.
 */
export function validateImportRows(
  rows: ImportRowInput[],
  options: { existing?: string[]; defaultCurrency?: string } = {},
): { accepted: ImportRow[]; rejected: ImportRow[]; problems: CsvProblem[] } {
  const { existing = [], defaultCurrency = "EGP" } = options;
  const existingKeys = new Set(existing.map(nameKey));
  const seen = new Map<string, number>();
  const checked: ImportRow[] = [];

  for (const input of rows) {
    const line = Number(input.line) || 0;
    const problems: CsvProblem[] = [];
    const name = String(input.name ?? "").trim();
    if (!name) problems.push({ line, column: "الاسم", message: "اسم المنتج فاضي." });
    else if (nameLengthOf(name) > NAME_MAX) {
      problems.push({ line, column: "الاسم", message: `الاسم ${nameLengthOf(name)} حرف — الحد ${NAME_MAX}. قصّره وارفع تاني.` });
    }

    const price = moneyOf(input.price, "السعر");
    if (price.problem) problems.push({ line, column: "السعر", message: price.problem });
    const sale = moneyOf(input.salePrice, "سعر العرض");
    if (sale.problem) problems.push({ line, column: "سعر العرض", message: sale.problem });

    const currencyRaw = String(input.currency ?? "").trim().toUpperCase();
    if (currencyRaw && !/^[A-Z]{3}$/.test(currencyRaw)) {
      problems.push({ line, column: "العملة", message: `«${currencyRaw}» مش كود عملة — اكتبه 3 حروف زي EGP أو SAR.` });
    }

    const stockRaw = typeof input.stock === "number" ? input.stock : latinDigits(String(input.stock ?? "")).trim();
    let stock: number | null = null;
    if (stockRaw !== "" && stockRaw !== null) {
      const parsed = typeof stockRaw === "number" ? stockRaw : Number(String(stockRaw).replace(/,/g, ""));
      if (!Number.isFinite(parsed) || parsed < 0 || !Number.isInteger(parsed)) {
        problems.push({ line, column: "الكمية", message: `«${String(stockRaw)}» مش عدد صحيح — الكمية رقم صحيح من غير كسور.` });
      } else {
        stock = parsed;
      }
    }

    if (name) {
      const key = nameKey(name);
      const earlier = seen.get(key);
      if (earlier) problems.push({ line, column: "الاسم", message: `«${name}» مكرر — نفس الاسم في السطر ${earlier}.` });
      else seen.set(key, line);
      if (existingKeys.has(key)) {
        problems.push({ line, column: "الاسم", message: `«${name}» موجود بالفعل في المتجر — مش هيتضاف مرتين.` });
      }
    }

    checked.push({
      line,
      name,
      price: price.value,
      salePrice: sale.value,
      currency: currencyRaw || defaultCurrency,
      stock,
      collection: input.collection ? String(input.collection) : null,
      description: input.description ? String(input.description) : null,
      problems,
    });
  }

  const rejected = checked.filter((row) => row.problems.length > 0);
  const accepted = checked.filter((row) => row.problems.length === 0);
  return { accepted, rejected, problems: rejected.flatMap((row) => row.problems) };
}

/**
 * الملف كخطة: كل صف وحالته وسببه. `existing` أسماء المنتجات اللي في المتجر دلوقتي — الصف اللي
 * بيكررها بيترفض برسالة تقول كده، مش بيتضاف منتج تاني بنفس الاسم.
 */
export function planImport(input: {
  bytes: Uint8Array;
  existing?: string[];
  defaultCurrency?: string;
}): ImportPlan {
  const { bytes, existing = [], defaultCurrency = "EGP" } = input;
  const { lines, badLines, fileProblem } = readCsvLines(bytes);
  const bad = new Set(badLines);
  const headerCells = lines.length ? splitCsvLine(lines[0] ?? "") : [];
  const header = headerCells.map(normalize);

  const indexOf = (key: ColumnKey): number => {
    const names = ALIASES[key].map(normalize);
    return header.findIndex((cell) => names.includes(cell));
  };
  const at = {
    name: indexOf("name"),
    price: indexOf("price"),
    salePrice: indexOf("salePrice"),
    currency: indexOf("currency"),
    stock: indexOf("stock"),
    collection: indexOf("collection"),
    description: indexOf("description"),
    image: indexOf("image"),
  };
  const missingColumns = REQUIRED.filter((column) => at[column.key] < 0).map((column) => column.label);

  const inputs: ImportRowInput[] = [];
  // أسباب الملف نفسه (ترميز، عمود ناقص، صورة) بتتجمّع بالسطر وتتضاف لسبب الصف بعد الفحص المشترك.
  const extras = new Map<number, CsvProblem[]>();

  for (let lineIndex = 1; lineIndex < lines.length; lineIndex += 1) {
    const raw = lines[lineIndex] ?? "";
    const line = lineIndex + 1;
    if (!raw.trim()) continue;
    const cells = splitCsvLine(raw);
    const problems: CsvProblem[] = [];
    const cell = (key: ColumnKey): string => {
      const position = at[key];
      if (position < 0) return "";
      return cells[position] ?? "";
    };

    if (bad.has(line)) {
      problems.push({ line, column: "الترميز", message: "السطر ده مش UTF-8 — الحروف فيه هتطلع رموز. أصلحه وارفع تاني." });
    }
    for (const missing of missingColumns) {
      problems.push({ line, column: missing, message: `عمود «${missing}» مش موجود في العنوان — الملف لازم يبدأ بعنوان فيه الاسم والسعر.` });
    }
    if (cells.length < headerCells.length) {
      const short = headerCells.filter((_, position) => !(cells[position] ?? "").trim()).map((name) => name || "عمود");
      problems.push({
        line,
        column: short[0] || headerCells[cells.length] || "عمود",
        message: `الصف فيه ${cells.length} خلية والعنوان فيه ${headerCells.length} — فيه عمود ناقص.`,
      });
    }
    // الصور مش في الاستيراد: رابط من موقع تاني بيختفي بعد شهر، ورفع ملف لكل صف شغل تاني. الصف
    // اللي فيه صورة بيترفض ويقول السبب — مش بيتسقط ولا بيتخزن بلا صورة في صمت.
    if (cell("image")) {
      problems.push({ line, column: "الصورة", message: "رفع الصور مش في الاستيراد — ارفع صور المنتجات من فورم المنتج بعد الاستيراد." });
    }
    if (problems.length) extras.set(line, problems);

    inputs.push({
      line,
      name: cell("name"),
      price: cell("price"),
      salePrice: cell("salePrice"),
      currency: cell("currency"),
      stock: cell("stock"),
      collection: cell("collection") || null,
      description: cell("description") || null,
    });
  }

  const checked = validateImportRows(inputs, { existing, defaultCurrency });
  // الأسباب بتتجمّع مع بعضها: الصف اللي فيه سبب ملف وسبب خانة بياخد الاتنين، مش واحد بس.
  const withExtras: ImportRow[] = [...checked.accepted, ...checked.rejected].map((row) => {
    const extra = extras.get(row.line) ?? [];
    return extra.length ? { ...row, problems: [...extra, ...row.problems] } : row;
  });
  withExtras.sort((a, b) => a.line - b.line);
  const rejected = withExtras.filter((row) => row.problems.length > 0);
  const accepted = withExtras.filter((row) => row.problems.length === 0);

  return {
    total: withExtras.length,
    accepted,
    rejected,
    problems: rejected.flatMap((row) => row.problems),
    missingColumns,
    fileProblem,
    header: headerCells,
  };
}

/** الفرق بين المطلوب واللي دخل — الرقم اللي بيخلي «خلص» معناها خلص فعلًا. */
export function remainingAfter(counts: { total: number; done: number; imported: number }): number {
  return Math.max(0, counts.total - counts.done - counts.imported);
}

/**
 * الرفض مجمّع بالعمود: «الصورة: 3 صفوف». التاجر بيعرف إنه محتاج يرفع صور بعد كده، مش إن الملف بايظ.
 */
export function problemCounts(problems: CsvProblem[]): Array<{ column: string; rows: number }> {
  const counts = new Map<string, number>();
  for (const problem of problems) counts.set(problem.column, (counts.get(problem.column) ?? 0) + 1);
  return [...counts.entries()].map(([column, rows]) => ({ column, rows })).sort((a, b) => b.rows - a.rows);
}

/** «دخل 115 · اترفض 5 من 120» — نفس الصيغة قبل الاستيراد وبعده. */
export function summaryLine(counts: { accepted: number; rejected: number; total: number }): string {
  return `دخل ${counts.accepted} · اترفض ${counts.rejected} من ${counts.total}`;
}
