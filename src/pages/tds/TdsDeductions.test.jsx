import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import * as XLSX from "xlsx";
import TdsDeductions from "./TdsDeductions";
import { filterEmployeeFyWorkbook } from "./tdsExport";
import { getEmployees } from "../../services/hr/employeeService";
import { changeTdsItemLocks, exportTdsFySummary, getTdsEmployeeSummary, getTdsItemHistory, getTdsMonth, importTdsWorkbook, listTdsReconciliations, lockTdsMonth, refreshTdsMonth, saveTdsAmount, unlockTdsMonth } from "../../services/hr/tdsService";

jest.mock("react-hot-toast", () => ({
  toast: Object.assign(jest.fn(), { success: jest.fn(), error: jest.fn() }),
}));
jest.mock("../../services/admin/entityService", () => ({
  getEntityCombo: () => Promise.resolve({ data: [] }),
}));
jest.mock("../../services/hr/employeeService", () => ({
  getEmployees: jest.fn(),
  updateTdsApplicability: jest.fn(),
  searchActiveEmployees: jest.fn(),
}));
jest.mock("../../services/hr/tdsService", () => ({
  downloadTdsTemplate: jest.fn(),
  changeTdsItemLocks: jest.fn(),
  exportTdsFySummary: jest.fn(),
  exportTdsMonth: jest.fn(),
  getTdsEmployeeSummary: jest.fn(),
  getTdsItemHistory: jest.fn(),
  getTdsMonth: jest.fn(),
  importTdsWorkbook: jest.fn(),
  listTdsReconciliations: jest.fn().mockResolvedValue({ data: [] }),
  lockTdsMonth: jest.fn(),
  refreshTdsMonth: jest.fn(),
  reviewTdsReconciliation: jest.fn(),
  saveTdsAmount: jest.fn(),
  submitTdsReconciliation: jest.fn(),
  unlockTdsMonth: jest.fn(),
}));

const workbookBytes = (rows) => {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), "Summary");
  return XLSX.write(workbook, { bookType: "xlsx", type: "array" });
};

const fy = () => {
  const date = new Date();
  return date.getMonth() >= 3 ? date.getFullYear() : date.getFullYear() - 1;
};

