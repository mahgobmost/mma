// The order's life: the states, the moves that are allowed, and the ones that are refused by name.
import { describe, expect, it } from "vitest";
import { orderStateOf } from "../orders/parity";
import {
  COD_STATUSES,
  STATUS_LABELS,
  isArrived,
  isCodStatus,
  isOpen,
  nextStatuses,
  normalizeStatus,
  stampField,
  transitionProblem,
} from "./lifecycle";

describe("reading a status written before this table existed", () => {
  it("reads the English and the Arabic spellings the rows already carry", () => {
    expect(normalizeStatus("new")).toBe("new");
    expect(normalizeStatus("تم التسليم")).toBe("delivered");
    expect(normalizeStatus("مسلّم")).toBe("delivered");
    expect(normalizeStatus("ملغي")).toBe("cancelled");
    expect(normalizeStatus("canceled")).toBe("cancelled");
    expect(normalizeStatus("مرتجع")).toBe("returned");
    expect(normalizeStatus(" Confirmed ")).toBe("confirmed");
  });

  it("reads a refusal as a return, because the shipping was already paid", () => {
    expect(normalizeStatus("refused")).toBe("returned");
    expect(normalizeStatus("مرفوض")).toBe("returned");
  });

  it("says unknown instead of guessing a status it does not know", () => {
    expect(normalizeStatus("maybe")).toBeNull();
    expect(normalizeStatus("")).toBeNull();
    expect(isCodStatus("delivered")).toBe(true);
    expect(isCodStatus("maybe")).toBe(false);
  });

  it("has a label for every status, so no screen prints a bare English word", () => {
    for (const status of COD_STATUSES) expect(STATUS_LABELS[status].trim()).not.toBe("");
  });
});

describe("what may follow what", () => {
  it("walks the normal path", () => {
    expect(transitionProblem("new", "confirmed")).toBeNull();
    expect(transitionProblem("confirmed", "shipped")).toBeNull();
    expect(transitionProblem("shipped", "delivered")).toBeNull();
  });

  it("allows a return after delivery and a cancel before shipping", () => {
    expect(transitionProblem("delivered", "returned")).toBeNull();
    expect(transitionProblem("new", "cancelled")).toBeNull();
    expect(transitionProblem("confirmed", "cancelled")).toBeNull();
  });

  it("refuses a jump and names both ends", () => {
    const problem = transitionProblem("new", "delivered");
    expect(problem?.code).toBe("illegal_transition");
    // Both ends are named with the desk's own words, the ones the orders table shows.
    expect(problem?.message).toContain("تحت المراجعة");
    expect(problem?.message).toContain("تم التوصيل");
  });

  it("walks the reference's longer path, one step at a time", () => {
    expect(transitionProblem("confirmed", "preparing")).toBeNull();
    expect(transitionProblem("preparing", "awaiting_shipment")).toBeNull();
    expect(transitionProblem("awaiting_shipment", "shipped")).toBeNull();
    expect(transitionProblem("shipped", "shipment_returned")).toBeNull();
    expect(transitionProblem("shipment_returned", "shipped")).toBeNull();
    expect(transitionProblem("shipment_returned", "returned")).toBeNull();
    expect(transitionProblem("shipped", "return_requested")).toBeNull();
    expect(transitionProblem("return_requested", "returning")).toBeNull();
    expect(transitionProblem("returning", "returned")).toBeNull();
  });

  it("refuses to skip the courier: an order waiting for shipping cannot be called delivered", () => {
    expect(transitionProblem("awaiting_shipment", "delivered")?.code).toBe("illegal_transition");
    expect(transitionProblem("preparing", "delivered")?.code).toBe("illegal_transition");
  });

  it("refuses to move a parcel that has already arrived", () => {
    expect(transitionProblem("delivered", "shipped")?.code).toBe("illegal_transition");
    expect(transitionProblem("cancelled", "confirmed")?.code).toBe("illegal_transition");
  });

  it("refuses a repeat of the status the order is already in", () => {
    expect(transitionProblem("delivered", "تم التسليم")?.code).toBe("already_in_status");
  });

  it("names an unknown target and an unreadable current status separately", () => {
    expect(transitionProblem("new", "teleported")?.code).toBe("unknown_status");
    expect(transitionProblem("maybe", "delivered")?.code).toBe("unknown_current_status");
  });
});

