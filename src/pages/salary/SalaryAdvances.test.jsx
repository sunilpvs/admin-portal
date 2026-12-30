import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import SalaryAdvances from "./SalaryAdvances";
import {
  createAdvance,
  exportAdvanceFySummary,
  exportAdvances,
  getAdvance,
  getAdvanceFySummary,
  getAdvanceItemHistory,
  getAdvanceMonth,
  getAdvances,
  lockAdvanceMonth,
  previewAnnualImport,
  previewAdvanceMonth,
  setAdvanceMonthItemLock,
  unlockAdvanceMonth,
  updateAdvanceMonthItem,
} from "../../services/hr/advanceService";
import { getEntityCombo } from "../../services/admin/entityService";
import { searchActiveEmployees } from "../../services/hr/employeeService";

jest.mock("../../services/hr/advanceService", () => ({
  addEmiTerm: jest.fn(),
  addPrincipalRepayment: jest.fn(),
  commitAnnualImport: jest.fn(),
  commitRepaymentImport: jest.fn(),
  createAdvance: jest.fn(),
  exportAdvanceFySummary: jest.fn(),
  exportAdvances: jest.fn(),
  getAdvance: jest.fn(),
  getAdvanceFySummary: jest.fn(),
  getAdvanceItemHistory: jest.fn(),
  getAdvanceMonth: jest.fn(),
  getAdvances: jest.fn(),
  lockAdvanceMonth: jest.fn(),
  previewAdvanceMonth: jest.fn(),
  previewAnnualImport: jest.fn(),
  previewRepaymentImport: jest.fn(),
  setAdvanceMonthItemLock: jest.fn(),
  unlockAdvanceMonth: jest.fn(),
  updateAdvanceMonthItem: jest.fn(),
}));

jest.mock("../../services/hr/employeeService", () => ({
  searchActiveEmployees: jest.fn(),
}));

jest.mock("../../services/admin/entityService", () => ({
  getEntityCombo: jest.fn(),
}));

