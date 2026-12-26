import { describe, expect, it } from "vitest";
import { dishViolation, etaMinutes, orderStatus } from "./rules";

const dish = { vegType: "veg" as const, jainFriendly: false, allergens: ["peanut"] };

describe("guardrails", () => {
  it("blocks an allergen", () => {
    expect(dishViolation({ diet: "nonveg", allergens: ["peanut"] }, dish)).toContain("peanut");
  });
  it("enforces diets", () => {
    expect(dishViolation({ diet: "jain", allergens: [] }, dish)).toBe("not Jain");
    expect(dishViolation({ diet: "veg", allergens: [] }, { ...dish, vegType: "egg" })).toBe("not vegetarian");
    expect(dishViolation({ diet: "eggetarian", allergens: [] }, { ...dish, vegType: "egg" })).toBeNull();
  });
  it("adds travel to prep time", () => {
    const p = { lat: 12.97, lng: 77.59 };
    expect(etaMinutes(15, p, p)).toBe(15);
  });
  it("moves through the order lifecycle", () => {
    const at = new Date(0);
    expect(orderStatus(at, 30, null, new Date(0))).toBe("PLACED");
    expect(orderStatus(at, 30, null, new Date(31 * 60_000))).toBe("DELIVERED");
  });
});
