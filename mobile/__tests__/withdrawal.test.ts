import { expect, it } from "vitest";
import { withdrawalAmount } from "../utils/withdrawal";

it("allows full balances outside the former range without rounding", () => {
  expect(withdrawalAmount("123.45")).toBe(12345);
  expect(withdrawalAmount("1000000.01")).toBe(100000001);
  expect(withdrawalAmount("10000000")).toBe(1000000000);
  for (const value of ["0", "-10", "12.345", "1e2"]) {
    expect(() => withdrawalAmount(value)).toThrow();
  }
});
