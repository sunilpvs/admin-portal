import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import * as XLSX from "xlsx";
import TdsDeductions from "./TdsDeductions";
import { filterEmployeeFyWorkbook } from "./tdsExport";
import { getEmployees } from "../../services/hr/employeeService";
import { exportTdsFySummary, getTdsEmployeeSummary, getTdsMonth, importTdsWorkbook, listTdsReconciliations } from "../../services/hr/tdsService";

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
  exportTdsFySummary: jest.fn(),
  exportTdsMonth: jest.fn(),
  getTdsEmployeeSummary: jest.fn(),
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
      months: [{ payroll_period: "2026-04-01", month_status: "LOCKED", tds_amount: "0.00" }],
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
  expect(getTdsEmployeeSummary).toHaveBeenCalledWith(1, fy());
  fireEvent.click(within(modal).getByRole("button", { name: "Export Excel" }));
  await waitFor(() => expect(exportTdsFySummary).toHaveBeenCalledWith(fy(), { search: "EMP1" }));
  await waitFor(() => expect(window.URL.createObjectURL).toHaveBeenCalledTimes(2));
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
