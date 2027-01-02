// الحارس: الاشتراك لازم يكون اشتراك متصفح حقيقي — مش أي عنوان يقدر الخادم يطلبه.
//
// العيب المقيس: `endpoint` كان بيتخزّن زي ما جه، و`sendPush` بيعمل `fetch(endpoint)` بتوكن VAPID —
// أي محرّر مساحة يسجّل `https://169.254.169.254/…` وكل تنبيه يبقى طلب من الخادم على شبكته الداخلية.
import { describe, expect, it } from "vitest";
import { safePushEndpoint } from "./endpoint";

describe("endpoint الـpush", () => {
  it("نطاقات خدمات Push بتعدّي", () => {
    for (const url of [
      "https://fcm.googleapis.com/fcm/send/abc123",
      "https://updates.push.services.mozilla.com/wpush/v2/xyz",
      "https://wns2-par02p.notify.windows.com/w/?token=x",
      "https://web.push.apple.com/QGx8",
    ]) {
      expect(safePushEndpoint(url), url).toBe(url);
    }
  });

  it("العناوين الداخلية والـIP والبروتوكولات التانية بترفض", () => {
    for (const url of [
      "https://169.254.169.254/latest/meta-data/",
      "https://127.0.0.1:8080/x",
      "https://[::1]/x",
      "https://localhost/x",
      "http://fcm.googleapis.com/fcm/send/abc",
      "https://user:pass@fcm.googleapis.com/fcm/send/abc",
      "https://fcm.googleapis.com.evil.test/fcm/send/abc",
      "not a url",
      "",
    ]) {
      expect(safePushEndpoint(url), url).toBe(null);
    }
  });

  it("الفحص في المكانين: عند الحفظ وعند الإرسال", () => {
    const fs = require("node:fs") as typeof import("node:fs");
    const route = fs.readFileSync("app/api/push/subscribe/route.ts", "utf8");
    const sender = fs.readFileSync("lib/push/webpush.ts", "utf8");
    expect(route).toContain("safePushEndpoint(body.endpoint)");
    expect(sender).toContain("safePushEndpoint(subscription.endpoint)");
    expect(sender).toContain("fetch(target");
  });
});