describe("the stamp a move writes", () => {
  it("writes one timestamp per move, and none for the state an order is born in", () => {
    expect(stampField("confirmed")).toBe("confirmed_at");
    expect(stampField("shipped")).toBe("shipped_at");
    expect(stampField("delivered")).toBe("delivered_at");
    // المرتجع **مش** ختم هنا: `order_mark_returned` (0404) هي الكاتب الوحيد — بتختم وبتكتب الحدث
    // في نفس الترانسكشن. الكتابة من الراوت كانت بتدهس تاريخ الاستلام.
    expect(stampField("returned")).toBeNull();
    const route = require("node:fs").readFileSync("app/api/orders/status/route.ts", "utf8") as string;
    expect(route).toContain('stamp && target !== "returned"');
    expect(stampField("cancelled")).toBe("cancelled_at");
    expect(stampField("new")).toBeNull();
  });

  it("knows which statuses are open and which have arrived", () => {
    expect(isOpen("new")).toBe(true);
    expect(isOpen("delivered")).toBe(true);
    expect(isOpen("returned")).toBe(false);
    expect(isOpen("cancelled")).toBe(false);
    expect(isArrived("delivered")).toBe(true);
    expect(isArrived("shipped")).toBe(false);
  });

  it("still lets a desk hand a fresh order to the courier without the confirmation call", () => {
    // The state the order is born in can go straight to the courier: a desk that never makes the
    // confirmation call still ships, and a waybill recorded on a fresh order has to be able to say so.
    // This move existed before the vocabulary grew to eleven states, and it must not disappear again.
    expect(transitionProblem("new", "shipped")).toBeNull();
    expect(nextStatuses("new")).toContain("shipped");
  });

  it("offers only the moves the machine allows from here", () => {
    expect(nextStatuses("new")).toEqual(["confirmed", "preparing", "shipped", "cancelled"]);
    // `new` في آخر القايمة: تصحيح رقم شحن غلط — مسار الحالة هو اللي بيتحكم فيه (سبب + مفيش فلوس).
    expect(nextStatuses("shipped")).toEqual(["delivered", "shipment_returned", "return_requested", "cancelled", "new"]);
    // An order that has not arrived yet can still be cancelled from every state it can be in.
    for (const open of ["new", "confirmed", "preparing", "awaiting_shipment", "shipped"] as const) {
      expect(nextStatuses(open)).toContain("cancelled");
    }
    // Once it is in her hands the way out is a return, not a cancellation.
    expect(nextStatuses("delivered")).not.toContain("cancelled");
    expect(nextStatuses("delivered")).toEqual(["returned"]);
    expect(nextStatuses("canceled")).toEqual([]);
    expect(nextStatuses("مفيش")).toEqual([]);
  });
});

// One state, one Arabic name, everywhere it is shown. This was two copies of the same eleven words:
// the COD screen and the storefront's order page read `STATUS_LABELS`, the orders table reads
// `lib/orders/parity.ts`, and nothing stopped one copy from being edited alone.
describe("every order state has one Arabic name", () => {
  it("names the eleven states the same way the orders table does", () => {
    for (const status of COD_STATUSES) {
      expect(STATUS_LABELS[status], status).toBe(orderStateOf(status).label);
      expect(STATUS_LABELS[status], status).toMatch(/[\u0600-\u06FF]/);
    }
  });

  it("has a name for every status, and no name for a status that does not exist", () => {
    expect(Object.keys(STATUS_LABELS).sort()).toEqual([...COD_STATUSES].sort());
    expect(Object.values(STATUS_LABELS).every((label) => label.trim().length > 0)).toBe(true);
  });
});
