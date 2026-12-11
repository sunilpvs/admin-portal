import { formatDecimal, formatPeriod } from "./shared";

test("formats decimal strings without losing large integer precision", () => {
  expect(formatDecimal("144.0000")).toBe("144.00");
  expect(formatDecimal("9999999999999999.995")).toBe("10000000000000000.00");
  expect(formatDecimal("0.0049")).toBe("0.00");
  expect(formatDecimal(null)).toBe("—");
});

test("formats payroll months without timezone conversion", () => {
  expect(formatPeriod("2026-12-01")).toBe("December, 2026");
  expect(formatPeriod("2027-01")).toBe("January, 2027");
  expect(formatPeriod(null)).toBe("—");
});
