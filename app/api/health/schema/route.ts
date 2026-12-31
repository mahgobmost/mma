// Is the database the one this build expects?
//
// A build that carries a write for a column the database does not have passes every gate this repo has:
// types, guards, 2,682 tests, and a green Worker build. Then it reaches a shop and every order answers
// «السيستم مش قادر» — which is what happened when the order route learned `channel` and the migration that
// adds it had not been applied. The gate that can see this is a read against the database itself.
//
// The public answer is `{ ok }` and nothing else. The list is behind the same shared secret the cron uses,
// because a list of a platform's tables is not something a browser should be able to ask for.
import { NextResponse } from "next/server";
import { publicReader } from "@/lib/landing/public-reader";
import { authorized } from "@/lib/gateway/cron-auth";
import { REQUIRED_COLUMNS, missingColumns, type RequiredColumn } from "@/lib/db/required-columns";

export const dynamic = "force-dynamic";

/** One tiny read per table: the columns the code writes, and whether the database has them. */
async function presentColumns(sb: ReturnType<typeof publicReader>): Promise<Array<{ table_name: string; column_name: string }>> {
  const present: Array<{ table_name: string; column_name: string }> = [];
  const tables = [...new Set(REQUIRED_COLUMNS.map((row) => row.table))];
  for (const table of tables) {
    const columns = REQUIRED_COLUMNS.filter((row) => row.table === table).map((row) => row.column);
    const together = await sb.from(table).select(columns.join(",")).limit(1);
    if (!together.error) {
      for (const column of columns) present.push({ table_name: table, column_name: column });
      continue;
    }
    // One of them is missing, and the answer does not say which: ask one by one, so the report names it.
    for (const column of columns) {
      const alone = await sb.from(table).select(column).limit(1);
      if (!alone.error) present.push({ table_name: table, column_name: column });
    }
  }
  return present;
}

export async function GET(request: Request) {
  const auth = request.headers.get("authorization") ?? "";
  const cron = authorized(auth, process.env.CRON_SECRET);
  if (!cron.ok) return NextResponse.json({ ok: true });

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
