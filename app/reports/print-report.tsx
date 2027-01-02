"use client";
// «تصدير PDF» على التقارير: الورقة اللي بتطلع هي الشاشة نفسها، مش حساب تاني للأرقام.
//
// The wrong way to build this is a second formatter: the PDF gets its own totals, someone changes a
// rule on the screen, and the file the merchant sends her accountant disagrees with the screen she
// read it from. So nothing is recomputed here — the browser prints the report's own DOM, and the
// numbers in the file are the same nodes that were on the screen. This component only decides what
// the paper shows: the report, and a line naming the period and when it was printed. The rail, the
// filter card and the buttons are hidden by the print rules below, never by removing them from the page.
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/kit";
import { PRINT_CLASS, PRINT_STYLES, printPeriodLine } from "./print";

/**
 * The line the paper carries above the report: the period it covers and when it was printed. It sits
 * outside the buttons on purpose — the buttons are hidden on paper, this is the one thing added.
 * The stamp is set after mount so the server and the browser never disagree about the time.
 */
export function PrintOnlyLine({ period }: { period: string }) {
  const [printedAt, setPrintedAt] = useState("");
  useEffect(() => setPrintedAt(new Date().toLocaleString("ar-EG-u-nu-latn")), []);
  return (
    <span className="report-print-only" style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
      {printPeriodLine(period, printedAt)}
    </span>
  );
}

export function PrintReportButton({ disabled, why }: { disabled?: boolean; why?: string }) {
  const print = useCallback(() => {
    const body = document.body;
    body.classList.add(PRINT_CLASS);
    // `afterprint` is the event that says the dialog closed; the timer is the net under browsers that
    // skip it when the merchant cancels, so the screen never stays in its print state.
    const clear = () => {
      body.classList.remove(PRINT_CLASS);
      window.removeEventListener("afterprint", clear);
    };
    window.addEventListener("afterprint", clear);
    window.setTimeout(clear, 60_000);
    window.print();
  }, []);

  return (
    <>
      <style>{PRINT_STYLES}</style>
      <Button
        kind="secondary"
        onClick={print}
        disabled={disabled}
        why={disabled ? why ?? "الطباعة بتفتح بعد ما التقرير يتحمّل — استنى الرقم يظهر." : undefined}
      >
        تصدير PDF
      </Button>
    </>
  );
}
