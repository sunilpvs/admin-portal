import {
  formatDisplayDate,
  formatDisplayDateTime,
  formatDisplayMonth,
  formatDisplayTime,
} from "./dateFormat";

describe("date display formatting", () => {
  test("formats dates as dd-mm-yyyy", () => {
    expect(formatDisplayDate("2026-07-01")).toBe("01-07-2026");
    expect(formatDisplayDate("2026-07-01 14:05:00")).toBe("01-07-2026");
  });

  test("formats timestamps with a 12-hour time and no seconds", () => {
    expect(formatDisplayDateTime("2026-07-01 14:05:59")).toBe("01-07-2026 02:05 PM");
    expect(formatDisplayDateTime("2026-07-01T00:00:00")).toBe("01-07-2026 12:00 AM");
  });

  test("formats timestamps in a requested timezone", () => {
    expect(formatDisplayDateTime("2026-07-01T00:30:00Z", { timeZone: "Asia/Kolkata" }))
      .toBe("01-07-2026 06:00 AM");
  });

  test("keeps payroll and source months as month labels", () => {
    expect(formatDisplayMonth("2026-07-01")).toBe("July 2026");
  });

  test("formats time-only values as 12-hour time", () => {
    expect(formatDisplayTime("18:24:28")).toBe("06:24 PM");
  });
});
