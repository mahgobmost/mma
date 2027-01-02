// Archived customers: hidden from the lists, kept in the record.
//
// The screen groups orders by phone, so «حذف عميل» can only mean one of two things: delete their orders
// (which erases money the shop already counted) or hide the customer and keep the orders. The second is
// what a merchant wants when a test order or a prank number sits at the top of the list.
//
// The key is the same one the screen uses: the phone, normalised the way the blocklist normalises it, so
// a number written with a country code and the same number without one are one customer.
import { normalizePhone } from "@/lib/orders/blocklist";

export type ArchiveRow = { phone: string; archived_at?: string | null };

/** The set of phones the shop has archived, keyed the way the screen compares. */
export function archivedSet(rows: ArchiveRow[]): Set<string> {
  const set = new Set<string>();
  for (const row of rows) {
    const key = normalizePhone(String(row.phone ?? ""));
    if (key) set.add(key);
  }
  return set;
}

/** What the list shows: everything, or everything the shop has not archived. */
export function visibleCustomers<T extends { phone: string }>(customers: T[], archived: Set<string>, showArchived = false): T[] {
  return customers.filter((customer) => {
    const key = normalizePhone(String(customer.phone ?? ""));
    const hidden = key !== "" && archived.has(key);
    return showArchived ? hidden : !hidden;
  });
}

/** The button says what pressing it does, not what the row currently is. */
export function archiveActionLabel(isArchived: boolean): string {
  return isArchived ? "إرجاع للقايمة" : "أرشفة";
}

/** A sentence for the banner after the write, so the merchant knows the orders stayed. */
export function archiveNotice(isArchived: boolean): string {
  return isArchived
    ? "العميل اتأرشف — اتشال من القوايم والتقارير، وأوردراته وفواتيره زي ما هي."
    : "العميل رجع للقايمة — أوردراته كانت موجودة وفضلت موجودة.";
}
