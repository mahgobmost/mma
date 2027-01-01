// What «تصدير PDF» prints, without the button: the class the rules hang off, the rules themselves,
// and the line the paper carries. Apart from the component so they can be tested without a browser.

/** The class the print rules hang off, so a stray print of another screen is unaffected. */
export const PRINT_CLASS = "report-printing";

/**
 * The sentence the paper carries above the report: the period it covers, and when it was printed.
 * Both are the screen's own values — the period is the one in the link, the stamp is the moment the
 * merchant pressed the button.
 */
export function printPeriodLine(period: string, printedAt: string): string {
  const clean = period.trim();
  return clean ? `الفترة: ${clean} · اتطبع في ${printedAt}` : `اتطبع في ${printedAt}`;
}

/**
 * What the paper shows. `visibility` and not `display` on the body's children: the printable block
 * keeps its own layout, so the table columns do not reflow into a different shape on paper than the
 * one the merchant checked on screen.
 */
export const PRINT_STYLES = `
.report-print-only { display: none; }
@media print {
  @page { size: A4; margin: 12mm; }
  body.${PRINT_CLASS} * { visibility: hidden; }
  body.${PRINT_CLASS} [data-report-print],
  body.${PRINT_CLASS} [data-report-print] * { visibility: visible; }
  body.${PRINT_CLASS} [data-report-print] {
    position: absolute;
    inset-inline-start: 0;
    inset-inline-end: 0;
    top: 0;
    width: 100%;
    padding: 0;
    background: #fff;
    color: #111;
  }
  body.${PRINT_CLASS} [data-report-no-print],
  body.${PRINT_CLASS} [data-report-no-print] * { display: none !important; visibility: hidden; }
  .report-print-only { display: block; }
}
`;
