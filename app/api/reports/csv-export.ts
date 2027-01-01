// التصدير = كل الصفوف، مش أول صفحة منها.
//
// `PAGE × MAX_PAGES` ميزانية قراية لأرقام الشاشة. الملف حاجة تانية: تاجر بيفتح ٢٠ ألف صف من ١٠٠ ألف
// ومفيش علامة، بيبني قراره على نص الداتا وهو فاكره كامل — وده أسوأ من مفيش تصدير. فالملف بيكمّل الصفحات
// لحد ما المصدر يفضى، وبيتبعت وهو بيتولّد (streaming) عشان الـWorker ميمسكش التقرير كله في الذاكرة.
//
// وقراية بتفشل في نص الملف؟ الملف بيقفل بسطر بيقول إنه مقطوع. سطر علامة ظاهر أرخص من ملف ناقص بيسكت.
export type CsvCell = string | number | null;

export type CsvPage<T> = { rows: T[]; error: string | null };

/** The last line of a file that stopped early. It is a row of its own so a reader cannot miss it. */
export const TRUNCATED_NOTE = ["#", "الملف مقطوع", "القراية وقفت قبل آخر صف — جرّب تاني أو قصّر الفترة"];

export function csvStream<T>(input: {
  header: string[];
  pageSize: number;
  fetchPage: (page: number) => Promise<CsvPage<T>>;
  toCells: (row: T) => CsvCell[];
  cell: (value: CsvCell) => string;
}): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const push = (text: string) => controller.enqueue(encoder.encode(text));
      // The BOM is what makes Excel open Arabic as Arabic instead of mojibake.
      push(`\uFEFF${input.header.join(",")}\n`);
      for (let page = 0; ; page += 1) {
        const { rows, error } = await input.fetchPage(page);
        if (error) {
          push(`${TRUNCATED_NOTE.map(input.cell).join(",")}\n`);
          break;
        }
        if (!rows.length) break;
        push(`${rows.map((row) => input.toCells(row).map(input.cell).join(",")).join("\n")}\n`);
        // **مش** «صفحة قصيرة = آخر صفحة»: PostgREST بيرجّع 1000 صف كحد أقصى مهما طلبت، فطلب 5000 بيرجع
        // 1000 — والشرط القديم كان بيقفل الملف عند 1000 صف ويقول إنه خلص (اتقاس: 1,002 صف على 100,000).
        // الملف بيخلص لما الصفحة ترجع فاضية، وبس.
        if (rows.length === 0) break;
      }
      controller.close();
    },
  });
}
