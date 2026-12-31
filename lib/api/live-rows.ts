// A soft-deleted row is not in the shop — but the column that says so may not exist yet.
//
// The products table keeps `deleted_at` so a product can leave the storefront without taking its variants,
// its reviews and the orders that named it with it. Every read that feeds a shop has to leave those rows
// out. The column arrives with a migration, and a filter on a column the database does not have yet fails
// the whole read — which would take the storefront down between the deploy and the migration. So the read
// asks for the narrow version first and falls back to the wide one only when the column is what is missing.
export function missingDeletedAt(error: unknown): boolean {
  const message = typeof error === "string" ? error : ((error as { message?: unknown } | null)?.message ?? "");
  const text = String(message);
  return /deleted_at/.test(text) && /does not exist|schema cache|42703/i.test(text);
}

/** The narrow read when the column is there, the wide one while it is not, and any other error as it is. */
export async function liveRows<R extends { error: unknown }>(narrow: () => PromiseLike<R>, wide: () => PromiseLike<R>): Promise<R> {
  const first = await narrow();
  if (!first.error) return first;
  return missingDeletedAt(first.error) ? wide() : first;
}