beforeEach(() => {
  getTdsMonth.mockResolvedValue({ data: { status: "OPEN", items: [] } });
  listTdsReconciliations.mockResolvedValue({ data: [] });
  getEmployees.mockResolvedValue({
    total: 2,
    employees: [
      { id: 1, display_name: "Employee One", emp_code: "EMP1", entity_name: "Entity A" },
      { id: 2, display_name: "Employee Two", emp_code: "EMP12", entity_name: "Entity B" },
    ],
  });
  getTdsEmployeeSummary.mockResolvedValue({
    data: {
      locked_monthly_total: "0.00",
      finance_confirmed_total: null,
      variance_amount: null,
      months: [
        {
          payroll_period: "2026-04-01",
          month_status: "OPEN",
          locked_at: null,
          tds_amount: "0.00",
          item_lock_status: "LOCKED",
          payslip_locked: true,
          item_locked_at: "2026-12-16 18:24:28",
          item_locked_by: "Finance User",
        },
        {
          payroll_period: "2026-07-01",
          month_status: "LOCKED",
          locked_at: "legacy header timestamp",
          locked_by: "Legacy Header User",
          tds_amount: "2500.00",
          item_lock_status: "OPEN",
          payslip_locked: false,
          item_locked_at: null,
        },
        {
          payroll_period: "2026-12-01",
          month_status: "LOCKED",
          tds_amount: null,
          item_lock_status: null,
          item_locked_at: null,
        },
      ],
      reconciliation_requests: [],
    },
  });
  exportTdsFySummary.mockResolvedValue({
    filename: "summary.xlsx",
    blob: { arrayBuffer: async () => workbookBytes([["emp_code", "locked_monthly_total"], ["EMP1", "0.00"], ["EMP12", "1250.00"]]) },
  });
  window.URL.createObjectURL = jest.fn(() => "blob:test");
  window.URL.revokeObjectURL = jest.fn();
  jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

test("shows month names and sends the selected first-of-month period", async () => {
  render(<TdsDeductions />);
  await waitFor(() => expect(getTdsMonth).toHaveBeenCalled());
  const select = screen.getByLabelText("Payroll period");
  expect(within(select).getByRole("option", { name: `January ${fy() + 1}` })).toHaveValue(`${fy() + 1}-01-01`);
  fireEvent.change(select, { target: { value: `${fy() + 1}-01-01` } });
  await waitFor(() => expect(getTdsMonth).toHaveBeenLastCalledWith(expect.objectContaining({
    payroll_period: `${fy() + 1}-01-01`,
  })));
  await waitFor(() => expect(screen.getByRole("button", { name: "Import" })).toBeEnabled());
});

test("imports through a modal and shows row errors without losing the file", async () => {
  importTdsWorkbook.mockRejectedValueOnce({
    response: { status: 400, data: { error: "Invalid workbook", row_errors: [{ row: 5, employee_code: "EMP1", error: "Amount is blank" }] } },
  });
  render(<TdsDeductions />);
  const button = screen.getByRole("button", { name: "Import" });
  await waitFor(() => expect(button).toBeEnabled());
  expect(screen.queryByLabelText(/Excel workbook/)).not.toBeInTheDocument();
  fireEvent.click(button);
  const modal = screen.getByRole("dialog", { name: "Import TDS workbook" });
  const file = new File(["data"], "tds.xlsx", { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  fireEvent.change(within(modal).getByLabelText(/Excel workbook/), { target: { files: [file] } });
  fireEvent.click(within(modal).getByRole("button", { name: "Import" }));
  expect(await within(modal).findByRole("alert")).toHaveTextContent("Row 5 (EMP1): Amount is blank");
  expect(within(modal).getByText("Selected: tds.xlsx")).toBeInTheDocument();
  expect(importTdsWorkbook).toHaveBeenCalledWith(`${fy()}-04-01`, file);
});

test("shows successful and skipped import counts and protected employee reasons", async () => {
  importTdsWorkbook.mockResolvedValue({
    message: "TDS Excel import processed.",
    row_count: 2,
    imported_count: 1,
    skipped_count: 1,
    skipped: [{
      employee_id: 5,
      reason: "Unlock the employee payslip for 2026-04-01 before changing TDS.",
    }],
    data: { payroll_period: `${fy()}-04-01`, items: [] },
  });
  render(<TdsDeductions />);
  const importButton = await screen.findByRole("button", { name: "Import" });
  await waitFor(() => expect(importButton).toBeEnabled());
  fireEvent.click(importButton);
  const importDialog = screen.getByRole("dialog", { name: "Import TDS workbook" });
  const file = new File(["data"], "tds.xlsx", { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  fireEvent.change(within(importDialog).getByLabelText(/Excel workbook/), { target: { files: [file] } });
  fireEvent.click(within(importDialog).getByRole("button", { name: "Import" }));

  const results = await screen.findByRole("dialog", { name: "TDS workbook import results" });
  expect(results).toHaveTextContent("Imported: 1");
  expect(results).toHaveTextContent("Skipped: 1");
  expect(results).toHaveTextContent("Unlock the employee payslip for 2026-04-01 before changing TDS.");
});

test("shows skipped protected employees after refreshing the roster", async () => {
  refreshTdsMonth.mockResolvedValue({
    message: "TDS month roster refreshed.",
    skipped_count: 1,
    skipped: [{
      employee_id: 5,
      reason: "Unlock the employee payslip for 2026-04-01 before changing TDS.",
    }],
    data: { payroll_period: `${fy()}-04-01`, items: [] },
  });
  render(<TdsDeductions />);
  const refreshButton = await screen.findByRole("button", { name: "Refresh roster" });
  await waitFor(() => expect(refreshButton).toBeEnabled());
  fireEvent.click(refreshButton);

  const results = await screen.findByRole("dialog", { name: "TDS roster refresh results" });
  expect(results).toHaveTextContent("Skipped: 1");
  expect(results).toHaveTextContent("Unlock the employee payslip for 2026-04-01 before changing TDS.");
});

test("lists and searches employees, opens details, and keeps exports scoped", async () => {
  render(<TdsDeductions />);
  fireEvent.click(screen.getByRole("tab", { name: "Employee FY Summary" }));
  expect(await screen.findByText("EMP12")).toBeInTheDocument();
  expect(screen.getByLabelText("Financial year")).toHaveValue(String(fy()));
  fireEvent.change(screen.getByLabelText("Employee"), { target: { value: "EMP1" } });
  fireEvent.click(screen.getByRole("button", { name: "Export FY Excel" }));
  await waitFor(() => expect(exportTdsFySummary).toHaveBeenCalledWith(fy(), {}));
  fireEvent.click(screen.getAllByRole("button", { name: "View Details" })[0]);
  const modal = screen.getByRole("dialog", { name: "Employee FY TDS details" });
  expect(await within(modal).findAllByText("₹0.00")).toHaveLength(2);
  const lockedMonth = within(modal).getByRole("row", { name: /April 2026/ });
  expect(lockedMonth).toHaveTextContent("Locked");
  expect(lockedMonth).toHaveTextContent("16-12-2026 06:24 PM");
  expect(lockedMonth).toHaveTextContent("Finance User");
  expect(within(lockedMonth).getAllByText("Locked")).toHaveLength(2);
  expect(lockedMonth).not.toHaveTextContent("2026-12-16 18:24:28");
  const openMonth = within(modal).getByRole("row", { name: /July 2026/ });
  expect(openMonth).toHaveTextContent("Open");
  expect(openMonth).not.toHaveTextContent("legacy header timestamp");
  expect(openMonth).not.toHaveTextContent("Legacy Header User");
  expect(openMonth).toHaveTextContent("Unlocked");
  const unrosteredMonth = within(modal).getByRole("row", { name: /December 2026/ });
  expect(unrosteredMonth).toHaveTextContent("Not rostered");
  expect(unrosteredMonth).toHaveTextContent("Missing");
  expect(unrosteredMonth).not.toHaveTextContent("Open");
  expect(getTdsEmployeeSummary).toHaveBeenCalledWith(1, fy());
  fireEvent.click(within(modal).getByRole("button", { name: "Export Excel" }));
  await waitFor(() => expect(exportTdsFySummary).toHaveBeenCalledWith(fy(), { search: "EMP1" }));
  await waitFor(() => expect(window.URL.createObjectURL).toHaveBeenCalledTimes(2));
});

test("shows summary API errors without an empty state and retries the request", async () => {
  getTdsEmployeeSummary
    .mockRejectedValueOnce({ response: { data: { error: "TDS request failed." } } })
    .mockResolvedValueOnce({ data: { months: [], reconciliation_requests: [] } });
  render(<TdsDeductions />);
  fireEvent.click(screen.getByRole("tab", { name: "Employee FY Summary" }));
  const viewButtons = await screen.findAllByRole("button", { name: "View Details" });
  fireEvent.click(viewButtons[0]);
  const modal = screen.getByRole("dialog", { name: "Employee FY TDS details" });
  expect(await within(modal).findByRole("alert")).toHaveTextContent("TDS request failed.");
  expect(within(modal).queryByText("No monthly TDS history.")).not.toBeInTheDocument();

  fireEvent.click(within(modal).getByRole("button", { name: "Retry" }));
  expect(await within(modal).findByText("No monthly TDS history.")).toBeInTheDocument();
  expect(getTdsEmployeeSummary).toHaveBeenCalledTimes(2);
});

test("individual workbook includes only the exact employee code and preserves zero and missing values", () => {
  const bytes = workbookBytes([
    ["emp_code", "locked_monthly_total", "finance_confirmed_total"],
    ["EMP1", "0.00", null],
    ["EMP12", "100.00", "100.00"],
  ]);
  const result = XLSX.read(filterEmployeeFyWorkbook(bytes, "EMP1"), { type: "array" });
  const rows = XLSX.utils.sheet_to_json(result.Sheets.Summary, { header: 1, defval: null });
  expect(rows).toEqual([
    ["emp_code", "locked_monthly_total", "finance_confirmed_total"],
    ["EMP1", "0.00", null],
  ]);
  expect(() => filterEmployeeFyWorkbook(bytes, "EMP")).toThrow("No FY export record");
});

test("loads and searches employees beyond the first page", async () => {
  getEmployees.mockImplementation(async (page) => page === 1
    ? { employees: Array.from({ length: 100 }, (_, index) => ({ id: index + 1, emp_code: `EMP${index + 1}` })) }
    : { employees: [{ id: 101, emp_code: "EMP101", display_name: "Later Employee" }] });
  render(<TdsDeductions />);
  fireEvent.click(screen.getByRole("tab", { name: "Employee FY Summary" }));
  expect(await screen.findByText("Later Employee")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Employee"), { target: { value: "EMP101" } });
  expect(screen.getAllByRole("button", { name: "View Details" })).toHaveLength(1);
  expect(getEmployees).toHaveBeenCalledWith(2, 100);
});

test("reconciliation submission exposes labeled employee and amount fields", async () => {
  render(<TdsDeductions />);
  fireEvent.click(screen.getByRole("tab", { name: "Reconciliation" }));
  await screen.findByText("No reconciliation requests.");
  fireEvent.click(screen.getByRole("button", { name: "Submit reconciliation" }));
  const modal = screen.getByRole("dialog", { name: "Submit TDS reconciliation" });
  expect(within(modal).getByRole("combobox", { name: "Employee" })).toBeVisible();
  expect(within(modal).getByLabelText("Finance confirmed total")).toBeVisible();
  expect(within(modal).getByLabelText("Through payroll period")).toBeVisible();
});

test("locks one employee using employee_id and allows a zero TDS amount", async () => {
  getTdsMonth.mockResolvedValue({
    data: {
      status: "OPEN",
      items: [{
        employee_id: 22,
        employee_name: "Employee Zero",
        emp_code: "EMP22",
        tds_amount: "0.00",
        item_status: "ENTERED",
        item_lock_status: "OPEN",
      }],
    },
  });
  changeTdsItemLocks.mockResolvedValue({
    message: "TDS employee records processed for locking.",
    locked_count: 1,
    skipped_count: 0,
    results: [{ employee_id: 22, status: "locked" }],
  });
  render(<TdsDeductions />);
  const lock = await screen.findByRole("button", { name: "Lock", exact: true });
  expect(lock).toBeEnabled();
  fireEvent.click(lock);
  const confirm = screen.getByRole("dialog", { name: "Confirm employee TDS lock" });
  fireEvent.click(within(confirm).getByRole("button", { name: "Confirm lock" }));
  await waitFor(() => expect(changeTdsItemLocks).toHaveBeenCalledWith({
    action: "lock",
    payroll_period: `${fy()}-04-01`,
    employee_id: 22,
  }));
  expect(await screen.findByRole("dialog", { name: "Employee TDS lock results" })).toHaveTextContent("Locked: 1");
});

test("disables editing and item actions while the employee payslip is locked", async () => {
  getTdsMonth.mockResolvedValue({
    data: {
      status: "OPEN",
      items: [{
        employee_id: 22,
        employee_name: "Protected Employee",
        emp_code: "EMP22",
        tds_amount: "1000.00",
        item_status: "ENTERED",
        item_lock_status: "OPEN",
        payslip_locked: true,
      }],
    },
  });
  render(<TdsDeductions />);
  const row = await screen.findByRole("row", { name: /Protected Employee/ });
  expect(within(row).getByText("Locked")).toBeInTheDocument();
  expect(within(row).getByDisplayValue("1000.00")).toBeDisabled();
  expect(within(row).getByRole("button", { name: "Save" })).toBeDisabled();
  expect(within(row).getByRole("button", { name: "Lock" })).toBeDisabled();
  expect(row).toHaveTextContent("Unlock the employee’s payslip for this month before changing TDS.");
  expect(saveTdsAmount).not.toHaveBeenCalled();
});

test("requires a nonblank reason before unlocking one employee", async () => {
  const lockedEmployee = {
    employee_id: 22,
    employee_name: "Employee One",
    emp_code: "EMP22",
    tds_amount: 0,
    item_status: "ENTERED",
    item_lock_status: "LOCKED",
  };
  const reopenedEmployee = { ...lockedEmployee, item_lock_status: "OPEN" };
  getTdsMonth
    .mockResolvedValueOnce({
      data: {
        status: "OPEN",
        items: [lockedEmployee],
      },
    })
    .mockResolvedValueOnce({
      data: {
        status: "OPEN",
        items: [reopenedEmployee],
      },
    });
  render(<TdsDeductions />);
  fireEvent.click(await screen.findByRole("button", { name: "Unlock", exact: true }));
  const dialog = screen.getByRole("dialog", { name: "Unlock employee TDS records" });
  const confirm = within(dialog).getByRole("button", { name: "Confirm unlock" });
  expect(confirm).toBeDisabled();
  fireEvent.change(within(dialog).getByLabelText("Reason (required)"), { target: { value: "  " } });
  expect(confirm).toBeDisabled();
  fireEvent.change(within(dialog).getByLabelText("Reason (required)"), { target: { value: "Correction required" } });
  expect(confirm).toBeEnabled();
  changeTdsItemLocks.mockResolvedValue({ unlocked_count: 1, skipped_count: 0, results: [{ employee_id: 22, status: "unlocked" }] });
  fireEvent.click(confirm);
  await waitFor(() => expect(changeTdsItemLocks).toHaveBeenCalledWith({
    action: "unlock",
    payroll_period: `${fy()}-04-01`,
    employee_id: 22,
    reason: "Correction required",
  }));
  expect(await screen.findByRole("button", { name: "Lock", exact: true })).toBeEnabled();
});

test("opens employee-month history beside the lock action and displays audit details", async () => {
  const lockedEmployee = {
    employee_id: 22,
    employee_name: "Employee One",
    emp_code: "EMP22",
    tds_amount: "125.00",
    item_status: "ENTERED",
    item_lock_status: "LOCKED",
  };
  getTdsMonth.mockResolvedValue({ data: { status: "OPEN", items: [lockedEmployee] } });
  getTdsItemHistory.mockResolvedValue({
    data: {
      payroll_period: `${fy()}-04-01`,
      employee_id: 22,
      employee_name: "Employee One",
      employee_code: "EMP22",
      item_id: 51,
      history: [
        {
          audit_id: 15,
          event_type: "LOCK_CHANGE",
          action: "UNLOCK",
          old_status: "LOCKED",
          new_status: "OPEN",
          actor_id: 7,
          actor_name: "HR User",
          reason: "Correction required",
          occurred_at: "2026-04-04 10:00:00",
        },
        {
          audit_id: 14,
          event_type: "AMOUNT_CHANGE",
          action: "AMOUNT_CHANGED",
          old_amount: "100.00",
          new_amount: "125.00",
          source: "MANUAL",
          actor_id: 7,
          actor_name: "HR User",
          reason: "Corrected amount",
          occurred_at: "2026-04-03 09:00:00",
        },
      ],
    },
  });
  render(<TdsDeductions />);
  const row = await screen.findByRole("row", { name: /Employee One/ });
  expect(within(row).getByRole("button", { name: "Unlock" })).toBeInTheDocument();
  fireEvent.click(within(row).getByRole("button", { name: "History for Employee One" }));

  const dialog = await screen.findByRole("dialog", { name: /TDS record history/ });
  await waitFor(() => expect(getTdsItemHistory).toHaveBeenCalledWith(`${fy()}-04-01`, 22));
  await waitFor(() => expect(dialog).toHaveTextContent("04-04-2026 10:00 AM"));
  expect(dialog).toHaveTextContent("Unlocked");
  expect(dialog).toHaveTextContent("LOCKED → OPEN");
  expect(dialog).toHaveTextContent("HR User");
  expect(dialog).toHaveTextContent("Correction required");
  expect(dialog).toHaveTextContent("₹100.00 → ₹125.00");
  expect(dialog).toHaveTextContent("MANUAL");
});

test("uses item_lock_status for actions regardless of the legacy month status", async () => {
  getTdsMonth.mockResolvedValue({
    data: {
      status: "LOCKED",
      employee_count: 3,
      items: [
        {
          employee_id: 22,
          employee_name: "Employee Missing",
          emp_code: "EMP22",
          tds_amount: null,
          item_status: "MISSING",
          item_lock_status: "OPEN",
        },
        {
          employee_id: 23,
          employee_name: "Employee Open",
          emp_code: "EMP23",
          tds_amount: 0,
          item_status: "ENTERED",
          item_lock_status: "OPEN",
          effective_lock_status: "OPEN",
        },
        {
          employee_id: 24,
          employee_name: "Employee Locked",
          emp_code: "EMP24",
          tds_amount: "100.00",
          item_status: "ENTERED",
          item_lock_status: "LOCKED",
          payslip_locked: false,
          item_locked_at: "2026-12-16 18:24:28",
          item_locked_by: "Finance User",
          effective_lock_status: "LOCKED",
        },
      ],
    },
  });
  render(<TdsDeductions />);
  const missingRow = await screen.findByRole("row", { name: /Employee Missing/ });
  const openRow = screen.getByRole("row", { name: /Employee Open/ });
  const lockedRow = screen.getByRole("row", { name: /Employee Locked/ });
  expect(within(missingRow).getByRole("button", { name: "Lock" })).toBeDisabled();
  expect(within(openRow).getByRole("button", { name: "Lock" })).toBeEnabled();
  expect(within(lockedRow).getByRole("button", { name: "Unlock" })).toBeEnabled();
  expect(lockedRow).toHaveTextContent("16-12-2026 06:24 PM");
  expect(lockedRow).not.toHaveTextContent("2026-12-16 18:24:28");
  expect(screen.getByText("Employee records locked:").parentElement).toHaveTextContent("1 of 3");
  expect(screen.getByRole("button", { name: "Unlock Month" })).toBeEnabled();
});

test("Lock Month locks eligible rows, reports skips, and refreshes row actions", async () => {
  const initialItems = [
    { employee_id: 51, employee_name: "Employee Zero", emp_code: "EMP51", tds_amount: 0, item_status: "ENTERED", item_lock_status: "OPEN" },
    { employee_id: 52, employee_name: "Employee Missing", emp_code: "EMP52", tds_amount: null, item_status: "MISSING", item_lock_status: "OPEN" },
    { employee_id: 53, employee_name: "Employee Already Locked", emp_code: "EMP53", tds_amount: "50.00", item_status: "ENTERED", item_lock_status: "LOCKED" },
  ];
  const updatedItems = [
    { ...initialItems[0], item_lock_status: "LOCKED" },
    initialItems[1],
    initialItems[2],
  ];
  getTdsMonth
    .mockResolvedValueOnce({ data: { status: "OPEN", items: initialItems } })
    .mockResolvedValueOnce({ data: { status: "OPEN", items: updatedItems } });
  lockTdsMonth.mockResolvedValue({
    message: "TDS employee records processed for locking.",
    locked_count: 1,
    skipped_count: 2,
    results: [
      { employee_id: 51, status: "locked" },
      { employee_id: 52, status: "skipped", reason: "Enter a TDS amount before locking this employee record." },
      { employee_id: 53, status: "skipped", reason: "TDS employee record is already locked." },
    ],
    data: { status: "OPEN", employee_count: 3, items: updatedItems },
  });
  render(<TdsDeductions />);
  const lockMonth = await screen.findByRole("button", { name: "Lock Month" });
  await waitFor(() => expect(lockMonth).toBeEnabled());
  fireEvent.click(lockMonth);
  const confirm = screen.getByRole("dialog", { name: "Lock all employee TDS records" });
  fireEvent.click(within(confirm).getByRole("button", { name: "Lock All" }));
  await waitFor(() => expect(lockTdsMonth).toHaveBeenCalledWith(`${fy()}-04-01`));
  const results = await screen.findByRole("dialog", { name: "Employee TDS lock results" });
  expect(results).toHaveTextContent("Locked: 1");
  expect(results).toHaveTextContent("Skipped: 2");
  expect(results).toHaveTextContent("Enter a TDS amount before locking this employee record.");
  expect(results).toHaveTextContent("TDS employee record is already locked.");
  expect(screen.getByText("Employee records locked:").parentElement).toHaveTextContent("2 of 3");
  fireEvent.click(within(results).getByRole("button", { name: "Close" }));
  expect(within(screen.getByRole("row", { name: /Employee Zero/ })).getByRole("button", { name: "Unlock" })).toBeEnabled();
  expect(within(screen.getByRole("row", { name: /Employee Missing/ })).getByRole("button", { name: "Lock" })).toBeDisabled();
});

test("Unlock Month requires a reason, reports mixed results, and updates row actions", async () => {
  const initialItems = [
    { employee_id: 61, employee_name: "Employee Locked", emp_code: "EMP61", tds_amount: "100.00", item_status: "ENTERED", item_lock_status: "LOCKED" },
    { employee_id: 62, employee_name: "Employee Open", emp_code: "EMP62", tds_amount: 0, item_status: "ENTERED", item_lock_status: "OPEN" },
  ];
  const updatedItems = initialItems.map((item) => ({ ...item, item_lock_status: "OPEN" }));
  getTdsMonth
    .mockResolvedValueOnce({ data: { status: "OPEN", items: initialItems } })
    .mockResolvedValueOnce({ data: { status: "OPEN", items: updatedItems } });
  unlockTdsMonth.mockResolvedValue({
    message: "TDS employee records processed for unlocking.",
    unlocked_count: 1,
    skipped_count: 1,
    results: [
      { employee_id: 61, status: "unlocked" },
      { employee_id: 62, status: "skipped", reason: "TDS employee record is not individually locked." },
    ],
    data: { status: "OPEN", employee_count: 2, items: updatedItems },
  });
  render(<TdsDeductions />);
  const unlockMonth = await screen.findByRole("button", { name: "Unlock Month" });
  await waitFor(() => expect(unlockMonth).toBeEnabled());
  fireEvent.click(unlockMonth);
  const dialog = screen.getByRole("dialog", { name: "Unlock all locked employee records" });
  const confirm = within(dialog).getByRole("button", { name: "Unlock All" });
  expect(confirm).toBeDisabled();
  fireEvent.change(within(dialog).getByLabelText("Reason (required)"), { target: { value: "Correction required" } });
  fireEvent.click(confirm);
  await waitFor(() => expect(unlockTdsMonth).toHaveBeenCalledWith(`${fy()}-04-01`, "Correction required"));
  const results = await screen.findByRole("dialog", { name: "Employee TDS lock results" });
  expect(results).toHaveTextContent("Unlocked: 1");
  expect(results).toHaveTextContent("Skipped: 1");
  expect(results).toHaveTextContent("TDS employee record is not individually locked.");
  fireEvent.click(within(results).getByRole("button", { name: "Close" }));
  expect(within(screen.getByRole("row", { name: /Employee Locked/ })).getByRole("button", { name: "Lock" })).toBeEnabled();
});

test.each([
  {
    name: "partial success",
    locked_count: 1,
    skipped_count: 1,
    results: [
      { employee_id: 31, status: "skipped", reason: "Unlock the employee payslip for 2026-04-01 before changing TDS." },
      { employee_id: 32, status: "locked" },
    ],
    expected: "Locked: 1",
    expectedReason: "Unlock the employee payslip for 2026-04-01 before changing TDS.",
  },
  {
    name: "all skipped",
    locked_count: 0,
    skipped_count: 2,
    results: [
      { employee_id: 31, status: "skipped", reason: "Enter a TDS amount before locking this employee record." },
      { employee_id: 32, status: "skipped", reason: "TDS employee record is already locked." },
    ],
    expected: "Skipped: 2",
    expectedReason: "TDS employee record is already locked.",
  },
])("shows per-employee results for bulk lock ($name)", async ({ locked_count, skipped_count, results, expected, expectedReason }) => {
  getTdsMonth.mockResolvedValue({
    data: {
      status: "OPEN",
      items: [31, 32].map((employee_id) => ({
        employee_id,
        employee_name: `Employee ${employee_id}`,
        emp_code: `EMP${employee_id}`,
        tds_amount: "0.00",
        item_status: "ENTERED",
        item_lock_status: "OPEN",
        payslip_locked: employee_id === 31,
      })),
    },
  });
  changeTdsItemLocks.mockResolvedValue({
    message: "TDS employee records processed for locking.",
    locked_count,
    skipped_count,
    results,
  });
  render(<TdsDeductions />);
  fireEvent.click(await screen.findByLabelText("Select employee Employee 31"));
  fireEvent.click(screen.getByLabelText("Select employee Employee 32"));
  fireEvent.click(screen.getByRole("button", { name: "Lock selected employees (2)" }));
  const confirm = screen.getByRole("dialog", { name: "Confirm employee TDS lock" });
  fireEvent.click(within(confirm).getByRole("button", { name: "Confirm lock" }));
  await waitFor(() => expect(changeTdsItemLocks).toHaveBeenCalledWith({
    action: "lock_selected",
    payroll_period: `${fy()}-04-01`,
    employee_ids: [31, 32],
  }));
  const resultDialog = await screen.findByRole("dialog", { name: "Employee TDS lock results" });
  expect(resultDialog).toHaveTextContent(expected);
  expect(resultDialog).toHaveTextContent(expectedReason);
});

test("unlocks selected employees with one required reason and employee_ids", async () => {
  const initialItems = [41, 42].map((employee_id) => ({
    employee_id,
    employee_name: `Employee ${employee_id}`,
    emp_code: `EMP${employee_id}`,
    tds_amount: "0.00",
    item_status: "ENTERED",
    item_lock_status: employee_id === 41 ? "LOCKED" : "OPEN",
  }));
  const updatedItems = initialItems.map((item) => ({ ...item, item_lock_status: "OPEN" }));
  getTdsMonth
    .mockResolvedValueOnce({ data: { status: "OPEN", items: initialItems } })
    .mockResolvedValueOnce({ data: { status: "OPEN", items: updatedItems } });
  changeTdsItemLocks.mockResolvedValue({
    message: "TDS employee records processed for unlocking.",
    unlocked_count: 1,
    skipped_count: 1,
    results: [
      { employee_id: 41, status: "unlocked" },
      { employee_id: 42, status: "skipped", reason: "TDS employee record is not individually locked." },
    ],
  });
  render(<TdsDeductions />);
  expect(screen.getByRole("button", { name: "Unlock selected employees (0)" })).toBeDisabled();
  fireEvent.click(await screen.findByLabelText("Select employee Employee 41"));
  fireEvent.click(screen.getByLabelText("Select employee Employee 42"));
  fireEvent.click(screen.getByRole("button", { name: "Unlock selected employees (2)" }));
  const dialog = screen.getByRole("dialog", { name: "Unlock employee TDS records" });
  const confirm = within(dialog).getByRole("button", { name: "Confirm unlock" });
  expect(confirm).toBeDisabled();
  fireEvent.change(within(dialog).getByLabelText("Reason (required)"), { target: { value: "Correction required" } });
  fireEvent.click(confirm);
  await waitFor(() => expect(changeTdsItemLocks).toHaveBeenCalledWith({
    action: "unlock_selected",
    payroll_period: `${fy()}-04-01`,
    employee_ids: [41, 42],
    reason: "Correction required",
  }));
  const results = await screen.findByRole("dialog", { name: "Employee TDS lock results" });
  expect(results).toHaveTextContent("Unlocked: 1");
  expect(results).toHaveTextContent("TDS employee record is not individually locked.");
});
