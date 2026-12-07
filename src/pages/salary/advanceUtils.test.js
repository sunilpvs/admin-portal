import {
  formatFyLabel,
  getImportRowErrors,
  getOutstandingAdvancesFromConflict,
  isFirstDayPeriod,
  validateAdvanceAmount,
} from "./advanceUtils";

describe("salary advance frontend utilities", () => {
  test("validates decimal currency and payroll periods", () => {
    expect(validateAdvanceAmount("500.00")).toBe(true);
    expect(validateAdvanceAmount("500.123")).toBe(false);
    expect(validateAdvanceAmount("-1")).toBe(false);
    expect(validateAdvanceAmount("0")).toBe(false);
    expect(isFirstDayPeriod("2026-01-01")).toBe(true);
    expect(isFirstDayPeriod("2026-01-15")).toBe(false);
  });

  test("formats FY labels with the starting year", () => {
    expect(formatFyLabel(2025)).toBe("2025-26");
  });

  test("preserves import row numbers and errors", () => {
    const error = {
      response: {
        data: {
          row_errors: [
            { row_number: 2, advance_ref: "ADV-ABC", error: "Closing Balance mismatch" },
          ],
        },
      },
    };
    expect(getImportRowErrors(error)).toEqual([
      { row_number: 2, advance_ref: "ADV-ABC", error: "Closing Balance mismatch" },
    ]);
  });

  test("maps employee inactivation 409 conflicts", () => {
    const error = {
      response: {
        status: 409,
        data: {
          error: "Employee has outstanding salary advances.",
          outstanding_advances: [
            { id: 31, advance_ref: "ADV-ABC123", balance: "12000.00" },
          ],
        },
      },
    };
    expect(getOutstandingAdvancesFromConflict(error)).toEqual({
      message: "Employee has outstanding salary advances.",
      advances: [
        { id: 31, advance_ref: "ADV-ABC123", balance: "12000.00" },
      ],
    });
  });
});
