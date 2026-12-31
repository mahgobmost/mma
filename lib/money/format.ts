// One currency, one shape — everywhere a merchant reads an amount.
//
// The panel used to print the same pound four ways: `520 EGP` on the catalogue, «570 ج.م» on the orders,
// «620٫83 ج» on the COD screen, and «1,300 ج.م» from the storefront's own helper. Four shapes for one
// number is how a merchant stops trusting the number.
//
// The rules, and the reasons they are these:
//   * the pound is written ج.م — EGP is the code the database stores, not what a person reads;
//   * thousands take a comma, because 1,300 is read at a glance and 1300 is read twice;
//   * the decimal point is a dot, like every other number in the product;
//   * no rounding: 620.83 stays 620.83. A total that hides its piastres is a total that disagrees with
//     the bank statement;
//   * trailing zeros are dropped, so 570 does not become 570.00;
//   * a value that is not a number is «—», never zero dressed as money;
//   * a no-break space between the number and the pound, because «349 ج.م» wrapped onto two lines on a
//     390px screen and read like two different figures.
const NBSP = "\u00A0";

/** An amount as the merchant reads it: `1,300 ج.م` · `620.83 ج.م` · `—`. */
export function money(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const shown = value.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 0 });
  return `${shown}${NBSP}ج.م`;
}

/** The same amount for a screen that says «not measured» instead of a dash when there is no number. */
export function moneyOr(value: number | null | undefined, instead: string): string {
  return value === null || value === undefined || !Number.isFinite(value) ? instead : money(value);
}
