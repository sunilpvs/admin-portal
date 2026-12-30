import {
  formatApprovalAvailability,
  getAttendanceErrorMessage,
  getAttendancePayslipBlockMessage,
  getApprovalStatusCode,
  getApprovalStatusLabel,
  getRangeSkippedDates,
  getWeekOffDay,
  getWeekOffOccurrences,
  getWeekdayLabel,
  isAttendanceActionLocked,
  isPayslipLocked,
  isValidApprovalDay,
  isValidApprovalTime,
  normalizeWeekOffRules,
  summarizeAttendanceAction,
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
      "15-01-2024 04:00 PM IST"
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

  test("disables attendance actions when an employee payslip is locked", () => {
    expect(isPayslipLocked({ payslip_locked: true })).toBe(true);
    expect(isPayslipLocked({ payslip_locked: 1 })).toBe(true);
    expect(isPayslipLocked({ payslip_locked: "1" })).toBe(true);
    expect(isPayslipLocked({ payslip_locked: false })).toBe(false);
    expect(
      isAttendanceActionLocked({
        managerApproval: { payslip_locked: true },
      })
    ).toBe(true);
  });

  test("formats the attendance payroll blocking message", () => {
    expect(
      getAttendancePayslipBlockMessage(
        { payslip_locked: true },
        "2026-11-01"
      )
    ).toBe(
      "Unlock the employee payslip for 01-11-2026 before changing attendance."
    );
    expect(
      getAttendancePayslipBlockMessage(
        { payslip_locked: false },
        "2026-11-01"
      )
    ).toBe("");
  });

  test("uses the backend 409 conflict message", () => {
    expect(
      getAttendanceErrorMessage(
        {
          response: {
            status: 409,
            data: {
              error:
                "Unlock the employee payslip for 2026-04-01 before changing attendance.",
            },
          },
        },
        "Fallback"
      )
    ).toBe("Unlock the employee payslip for 2026-04-01 before changing attendance.");
  });

  test("summarizes successful and skipped bulk employees", () => {
    const summary = summarizeAttendanceAction(
      {
        message: "Attendance reopened for selected employees",
        reopened_count: 1,
        skipped_count: 1,
        results: [
          { employee_id: 5, status: "skipped", reason: "Payslip is locked." },
          { employee_id: 6, status: "reopened" },
        ],
      },
      "reopen",
      new Map([
        [5, "Employee Five"],
        [6, "Employee Six"],
      ])
    );

    expect(summary.successCount).toBe(1);
    expect(summary.skippedCount).toBe(1);
    expect(summary.successful[0].employeeName).toBe("Employee Six");
    expect(summary.skipped[0]).toMatchObject({
      employeeName: "Employee Five",
      reason: "Payslip is locked.",
    });
  });

  test("normalizes manager approve-all skipped employees", () => {
    const summary = summarizeAttendanceAction(
      {
        approved_count: 1,
        skipped_count: 1,
        skipped: [
          {
            employee_id: 5,
            reason:
              "Unlock the employee payslip for 2026-04-01 before changing attendance.",
          },
        ],
      },
      "approve",
      new Map([[5, "Employee Five"]])
    );

    expect(summary.successCount).toBe(1);
    expect(summary.skippedCount).toBe(1);
    expect(summary.skipped[0]).toMatchObject({
      employeeName: "Employee Five",
      status: "skipped",
    });
  });

  test("preserves skipped range dates and reasons", () => {
    const skipped = [
      { date: "2026-04-01", reason: "Payslip is locked." },
      { date: "2026-04-02", reason: "Day is not editable." },
    ];

    expect(getRangeSkippedDates({ skipped_dates: skipped })).toEqual(skipped);
    expect(getRangeSkippedDates({})).toEqual([]);
  });
});
