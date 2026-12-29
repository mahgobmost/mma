import { describe, expect, it } from "vitest";
import { collectedRevenue, isLostStatus, placedRevenue } from "./revenue";

const orders = [
  { status: "new", total: 1000 },
  { status: "confirmed", total: 1000 },
  { status: "delivered", total: 1000 },
  { status: "delivered", total: 1000 },
  { status: "returned", total: 1000 },
  { status: "cancelled", total: 1000 },
];

describe("two revenues, two sums", () => {
  it("counts what was placed, without the orders that came back or were cancelled", () => {
    const placed = placedRevenue(orders);
    expect(placed.value).toBe(4000);
    expect(placed.orders).toBe(4);
    expect(placed.count).toBe(4);
  });

  it("counts only what was collected", () => {
    const collected = collectedRevenue(orders);
    expect(collected.value).toBe(2000);
    expect(collected.orders).toBe(2);
  });

  it("refuses a sum when no order carries a value", () => {
    const empty = orders.map((order) => ({ ...order, total: null }));
    expect(placedRevenue(empty).value).toBeNull();
    expect(collectedRevenue(empty).value).toBeNull();
  });

  it("treats a parcel that came back from shipping as lost, not as placed value", () => {
    expect(isLostStatus("shipment_returned")).toBe(true);
    expect(isLostStatus("Delivered")).toBe(false);
    const withReturnedShipment = [...orders, { status: "shipment_returned", total: 500 }];
    expect(placedRevenue(withReturnedShipment).value).toBe(4000);
  });
});
