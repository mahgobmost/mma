// Is the database the one this build expects?
//
// A build that carries a write for a column the database does not have passes every gate this repo has:
// types, guards, 2,682 tests, and a green Worker build. Then it reaches a shop and every order answers
// «السيستم مش قادر» — which is what happened when the order route learned `channel` and the migration that
// adds it had not been applied. The gate that can see this is a read against the database itself.
//
// The public answer says it did not check: `{ ok: true, checked: false }` — the real check needs the secret. The list is behind the same shared secret the cron uses,
// because a list of a platform's tables is not something a browser should be able to ask for.
import { NextResponse } from "next/server";
import { publicReader } from "@/lib/landing/public-reader";
import { authorized } from "@/lib/gateway/cron-auth";
import { REQUIRED_COLUMNS, missingColumns, type RequiredColumn } from "@/lib/db/required-columns";
import { publicSchemaAnswer } from "@/lib/health/schema-answer";

export const dynamic = "force-dynamic";

/**
 * One tiny read per table: the columns the code writes, and whether the database has them.
 *
 * Written as a promise over a fixed list rather than a loop over a query, and bounded on purpose: the list
 * is hand-kept (ten columns over two tables), so the number of subrequests is the same every time. The
 * free Worker's ceiling is what makes an unbounded loop over a query a way to answer "ok" after dying.
 */
async function presentColumns(sb: ReturnType<typeof publicReader>): Promise<Array<{ table_name: string; column_name: string }>> {
  type Present = { table_name: string; column_name: string };
  const tables = [...new Set(REQUIRED_COLUMNS.map((row) => row.table))];
  const perTable = await Promise.all(
    tables.map(async (table): Promise<Present[]> => {
      const columns = REQUIRED_COLUMNS.filter((row) => row.table === table).map((row) => row.column);
      const together = await sb.from(table).select(columns.join(",")).limit(1);
      if (!together.error) return columns.map((column) => ({ table_name: table, column_name: column }));
      // One of them is missing, and the answer does not say which: ask one by one, so the report names it.
      const each = await Promise.all(
        columns.map(async (column): Promise<Present | null> => {
          const alone = await sb.from(table).select(column).limit(1);
          return alone.error ? null : { table_name: table, column_name: column };
        }),
      );
      return each.filter((row): row is Present => row !== null);
    }),
  );
  return perTable.flat();
}

export async function GET(request: Request) {
  const auth = request.headers.get("authorization") ?? "";
  const cron = authorized(auth, process.env.CRON_SECRET);
  // من غير السر: «المسار شغّال» مش «المخطط سليم». كان الرد `{ ok: true }` قبل أي استعلام، فأي مراقبة
  // uptime بتشاور هنا كانت هتفضل خضرا والقاعدة واقعة — طمأنة كاذبة أسوأ من مفيش مراقبة.
  if (!cron.ok) return NextResponse.json(publicSchemaAnswer());

  const sb = publicReader();
  let missing: RequiredColumn[];
  try {
    missing = missingColumns(await presentColumns(sb));
  } catch (error) {
    // A probe that could not run is not a pass. It says so, and it fails.
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : String(error) }, { status: 503 });
  }

  const body = {
    ok: missing.length === 0,
    checked: REQUIRED_COLUMNS.length,
    missing: missing.map((row) => `${row.table}.${row.column} (${row.since})`),
    why: missing.map((row) => row.why),
  };
  // Loud on purpose: a deploy carrying a write the database cannot take is not a warning.
  return NextResponse.json(body, { status: missing.length ? 503 : 200 });
}
