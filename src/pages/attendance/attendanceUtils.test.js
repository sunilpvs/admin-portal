import {
  formatApprovalAvailability,
  getApprovalStatusCode,
  getApprovalStatusLabel,
  getWeekOffDay,
  getWeekOffOccurrences,
  getWeekdayLabel,
  isValidApprovalDay,
  isValidApprovalTime,
  normalizeWeekOffRules,
} from "./attendanceUtils";

describe("attendance approval utilities", () => {
  test("validates specific approval days and LAST_DAY", () => {
    expect(isValidApprovalDay("1")).toBe(true);
    expect(isValidApprovalDay("28")).toBe(true);
    expect(isValidApprovalDay("LAST_DAY")).toBe(true);
    expect(isValidApprovalDay("0")).toBe(false);
    expect(isValidApprovalDay("29")).toBe(false);
    expect(isValidApprovalDay("31")).toBe(false);
  });

  test("validates 24-hour approval times", () => {
    expect(isValidApprovalTime("16:00")).toBe(true);
    expect(isValidApprovalTime("00:00")).toBe(true);
    expect(isValidApprovalTime("24:00")).toBe(false);
    expect(isValidApprovalTime("9:30")).toBe(false);
    expect(isValidApprovalTime("16:60")).toBe(false);
  });

  test("formats approval timestamps in IST", () => {
    expect(formatApprovalAvailability("2024-01-15T16:00:00+05:30")).toBe(
      "15 Jan 2024, 04:00 pm IST"
    );
  });

  test("returns null for missing or invalid timestamps", () => {
    expect(formatApprovalAvailability("")).toBeNull();
    expect(formatApprovalAvailability("not-a-date")).toBeNull();
  });

  test("normalizes week-off responses and backend field names", () => {
    const rules = [{ id: 1, day_of_week: 7, weeks_of_month: "ALL", is_active: 1 }];

    expect(normalizeWeekOffRules(rules)).toEqual(rules);
    expect(normalizeWeekOffRules({ data: rules })).toEqual(rules);
    expect(getWeekOffDay(rules[0])).toBe(7);
    expect(getWeekOffOccurrences(rules[0])).toBe("ALL");
    expect(getWeekdayLabel(rules[0])).toBe("Sunday");
  });

  test("normalizes approval IDs and codes without using labels for comparisons", () => {
    expect(
      getApprovalStatusCode({
        approval: { status_id: 20, status_code: "P", status: "Pending" },
      })
    ).toBe("P");
    expect(getApprovalStatusCode({ status_id: 21 })).toBe("A");
    expect(getApprovalStatusCode({ approval_status_code: "R" })).toBe("R");
    expect(getApprovalStatusCode({ status: "APPROVED" })).toBe("");
    expect(
      getApprovalStatusLabel({
        approval_status_id: null,
        approval_status_code: null,
        approval_status: "Not Started",
      })
    ).toBe("Not Started");
  });
});
