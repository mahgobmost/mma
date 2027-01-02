// «في الطابور» مش «بيتجهّز».
//
// العطل اللي الملف ده بيمنعه: وظيفة تصدير قعدت `queued` ومحدش خدها، والشاشة كتبت «بيتجهّز — بنعدّ
// أوردرات الفترة · آخر تقدّم من ٤ دقيقة». تقدّم مفيش، والجملة طمّنت التاجر على وظيفة مابدأتش.
import { describe, expect, it } from "vitest";
import { exportProgressMessage } from "./sales-job";

const now = new Date("2027-01-02T08:30:00Z");
const fourMinutesAgo = "2027-01-02T08:26:00Z";

describe("الطابور مش تقدّم", () => {
  it("`queued` بتقول في الطابور ومابدأتش، ومابتقولش آخر تقدّم", () => {
    const text = exportProgressMessage({ from: "2027-01-01", to: "2027-01-02", workspace: "w", total: 10008, rows_done: 0 }, fourMinutesAgo, now, "queued");
    expect(text).toContain("في الطابور");
    expect(text).toContain("مابدأتش");
    expect(text).not.toContain("آخر تقدّم");
    expect(text).not.toContain("بيتجهّز");
  });

  it("`running` بتقول بيتجهّز وبالرقم", () => {
    const text = exportProgressMessage({ from: "2027-01-01", to: "2027-01-02", workspace: "w", total: 10008, rows_done: 2400 }, fourMinutesAgo, now, "running");
    expect(text).toContain("بيتجهّز");
    expect(text).toContain("2400");
    expect(text).not.toContain("في الطابور");
  });

  it("الراوت بيمرر الحالة للرسالة، مش بيفترض إنها شغالة", () => {
    const route = require("node:fs").readFileSync("app/api/reports/sales/export/route.ts", "utf8") as string;
    expect(route).toContain("String(job.status ??");
  });
});
