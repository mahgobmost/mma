// Orders as a sheet: the rows a merchant pastes into Google Sheets, or opens as a file.
//
// A COD store runs on a spreadsheet as much as on this app — the caller dials from it, the courier
// gets a column of addresses from it. The export is tab-separated because that is what Google Sheets
// splits into cells when it is pasted, and it keeps the column order stable so a formula the merchant
// wrote in column L stays in column L.
//
// Two things it must never do: turn a phone number into a number (Sheets eats the leading zero), and
// let a customer's own text become a formula. A name that starts with `=` is a name, not a sum.

import { channelLabel, orderStateOf } from "./parity";

export type SheetOrder = {
  created_at: string;
  name: string | null;
  phone: string | null;
  governorate: string | null;
  address: string | null;
  bundle: string | null;
  total: number | null;
  status: string | null;
  /** Which door the order came through: «store» or «landing». Older rows never recorded it. */
  channel?: string | null;
};

/** The columns, in the order the merchant reads them out. */
export const SHEET_HEADERS = [
  "التاريخ",
  "الاسم",
  "الموبايل",
  "المحافظة",
  "العنوان",
  "الطلب",
  "الإجمالي",
  "الحالة",
  // The merchant reads the sheet to know which orders came from the shop and which from a landing page;
  // without this column the file answered every other question about an order and not that one.
  "القناة",
] as const;

/** A value that cannot be mistaken for a formula, and cannot carry a tab or a newline into the row. */
export function sheetCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const text = String(value).replace(/[\t\r\n]+/g, " ").trim();
  if (!text) return "";
  // Sheets runs a cell that starts with = + - @ as a formula. A leading apostrophe keeps it text.
  return /^[=+\-@]/.test(text) ? `'${text}` : text;
}

/** The date as the sheet shows it: YYYY-MM-DD HH:MM, in the reader's own clock. */
export function sheetDate(iso: string, timeZone = "Africa/Cairo"): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}`;
}

/** One row, in the header's order. The phone keeps its leading zero because it is written as text. */
export function sheetRow(order: SheetOrder, timeZone = "Africa/Cairo"): string[] {
  const phone = (order.phone ?? "").replace(/\s+/g, "");
  return [
    sheetDate(order.created_at, timeZone),
    sheetCell(order.name),
    sheetCell(phone),
    sheetCell(order.governorate),
    sheetCell(order.address),
    sheetCell(order.bundle),
    order.total === null || order.total === undefined ? "" : String(order.total),
    // The sheet is read by a person dialing from it: the state goes out in Arabic, not as `cancelled`.
    sheetCell(order.status ? orderStateOf(order.status).label : ""),
    sheetCell(channelLabel(order.channel)),
  ];
}

/** The whole sheet as tab-separated text, header first. */
export function ordersToTsv(orders: SheetOrder[], timeZone = "Africa/Cairo"): string {
  const lines = [SHEET_HEADERS.join("\t")];
  for (const order of orders) lines.push(sheetRow(order, timeZone).join("\t"));
  return lines.join("\n");
}

/** The file name a merchant recognises in her downloads. */
export function sheetFileName(now = new Date()): string {
  const iso = now.toISOString().slice(0, 10);
  return `orders-${iso}.tsv`;
}