describe("SalaryAdvances tab data refresh", () => {
  beforeEach(() => {
    getAdvances
      .mockReset()
      .mockResolvedValueOnce({
        data: [{
          id: 1,
          advance_ref: "ADV-INITIAL",
          employee_id: 9,
          employee_name: "Initial Employee",
          emp_code: "EMP-009",
          advance_date: "2026-01-01",
          original_principal: "1000.00",
          current_balance: "1000.00",
          current_emi: "100.00",
          status: "OPEN",
        }],
      })
      .mockResolvedValue({
        data: [{
          id: 1,
          advance_ref: "ADV-REFRESHED",
          employee_id: 9,
          employee_name: "Refreshed Employee",
          emp_code: "EMP-009",
          advance_date: "2026-01-01",
          original_principal: "1000.00",
          current_balance: "900.00",
          current_emi: "100.00",
          status: "OPEN",
        }],
      });
    getAdvanceMonth.mockReset().mockResolvedValue({
      data: {
        payroll_period: "2026-01-01",
        status: "OPEN",
        source_type: "LIVE",
        items: [],
      },
    });
    getAdvanceItemHistory.mockReset();
    lockAdvanceMonth.mockReset().mockResolvedValue({ message: "locked", data: {} });
    unlockAdvanceMonth.mockReset().mockResolvedValue({ message: "unlocked", data: {} });
    setAdvanceMonthItemLock.mockReset().mockResolvedValue({ message: "updated", data: {} });
    getAdvanceFySummary.mockReset().mockResolvedValue({ data: [] });
    getAdvance.mockReset();
    previewAnnualImport.mockReset();
    previewAdvanceMonth.mockReset().mockResolvedValue({ data: {} });
    updateAdvanceMonthItem.mockReset();
    createAdvance.mockReset().mockResolvedValue({ message: "created" });
    exportAdvances.mockReset().mockResolvedValue({
      blob: new Blob(["advances"]),
      filename: "Employee-Advances-2026-12-05.xlsx",
    });
    exportAdvanceFySummary.mockReset().mockResolvedValue({
      blob: new Blob(["summary"]),
      filename: "Advance-FY-2025-26.xlsx",
    });
    searchActiveEmployees.mockReset().mockResolvedValue({
      employees: [],
      has_more: false,
    });
    getEntityCombo.mockReset().mockResolvedValue({
      data: { entities: [{ id: 1, entity_name: "Example Entity" }] },
    });
  });

  test("reloads list, month review, and FY summary when their tabs are revisited", async () => {
    render(<SalaryAdvances />);

    await waitFor(() => expect(getAdvances).toHaveBeenCalledTimes(1));
    expect(getAdvances).toHaveBeenNthCalledWith(1, {});
    expect(screen.queryByLabelText("Employee")).toBeNull();
    expect(searchActiveEmployees).not.toHaveBeenCalled();
    expect(await screen.findByText("ADV-INITIAL")).toBeTruthy();
    expect(screen.getByText("Initial Employee")).toBeTruthy();
    expect(screen.getAllByText("EMP-009").length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("tab", { name: "Monthly HR Review" }));
    await waitFor(() => expect(getAdvanceMonth).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("January 2026")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "FY Summary" }));
    await waitFor(() => expect(getAdvanceFySummary).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("No financial-year records")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "Annual Import" }));
    fireEvent.click(screen.getByRole("tab", { name: "FY Summary" }));
    await waitFor(() => expect(getAdvanceFySummary).toHaveBeenCalledTimes(2));

    fireEvent.click(screen.getByRole("tab", { name: "Monthly HR Review" }));
    await waitFor(() => expect(getAdvanceMonth).toHaveBeenCalledTimes(2));

    fireEvent.click(screen.getByRole("tab", { name: "Advance List" }));
    await waitFor(() => expect(getAdvances).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("ADV-REFRESHED")).toBeTruthy();
    expect(screen.getByText("Refreshed Employee")).toBeTruthy();
  });

  test("unlocks a live month only after a reason is entered", async () => {
    const period = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}-01`;
    getAdvanceMonth.mockResolvedValue({
      data: {
        payroll_period: period,
        status: "LOCKED",
        source_type: "LIVE",
        items: [{
          id: 11,
          advance_id: 7,
          advance_ref: "ADV-007",
          emp_code: "EMP-007",
          first_name: "Test",
          last_name: "Employee",
          item_lock_status: "LOCKED",
          deduction_amount: "100.00",
          correction_amount: "0.00",
          action: "DEDUCT",
        }],
      },
    });
    unlockAdvanceMonth.mockResolvedValue({
      message: "Advance month is unlocked.",
      data: {
        payroll_period: period,
        status: "OPEN",
        source_type: "LIVE",
        items: [{
          id: 11,
          advance_id: 7,
          advance_ref: "ADV-007",
          emp_code: "EMP-007",
          first_name: "Test",
          last_name: "Employee",
          item_lock_status: "OPEN",
          deduction_amount: "100.00",
          correction_amount: "0.00",
          action: "DEDUCT",
        }],
      },
    });
    render(<SalaryAdvances />);
    fireEvent.click(screen.getByRole("tab", { name: "Monthly HR Review" }));

    fireEvent.click(await screen.findByRole("button", { name: "Unlock Month" }));
    const dialog = screen.getByRole("dialog", { name: "Unlock advance month" });
    const confirm = within(dialog).getByRole("button", { name: "Unlock all records" });
    expect(confirm.disabled).toBe(true);
    fireEvent.change(within(dialog).getByLabelText("Reason (required)"), {
      target: { value: "   " },
    });
    expect(confirm.disabled).toBe(true);
    fireEvent.change(within(dialog).getByLabelText("Reason (required)"), {
      target: { value: " Payroll correction " },
    });
    fireEvent.click(confirm);

    await waitFor(() => expect(unlockAdvanceMonth).toHaveBeenCalledWith(period, "Payroll correction"));
    expect(await screen.findByRole("button", { name: "Lock", exact: true })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Lock Month" }).disabled).toBe(false);
  });

  test("unlocks and relocks one advance record with per-item controls", async () => {
    const period = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}-01`;
    const lockedItem = {
      id: 11,
      advance_id: 7,
      advance_ref: "ADV-007",
      emp_code: "EMP-007",
      first_name: "Test",
      last_name: "Employee",
      item_lock_status: "LOCKED",
      deduction_amount: "100.00",
      correction_amount: "0.00",
      action: "DEDUCT",
    };
    const openItem = { ...lockedItem, item_lock_status: "OPEN" };
    getAdvanceMonth.mockResolvedValue({
      data: { payroll_period: period, status: "LOCKED", source_type: "LIVE", items: [lockedItem] },
    });
    setAdvanceMonthItemLock
      .mockResolvedValueOnce({
        message: "Advance record unlocked.",
        data: { payroll_period: period, status: "LOCKED", source_type: "LIVE", items: [openItem] },
      })
      .mockResolvedValueOnce({
        message: "Advance record locked.",
        data: { payroll_period: period, status: "LOCKED", source_type: "LIVE", items: [lockedItem] },
      });
    render(<SalaryAdvances />);
    fireEvent.click(screen.getByRole("tab", { name: "Monthly HR Review" }));

    fireEvent.click(await screen.findByRole("button", { name: "Unlock", exact: true }));
    const unlockDialog = screen.getByRole("dialog", { name: "Unlock advance record" });
    const unlock = within(unlockDialog).getByRole("button", { name: "Unlock record" });
    expect(unlock.disabled).toBe(true);
    fireEvent.change(within(unlockDialog).getByLabelText("Reason (required)"), {
      target: { value: "Correct this deduction" },
    });
    fireEvent.click(unlock);
    await waitFor(() => expect(setAdvanceMonthItemLock).toHaveBeenNthCalledWith(
      1, period, 7, "unlock", "Correct this deduction"
    ));

    fireEvent.click(await screen.findByRole("button", { name: "Lock", exact: true }));
    const lockDialog = screen.getByRole("dialog", { name: "Lock advance record" });
    fireEvent.click(within(lockDialog).getByRole("button", { name: "Lock record" }));
    await waitFor(() => expect(setAdvanceMonthItemLock).toHaveBeenNthCalledWith(
      2, period, 7, "lock", ""
    ));
    expect(await screen.findByRole("button", { name: "Unlock", exact: true })).toBeTruthy();
  });

  test("keeps the month unlock form open with the server error", async () => {
    getAdvanceMonth.mockResolvedValue({
      data: { payroll_period: "2026-01-01", status: "LOCKED", source_type: "LIVE", items: [] },
    });
    unlockAdvanceMonth.mockRejectedValue({
      response: { status: 400, data: { error: "Correction explanation is invalid." } },
    });
    render(<SalaryAdvances />);
    fireEvent.click(screen.getByRole("tab", { name: "Monthly HR Review" }));
    fireEvent.click(await screen.findByRole("button", { name: "Unlock Month" }));
    const dialog = screen.getByRole("dialog", { name: "Unlock advance month" });
    const input = within(dialog).getByLabelText("Reason (required)");
    fireEvent.change(input, { target: { value: "Correction" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Unlock all records" }));
    expect((await within(dialog).findByRole("alert")).textContent).toBe("Correction explanation is invalid.");
    expect(input.value).toBe("Correction");
  });

  test("locks a month only after confirmation and uses the returned month state", async () => {
    const period = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}-01`;
    const item = { id: 1, advance_id: 7, advance_ref: "ADV-007", status: "OPEN" };
    getAdvanceMonth.mockResolvedValue({
      data: { payroll_period: period, status: "OPEN", source_type: "LIVE", items: [item] },
    });
    let resolveLock;
    lockAdvanceMonth.mockReturnValue(new Promise((resolve) => { resolveLock = resolve; }));
    render(<SalaryAdvances />);
    fireEvent.click(screen.getByRole("tab", { name: "Monthly HR Review" }));

    fireEvent.click(await screen.findByRole("button", { name: "Lock Month" }));
    const dialog = screen.getByRole("dialog", { name: "Lock advance month" });
    expect(lockAdvanceMonth).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Lock all records" }));
    expect(lockAdvanceMonth).toHaveBeenCalledWith(period);
    expect(within(dialog).getByRole("button", { name: "Locking..." }).disabled).toBe(true);
    expect(screen.getByRole("button", { name: "Lock", exact: true }).disabled).toBe(true);
    await act(async () => resolveLock({
      data: { payroll_period: period, status: "LOCKED", source_type: "LIVE", items: [{ ...item, status: "LOCKED" }] },
    }));
    expect(await screen.findByRole("button", { name: "Unlock", exact: true })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Unlock Month" })).toBeTruthy();
  });

  test("keeps locked individual records not payroll-ready when the month is open", async () => {
    getAdvanceMonth.mockResolvedValue({
      data: {
        payroll_period: "2026-01-01",
        status: "OPEN",
        source_type: "LIVE",
        items: [{ id: 1, advance_id: 7, advance_ref: "ADV-007", status: "LOCKED" }],
      },
    });
    render(<SalaryAdvances />);
    fireEvent.click(screen.getByRole("tab", { name: "Monthly HR Review" }));
    expect(await screen.findByText("Not payroll-ready")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Unlock", exact: true })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  });

  test("blocks item changes when a later locked payslip protects the advance", async () => {
    getAdvanceMonth.mockResolvedValue({
      data: {
        payroll_period: "2026-04-01",
        status: "OPEN",
        source_type: "LIVE",
        items: [{
          id: 1,
          advance_id: 7,
          advance_ref: "ADV-007",
          item_lock_status: "OPEN",
          payslip_locked: false,
          payslip_blocking_period: "2026-05-01",
        }],
      },
    });
    render(<SalaryAdvances />);
    fireEvent.click(screen.getByRole("tab", { name: "Monthly HR Review" }));

    expect(await screen.findByText(
      "Unlock the employee payslip for May 2026 before changing this advance."
    )).toBeTruthy();
    expect(screen.getByRole("button", { name: "Lock", exact: true }).disabled).toBe(true);
    expect(screen.getByRole("button", { name: "Edit" }).disabled).toBe(true);
    expect(screen.getByRole("button", { name: "Lock Month" }).disabled).toBe(false);
  });

  test("shows every skipped bulk result and the returned month status", async () => {
    const period = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}-01`;
    getAdvanceMonth.mockResolvedValue({
      data: {
        payroll_period: period,
        status: "OPEN",
        source_type: "LIVE",
        items: [
          { id: 1, advance_id: 7, employee_id: 5, advance_ref: "ADV-007", item_lock_status: "OPEN" },
          { id: 2, advance_id: 8, employee_id: 6, advance_ref: "ADV-008", item_lock_status: "OPEN" },
        ],
      },
    });
    lockAdvanceMonth.mockResolvedValue({
      message: "Advance month records processed for locking.",
      locked_count: 1,
      skipped_count: 1,
      results: [
        {
          employee_id: 5,
          advance_id: 7,
          status: "skipped",
          reason: "Unlock the employee payslip for 2026-05-01 before changing advance.",
        },
        { employee_id: 6, advance_id: 8, status: "locked" },
      ],
      data: {
        payroll_period: period,
        status: "OPEN",
        source_type: "LIVE",
        items: [
          { id: 1, advance_id: 7, employee_id: 5, advance_ref: "ADV-007", item_lock_status: "OPEN" },
          { id: 2, advance_id: 8, employee_id: 6, advance_ref: "ADV-008", item_lock_status: "LOCKED" },
        ],
      },
    });
    render(<SalaryAdvances />);
    fireEvent.click(screen.getByRole("tab", { name: "Monthly HR Review" }));
    fireEvent.click(await screen.findByRole("button", { name: "Lock Month" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Lock advance month" })).getByRole("button", { name: "Lock all records" }));

    expect(await screen.findByText("1 advance record skipped.")).toBeTruthy();
    expect(screen.getByText(/Unlock the employee payslip for 01-05-2026/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Lock Month" })).toBeTruthy();
    expect(screen.getAllByText("Not payroll-ready")).toHaveLength(2);
  });

  test("reloads advance month after a payslip is unlocked", async () => {
    getAdvanceMonth
      .mockResolvedValueOnce({
        data: {
          payroll_period: "2026-04-01",
          status: "OPEN",
          source_type: "LIVE",
          items: [{
            id: 1,
            advance_id: 7,
            item_lock_status: "OPEN",
            payslip_blocking_period: "2026-05-01",
          }],
        },
      })
      .mockResolvedValueOnce({
        data: {
          payroll_period: "2026-04-01",
          status: "OPEN",
          source_type: "LIVE",
          items: [{ id: 1, advance_id: 7, item_lock_status: "OPEN", payslip_blocking_period: null }],
        },
      });
    render(<SalaryAdvances />);
    fireEvent.click(screen.getByRole("tab", { name: "Monthly HR Review" }));
    expect(await screen.findByRole("button", { name: "Edit" })).toBeTruthy();

    act(() => window.dispatchEvent(new CustomEvent("payslips-unlocked", {
      detail: { payroll_period: "2026-05-01" },
    })));

    await waitFor(() => expect(getAdvanceMonth).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByRole("button", { name: "Edit" }).disabled).toBe(false));
  });

  test("does not allow modifying historical imported months or items", async () => {
    getAdvanceMonth.mockResolvedValue({
      data: {
        payroll_period: "2026-01-01",
        status: "LOCKED",
        source_type: "HISTORICAL_IMPORT",
        items: [
          { id: 1, advance_id: 7, status: "OPEN" },
          { id: 2, advance_id: 8, item_lock_status: "LOCKED" },
        ],
      },
    });
    render(<SalaryAdvances />);
    fireEvent.click(screen.getByRole("tab", { name: "Monthly HR Review" }));
    expect(await screen.findByText(/Historical imported period/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^(Lock|Unlock|Edit)/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Create / Refresh Preview" }).disabled).toBe(true);
  });

  test("opens advance lock history with loading, identity, dates, and actor fallback", async () => {
    const period = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}-01`;
    getAdvanceMonth.mockResolvedValue({
      data: {
        payroll_period: period,
        status: "LOCKED",
        source_type: "LIVE",
        items: [{ id: 11, advance_id: "7", advance_ref: "ADV-007", emp_code: "EMP-005", first_name: "Test", last_name: "Employee", item_lock_status: "LOCKED" }],
      },
    });
    let resolveHistory;
    getAdvanceItemHistory.mockReturnValue(new Promise((resolve) => { resolveHistory = resolve; }));
    render(<SalaryAdvances />);
    fireEvent.click(screen.getByRole("tab", { name: "Monthly HR Review" }));
    fireEvent.click(await screen.findByRole("button", { name: "History for ADV-007" }));
    const dialog = screen.getByRole("dialog", { name: "Advance lock history" });
    expect(within(dialog).getByRole("status").textContent).toContain("Loading lock history");
    expect(getAdvanceItemHistory).toHaveBeenCalledWith(period, "7");
    expect(within(dialog).getByText(/Test Employee.*EMP-005.*ADV-007/).textContent)
      .toContain(`${new Intl.DateTimeFormat("en-IN", { month: "long" }).format(new Date(`${period}T00:00:00`))} ${period.slice(0, 4)}`);

    await act(async () => resolveHistory({
      data: {
        history: [
          { audit_id: "2", action: "UNLOCK", old_status: "LOCKED", new_status: "OPEN", actor_name: null, actor_id: "9", occurred_at: "2026-04-04 10:00:00", reason: "Correction required" },
          { audit_id: 1, action: "LOCK", old_status: "OPEN", new_status: "LOCKED", actor_name: "HR User", actor_id: 8, occurred_at: "2026-04-03 09:00:00", reason: null },
        ],
      },
    }));
    const rows = within(dialog).getAllByRole("row");
    expect(within(rows[1]).getByText("UNLOCK")).toBeTruthy();
    expect(within(rows[1]).getByText("LOCKED → OPEN")).toBeTruthy();
    expect(within(rows[1]).getByText("9")).toBeTruthy();
    expect(within(rows[1]).getByText("04-04-2026 10:00 AM")).toBeTruthy();
    expect(within(rows[1]).getByText("Correction required")).toBeTruthy();
    expect(within(rows[2]).getByText("HR User")).toBeTruthy();
    expect(within(rows[2]).getByText("—")).toBeTruthy();
    expect(within(dialog).getByText(/Migrated events may use creation details/)).toBeTruthy();
  });

  test("shows empty lock history for a historical imported record", async () => {
    getAdvanceMonth.mockResolvedValue({
      data: {
        payroll_period: "2026-01-01",
        status: "LOCKED",
        source_type: "HISTORICAL_IMPORT",
        items: [{ id: 11, advance_id: 7, advance_ref: "ADV-007", status: "LOCKED" }],
      },
    });
    getAdvanceItemHistory.mockResolvedValue({ data: { history: [] } });
    render(<SalaryAdvances />);
    fireEvent.click(screen.getByRole("tab", { name: "Monthly HR Review" }));
    fireEvent.click(await screen.findByRole("button", { name: "History for ADV-007" }));
    expect(await screen.findByText("No lock history available")).toBeTruthy();
  });

  test("shows history errors without an empty state and allows retry", async () => {
    getAdvanceMonth.mockResolvedValue({
      data: {
        payroll_period: "2026-01-01",
        status: "OPEN",
        source_type: "LIVE",
        items: [{ id: 11, advance_id: 7, advance_ref: "ADV-007", status: "OPEN" }],
      },
    });
    getAdvanceItemHistory
      .mockRejectedValueOnce({ response: { status: 404, data: { error: "No monthly item exists for this advance." } } })
      .mockResolvedValueOnce({ data: { history: [] } });
    render(<SalaryAdvances />);
    fireEvent.click(screen.getByRole("tab", { name: "Monthly HR Review" }));
    fireEvent.click(await screen.findByRole("button", { name: "History for ADV-007" }));
    const dialog = screen.getByRole("dialog", { name: "Advance lock history" });
    expect((await within(dialog).findByRole("alert")).textContent).toContain("No monthly item exists for this advance.");
    expect(within(dialog).queryByText("No lock history available")).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Retry" }));
    expect(await within(dialog).findByText("No lock history available")).toBeTruthy();
    expect(getAdvanceItemHistory).toHaveBeenCalledTimes(2);
  });

  test.each([
    [409, "This advance record is already open."],
    [500, "The advance request could not be completed."],
  ])("shows server error %s in the unlock dialog and permits correction", async (status, message) => {
    getAdvanceMonth.mockResolvedValue({
      data: {
        payroll_period: "2026-01-01",
        status: "LOCKED",
        source_type: "LIVE",
        items: [{ id: 1, advance_id: 7, item_lock_status: "LOCKED" }],
      },
    });
    setAdvanceMonthItemLock.mockRejectedValue({ response: { status, data: { error: message } } });
    render(<SalaryAdvances />);
    fireEvent.click(screen.getByRole("tab", { name: "Monthly HR Review" }));
    fireEvent.click(await screen.findByRole("button", { name: "Unlock", exact: true }));
    const dialog = screen.getByRole("dialog", { name: "Unlock advance record" });
    const reasonInput = within(dialog).getByLabelText("Reason (required)");
    fireEvent.change(reasonInput, { target: { value: "  Correction  " } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Unlock record" }));
    expect((await within(dialog).findByRole("alert")).textContent).toContain(message);
    expect(reasonInput.value).toBe("  Correction  ");
    expect(screen.getByRole("button", { name: "Unlock", exact: true })).toBeTruthy();
    fireEvent.change(reasonInput, { target: { value: "Updated correction" } });
    expect(within(dialog).queryByRole("alert")).toBeNull();
  });

  test("reloads the month when a lock response has no month data", async () => {
    const updatedMonth = { payroll_period: "2026-01-01", status: "LOCKED", source_type: "LIVE", items: [] };
    getAdvanceMonth.mockResolvedValue({
      data: { payroll_period: "2026-01-01", status: "OPEN", source_type: "LIVE", items: [] },
    }).mockResolvedValueOnce({
      data: { payroll_period: "2026-01-01", status: "OPEN", source_type: "LIVE", items: [] },
    }).mockResolvedValueOnce({ data: updatedMonth });
    lockAdvanceMonth.mockResolvedValue({ message: "Advance month is locked." });
    render(<SalaryAdvances />);
    fireEvent.click(screen.getByRole("tab", { name: "Monthly HR Review" }));
    fireEvent.click(await screen.findByRole("button", { name: "Lock Month" }));
    const dialog = screen.getByRole("dialog", { name: "Lock advance month" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Lock all records" }));
    expect(await screen.findByRole("button", { name: "Unlock Month" })).toBeTruthy();
    expect(getAdvanceMonth).toHaveBeenCalledTimes(2);
  });

  test("requires a reload before retrying when the lock succeeds but refreshing fails", async () => {
    getAdvanceMonth.mockResolvedValueOnce({
      data: { payroll_period: "2026-01-01", status: "OPEN", source_type: "LIVE", items: [] },
    }).mockRejectedValueOnce(new Error("Network error"));
    lockAdvanceMonth.mockResolvedValue({ message: "Advance month is locked." });
    render(<SalaryAdvances />);
    fireEvent.click(screen.getByRole("tab", { name: "Monthly HR Review" }));
    fireEvent.click(await screen.findByRole("button", { name: "Lock Month" }));
    const dialog = screen.getByRole("dialog", { name: "Lock advance month" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Lock all records" }));
    expect((await within(dialog).findByRole("alert")).textContent).toContain("may have succeeded");
    expect(within(dialog).getByRole("button", { name: "Lock all records" }).disabled).toBe(true);
  });

  test("applies employee search through the search filter", async () => {
    getAdvances.mockReset().mockResolvedValue({ data: [] });
    render(<SalaryAdvances />);

    await screen.findByText("No salary advances found");
    expect(screen.getByPlaceholderText("Employee ID, code, or name")).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText("Employee ID, code, or name"), {
      target: { value: "Teja" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    await waitFor(() => expect(getAdvances).toHaveBeenCalledTimes(2));
    expect(getAdvances).toHaveBeenLastCalledWith({ search: "Teja" });
  });

  test("applies entity ID filter", async () => {
    getAdvances.mockReset().mockResolvedValue({ data: [] });
    render(<SalaryAdvances />);

    await screen.findByText("No salary advances found");
    fireEvent.change(screen.getByLabelText("Entity"), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    await waitFor(() => expect(getAdvances).toHaveBeenCalledTimes(2));
    expect(getAdvances).toHaveBeenLastCalledWith({ entity_id: 1 });
  });

  test("searches combined filters on Enter and clears them back to an unfiltered request", async () => {
    getAdvances.mockReset().mockResolvedValue({ data: [] });
    render(<SalaryAdvances />);

    await screen.findByText("No salary advances found");
    fireEvent.change(screen.getByLabelText("Entity"), { target: { value: "1" } });
    await userEvent.type(
      screen.getByPlaceholderText("Employee ID, code, or name"),
      "EMP009{enter}"
    );

    await waitFor(() => expect(getAdvances).toHaveBeenCalledTimes(2));
    expect(getAdvances).toHaveBeenLastCalledWith({ search: "EMP009", entity_id: 1 });

    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    await waitFor(() => expect(getAdvances).toHaveBeenCalledTimes(3));
    expect(getAdvances).toHaveBeenLastCalledWith({});
    expect(screen.getByPlaceholderText("Employee ID, code, or name").value).toBe("");
    expect(screen.getByLabelText("Entity").value).toBe("");
  });

  test("debounces employee lookup and does not search with fewer than two characters", async () => {
    render(<SalaryAdvances />);
    fireEvent.click(screen.getByRole("button", { name: "+ Create Advance" }));
    const employeeInput = screen.getByRole("combobox", { name: "Employee" });

    jest.useFakeTimers();
    try {
      fireEvent.change(employeeInput, { target: { value: "t" } });
      act(() => jest.advanceTimersByTime(600));
      expect(searchActiveEmployees).not.toHaveBeenCalled();

      fireEvent.change(employeeInput, { target: { value: "te" } });
      act(() => jest.advanceTimersByTime(299));
      expect(searchActiveEmployees).not.toHaveBeenCalled();

      await act(async () => {
        jest.advanceTimersByTime(1);
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(searchActiveEmployees).toHaveBeenCalledTimes(1);
      expect(searchActiveEmployees).toHaveBeenCalledWith("te");
    } finally {
      jest.useRealTimers();
    }
  });

  test("ignores results from an older employee search", async () => {
    let resolveOlderSearch;
    let resolveNewerSearch;
    searchActiveEmployees
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveOlderSearch = resolve;
          })
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveNewerSearch = resolve;
          })
      );
    render(<SalaryAdvances />);
    fireEvent.click(screen.getByRole("button", { name: "+ Create Advance" }));
    const employeeInput = screen.getByRole("combobox", { name: "Employee" });

    fireEvent.change(employeeInput, { target: { value: "te" } });
    await waitFor(() => expect(searchActiveEmployees).toHaveBeenCalledTimes(1));
    fireEvent.change(employeeInput, { target: { value: "tej" } });
    await waitFor(() => expect(searchActiveEmployees).toHaveBeenCalledTimes(2));

    await act(async () => {
      resolveNewerSearch({
        employees: [{
          id: 2,
          display_name: "New Result",
          emp_code: "EMP-NEW",
        }],
        has_more: false,
      });
    });
    expect(
      await screen.findByRole("option", { name: /New Result.*EMP-NEW/ })
    ).toBeTruthy();

    await act(async () => {
      resolveOlderSearch({
        employees: [{
          id: 1,
          display_name: "Stale Result",
          emp_code: "EMP-OLD",
        }],
        has_more: false,
      });
    });
    expect(screen.queryByRole("option", { name: /Stale Result/ })).toBeNull();
    expect(screen.getByRole("option", { name: /New Result.*EMP-NEW/ })).toBeTruthy();
  });

  test("uses the selected employee database ID and preserves selection while searching", async () => {
    searchActiveEmployees.mockResolvedValue({
      employees: [{
        id: 5,
        display_name: "Bhaskara Teja",
        emp_code: "EMP-00001",
        old_emp_code: "533003",
        entity_id: 1,
        entity_name: "PVS CONSULTANCY SDB BHD",
        emp_status: "Active",
      }],
      has_more: false,
    });
    render(<SalaryAdvances />);
    fireEvent.click(screen.getByRole("button", { name: "+ Create Advance" }));
    const employeeInput = screen.getByRole("combobox", { name: "Employee" });
    fireEvent.change(employeeInput, { target: { value: "teja" } });
    fireEvent.click(
      await screen.findByRole("option", { name: /Bhaskara Teja.*EMP-00001/ })
    );

    fireEvent.change(employeeInput, { target: { value: "another search" } });
    expect(
      screen.getByText("Selected: Bhaskara Teja (EMP-00001)")
    ).toBeTruthy();

    const advanceDate = new Date().toISOString().slice(0, 10);
    fireEvent.change(screen.getByLabelText("Advance Date"), {
      target: { value: advanceDate },
    });
    fireEvent.change(screen.getByLabelText("Original Principal"), {
      target: { value: "1000" },
    });
    fireEvent.change(screen.getByLabelText("Initial Monthly EMI"), {
      target: { value: "100" },
    });
    fireEvent.change(screen.getByLabelText("First EMI Payroll Period"), {
      target: { value: advanceDate.slice(0, 7) },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create Advance", exact: true }));

    await waitFor(() =>
      expect(createAdvance).toHaveBeenCalledWith({
        employee_id: 5,
        advance_date: advanceDate,
        original_principal: "1000",
        monthly_emi: "100",
        effective_from_period: `${advanceDate.slice(0, 7)}-01`,
      })
    );
  });

  test("shows empty and error states for employee search", async () => {
    render(<SalaryAdvances />);
    fireEvent.click(screen.getByRole("button", { name: "+ Create Advance" }));
    const employeeInput = screen.getByRole("combobox", { name: "Employee" });
    fireEvent.change(employeeInput, { target: { value: "zz" } });
    expect(await screen.findByText("No active employees found.")).toBeTruthy();

    searchActiveEmployees.mockRejectedValueOnce({
      response: {
        status: 400,
        data: { error: "Employee search is unavailable." },
      },
    });
    fireEvent.change(employeeInput, { target: { value: "te" } });
    expect(await screen.findByText("Employee search is unavailable.")).toBeTruthy();
  });

  test("exports the applied list filters and downloads the blob once", async () => {
    const blob = new Blob(["filtered advances"]);
    let resolveExport;
    exportAdvances.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveExport = resolve;
      })
    );
    const originalCreateObjectURL = window.URL.createObjectURL;
    const originalRevokeObjectURL = window.URL.revokeObjectURL;
    const originalAnchorClick = HTMLAnchorElement.prototype.click;
    const createObjectURL = jest.fn().mockReturnValue("blob:advances");
    const revokeObjectURL = jest.fn();
    let downloadedFilename = "";
    window.URL.createObjectURL = createObjectURL;
    window.URL.revokeObjectURL = revokeObjectURL;
    HTMLAnchorElement.prototype.click = function click() {
      downloadedFilename = this.download;
    };
    let timeoutSpy;

    try {
      getAdvances.mockReset().mockResolvedValue({ data: [] });
      render(<SalaryAdvances />);
      await screen.findByText("No salary advances found");
      fireEvent.change(screen.getByPlaceholderText("Employee ID, code, or name"), {
        target: { value: "Teja" },
      });
      fireEvent.change(screen.getByLabelText("Entity"), {
        target: { value: "1" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Search" }));
      await waitFor(() => expect(getAdvances).toHaveBeenCalledTimes(2));

      const exportButton = screen.getByRole("button", { name: "Export Excel" });
      fireEvent.click(exportButton);
      await waitFor(() =>
        expect(exportAdvances).toHaveBeenCalledWith({
          search: "Teja",
          entity_id: 1,
        })
      );
      expect(exportButton.disabled).toBe(true);
      fireEvent.click(exportButton);
      expect(exportAdvances).toHaveBeenCalledTimes(1);

      timeoutSpy = jest
        .spyOn(window, "setTimeout")
        .mockImplementation((callback) => {
          callback();
          return 0;
        });
      await act(async () => {
        resolveExport({ blob, filename: "Employee-Advances-2026-12-05.xlsx" });
      });
      timeoutSpy.mockRestore();
      timeoutSpy = null;
      expect(createObjectURL).toHaveBeenCalledWith(blob);
      expect(downloadedFilename).toBe("Employee-Advances-2026-12-05.xlsx");
      expect(revokeObjectURL).toHaveBeenCalledWith("blob:advances");
    } finally {
      if (timeoutSpy) timeoutSpy.mockRestore();
      HTMLAnchorElement.prototype.click = originalAnchorClick;
      if (originalCreateObjectURL) {
        window.URL.createObjectURL = originalCreateObjectURL;
      } else {
        delete window.URL.createObjectURL;
      }
      if (originalRevokeObjectURL) {
        window.URL.revokeObjectURL = originalRevokeObjectURL;
      } else {
        delete window.URL.revokeObjectURL;
      }
    }
  });

  test("exports FY summary with the selected year and active list filters", async () => {
    exportAdvanceFySummary.mockReturnValue(new Promise(() => {}));
    getAdvances.mockReset().mockResolvedValue({ data: [] });
    render(<SalaryAdvances />);
    await screen.findByText("No salary advances found");

    fireEvent.change(screen.getByPlaceholderText("Employee ID, code, or name"), {
      target: { value: "Teja" },
    });
    fireEvent.change(screen.getByLabelText("Entity"), {
      target: { value: "1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    await waitFor(() => expect(getAdvances).toHaveBeenCalledTimes(2));

    fireEvent.click(screen.getByRole("tab", { name: "FY Summary" }));
    fireEvent.change(screen.getByLabelText("Financial Year Start Year"), {
      target: { value: "2025" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Export Excel" }));

    await waitFor(() =>
      expect(exportAdvanceFySummary).toHaveBeenCalledWith(2025, {
        search: "Teja",
        entity_id: 1,
      })
    );
    expect(
      screen.getByRole("button", { name: "Exporting..." }).disabled
    ).toBe(true);
  });

  test("shows an advance-list error and retries the active filters", async () => {
    getAdvances
      .mockReset()
      .mockRejectedValueOnce({ response: { data: { error: "Advance list unavailable" } } })
      .mockResolvedValue({ data: [] });
    render(<SalaryAdvances />);

    expect((await screen.findByRole("alert")).textContent).toContain("Advance list unavailable");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    await waitFor(() => expect(getAdvances).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("No salary advances found")).toBeTruthy();
  });

  test("shows employee name and old/new codes in advance details", async () => {
    const advance = {
      id: 1,
      advance_ref: "ADV-DETAIL",
      employee_id: 9,
      employee_name: "Taylor Nguyen",
      emp_code: "EMP-009",
      old_emp_code: "OLD-009",
      advance_date: "2026-01-01",
      original_principal: "1000.00",
      current_balance: "900.00",
      current_emi: "100.00",
      status: "OPEN",
    };
    getAdvances.mockReset().mockResolvedValue({ data: [advance] });
    getAdvance.mockResolvedValue({ data: advance });
    render(<SalaryAdvances />);

    fireEvent.click(await screen.findByRole("button", { name: "View Details" }));

    expect(await screen.findByText("OLD-009")).toBeTruthy();
    expect(screen.getByText("Old Employee Code")).toBeTruthy();
    expect(screen.getByText("New Employee Code")).toBeTruthy();
    expect(screen.getAllByText("Taylor Nguyen").length).toBeGreaterThan(0);
    expect(screen.getAllByText("EMP-009").length).toBeGreaterThan(0);
  });

  test("formats dates in the list and advance details", async () => {
    const advance = {
      id: 1,
      advance_ref: "ADV-DATES",
      advance_date: "2026-10-14",
      status: "OPEN",
      emi_terms: [{ id: 1, effective_from_period: "2026-11-01", effective_to_period: "2027-02-01" }],
      principal_repayments: [{ id: 1, repayment_date: "2026-12-15", applied_period: "2027-01-01" }],
      monthly_history: [{ id: 1, payroll_period: "2027-03-01", status: "OPEN" }],
    };
    getAdvances.mockReset().mockResolvedValue({ data: [advance] });
    getAdvance.mockResolvedValue({ data: advance });
    render(<SalaryAdvances />);

    expect(await screen.findByText("14-10-2026")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "View Details" }));
    const dialog = await screen.findByRole("dialog", { name: "Advance ADV-DATES" });
    for (const date of ["14-10-2026", "November 2026", "February 2027", "15-12-2026", "January 2027", "March 2027"]) {
      expect(await within(dialog).findByText(date)).toBeTruthy();
    }
    expect(within(dialog).getByTestId("advance-modal-content").className).toContain("text-body");
  });

  test("keeps filter labels readable and formats historical import periods", async () => {
    previewAnnualImport.mockResolvedValue({
      data: { preview: true, historical_periods: ["2026-04-01", "2026-05-01"], rows: [] },
    });
    render(<SalaryAdvances />);

    expect(screen.getByLabelText("Entity")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "FY Summary" }));
    expect(screen.getByLabelText("Financial Year Start Year")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Annual Import" }));
    expect(screen.getByLabelText("FY Start Year")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Workbook (.xlsx)"), {
      target: { files: [new File(["workbook"], "advances.xlsx")] },
    });
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    expect(await screen.findByText(/April 2026, May 2026/)).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Principal Repayment Import" }));
    expect(screen.getByLabelText("FY Start Year")).toBeTruthy();
    expect(screen.getByLabelText("Workbook (.xlsx)")).toBeTruthy();
  });

  test("opens advance details immediately while its API request is pending", async () => {
    const advance = {
      id: 1,
      advance_ref: "ADV-LOADING",
      employee_id: 9,
      employee_name: "Taylor Nguyen",
      emp_code: "EMP-009",
      advance_date: "2026-01-01",
      original_principal: "1000.00",
      current_balance: "900.00",
      current_emi: "100.00",
      status: "OPEN",
    };
    getAdvances.mockReset().mockResolvedValue({ data: [advance] });
    getAdvance.mockReturnValue(new Promise(() => {}));
    render(<SalaryAdvances />);

    fireEvent.click(await screen.findByRole("button", { name: "View Details" }));

    expect(screen.getByRole("heading", { name: "Advance ADV-LOADING" })).toBeTruthy();
    expect(screen.getByText("Loading advance details...")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByText("Loading advance details...")).toBeNull();
  });

  test("keeps all advance dialogs above the sidebar and within the viewport", async () => {
    const advance = {
      id: 1,
      advance_ref: "ADV-MODAL",
      employee_id: 9,
      employee_name: "Taylor Nguyen",
      emp_code: "EMP-009",
      old_emp_code: "OLD-009",
      advance_date: "2026-01-01",
      original_principal: "1000.00",
      current_balance: "900.00",
      current_emi: "100.00",
      status: "OPEN",
    };
    getAdvances.mockResolvedValue({ data: [advance] });
    getAdvance.mockResolvedValue({ data: advance });
    getAdvanceMonth.mockResolvedValue({
      data: {
        payroll_period: "2026-01-01",
        status: "OPEN",
        source_type: "LIVE",
        items: [{
          id: 10,
          advance_id: advance.id,
          advance_ref: advance.advance_ref,
          employee_id: advance.employee_id,
          item_lock_status: "OPEN",
          action: "DEDUCT",
          emi_amount: "100.00",
          deduction_amount: "100.00",
        }],
      },
    });

    render(<SalaryAdvances />);

    const expectDialogToFit = async (title) => {
      const dialog = await screen.findByRole("dialog", { name: title });
      const content = within(dialog).getByTestId("advance-modal-content");
      expect(dialog).toMatchObject({
        className: expect.stringContaining("modal-dialog-scrollable"),
        style: expect.objectContaining({
          width: "calc(100vw - 2rem)",
          zIndex: "11001",
        }),
      });
      expect(content).toMatchObject({
        style: expect.objectContaining({ maxHeight: "calc(100vh - 2rem)" }),
      });
    };

    fireEvent.click(screen.getByRole("button", { name: "+ Create Advance" }));
    await expectDialogToFit("Create Salary Advance");
    expect(screen.getByRole("dialog", { name: "Create Salary Advance" }))
      .toMatchObject({
        style: expect.objectContaining({ maxWidth: "800px" }),
      });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    fireEvent.click(await screen.findByRole("button", { name: "View Details" }));
    await expectDialogToFit("Advance ADV-MODAL");
    fireEvent.click(screen.getByRole("button", { name: "Change Future EMI" }));
    await expectDialogToFit("Change Future EMI");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    fireEvent.click(screen.getByRole("button", { name: "Record Principal Repayment" }));
    await expectDialogToFit("Record Principal Repayment");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    fireEvent.click(screen.getByRole("tab", { name: "Monthly HR Review" }));
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    await expectDialogToFit("Review ADV-MODAL");
  });
});
