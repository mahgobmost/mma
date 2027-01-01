// The limit is only a limit if the routes call it.
//
// A batch shipped once with `orderThrottle` imported in three routes and called in none: the build passed,
// the suite passed, and two of the three order paths had no limit at all. An import is not a call, and a
// dead import is invisible to the compiler. This test reads the route files and asks for the call.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
// Two kinds of route, two kinds of guard. The landing route's count moved into the database with the
// write, so its guard asks whether it calls the function and hands it the connection. The store routes
// still count for themselves, so their guard asks for the call. A route moves from one list to the
// other when it moves onto `order_place` — it never leaves both.
// Every order path now counts inside the database. There is no route left that counts for itself,
// so the two lists became one — and a new order route belongs in it.
const DB_COUNTED = [
  "app/api/landing/order/route.ts",
  "app/api/store/order/route.ts",
  "app/api/store/cart-order/route.ts",
];

describe("every order route counts its orders", () => {
  // The landing route's count moved into the database with the write (`order_place`, 0186). The guard is
  // the same question asked in the new place: is there a count, and does the route send what it is
  // counted by? A route that hands the function no IP would count one bucket for the whole world, which
  // is worse than no limit at all.
  for (const route of DB_COUNTED) {
  it(`${route} counts through order_place and sends the connection`, () => {
    const source = readFileSync(join(root, route), "utf8");
    // النداء الواحد في `lib/orders/place-call.ts` — هو اللي بيبعت `p_ip` و`p_visitor`.
    expect(source, "the order is placed by the function").toContain("callOrderPlace(");
    const call = readFileSync(join(root, "lib/orders/place-call.ts"), "utf8");
    expect(call, "the connection is handed to the function explicitly").toContain("p_ip");
    expect(call, "the visitor branch stays on").toContain("p_visitor: true");
    expect(source, "the route no longer counts by itself").not.toContain("orderThrottle");
    // **تصحيح 2027-01-01:** الحارس ده كان بيثبت العكس — إن الدالة بتقرا الاتصال من هيدر الحافة والراوت
    // مابيبعتش `ip`. والدالة في الحقيقة بتقرا `p_row->>'ip'` (سطر ٦٤ في `0272`)، والراوت ماكانش بيبعتها،
    // فالحد لكل شبكة كان بيعدّ صفر للأبد ويقول «نضيف». القياس على الحي أثبت ده: حد الموبايل اشتغل
    // والسابع اترفض، وحد الشبكة ما اشتغلش.
    expect(source, "the connection is sent on the row, from the edge header").toContain("cf-connecting-ip");
    // The row that reaches the function has to carry the connection: the cart builds it as `order` and
    // passes it as `p_row`, so the check is that both exist in the same file — a route that reads the
    // header and never puts it on the row counts one bucket for the whole world.
    expect(source, "the row is handed to the function").toMatch(/row: \{|row, lines/);
    // الرقم بيتقرا من هيدر الحافة بس. `x-forwarded-for` كان احتياطي والزائر يكتبه، فحد الأوردرات
    // ماكانش بيشتغل على اللي بيغيّر الرقم كل مرة.
    // الصف بيحمل `ip`، والقيمة من هيدر الحافة بس — مش `clientIp` اللي كان بيتكتب من العميل.
    expect(source, "the row carries the edge ip, not a client-supplied one").not.toContain("ip: clientIp");
    expect(source, "the spoofable fallback is gone").not.toMatch(/header\("x-forwarded-for"\)/);
    // The limit's answer moved into the shared failure reader (`lib/orders/place`): the route has to
    // hand its reply to it, and the 429 is the reader's. Both halves are checked, because a route that
    // skips the reader answers every refusal with the same sentence — which is how a database fault
    // looked like a customer mistake for an hour.
    expect(source, "the route reads its failure through the shared reader").toContain("placeFailure(");
    const reader = readFileSync(join(root, "lib/orders/place.ts"), "utf8");
    expect(reader, "a limit answers with 429").toMatch(/429/);
  });
  }
});
