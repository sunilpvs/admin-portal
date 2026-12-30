import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { toast } from "react-hot-toast";
import VariableComponents from "./VariableComponents";
import { searchActiveEmployees } from "../../services/hr/employeeService";
import * as api from "../../services/hr/variableComponentsService";

jest.mock("react-hot-toast", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
jest.mock("../../services/admin/entityService", () => ({ getEntityCombo: jest.fn() }));
jest.mock("../../services/hr/employeeService", () => ({ searchActiveEmployees: jest.fn() }));
jest.mock("../../services/hr/variableComponentsService", () => ({
  listComponents: jest.fn(), createComponent: jest.fn(), updateComponent: jest.fn(),
  listSettings: jest.fn(), createSettings: jest.fn(), listItems: jest.fn(),
  addItems: jest.fn(), saveItem: jest.fn(), removeItem: jest.fn(),
  changeLocks: jest.fn(), getItemHistory: jest.fn(), importWorkbook: jest.fn(), downloadWorkbook: jest.fn(),
}));
const { getEntityCombo } = require("../../services/admin/entityService");

const row = { id: 101, employee_id: 10, employee_name: "Employee One", emp_code: "EMP1", entity_name: "Entity A", component_name: "Arrears", payroll_period: "2026-07-01", source_period: "2026-05-01", amount: "0.00", displayed_pf_amount: "0.00", displayed_esi_amount: null, status: "OPEN", version: "2" };

beforeEach(() => {
  jest.clearAllMocks();
  getEntityCombo.mockResolvedValue({ data: { entities: [{ id: 1, entity_name: "Entity A" }, { id: 2, entity_name: "Entity B" }] } });
  api.listComponents.mockResolvedValue({ data: [{ id: 1, code: "ARREARS", name: "Arrears", kind: "EARNING", active: "1" }] });
  api.listSettings.mockResolvedValue({ data: [] });
  api.listItems.mockResolvedValue({ total: 1, data: [row] });
  searchActiveEmployees.mockResolvedValue({ employees: [{ id: 10, display_name: "Employee One", emp_code: "EMP1", entity_name: "Entity A" }] });
});

const chooseComponent = async (code = "ARREARS") => {
  render(<VariableComponents />);
  await screen.findByRole("option", { name: `Arrears (${code})` });
  fireEvent.change(screen.getByLabelText("Component"), { target: { value: "1" } });
  fireEvent.change(screen.getByLabelText("Payroll month"), { target: { value: "2026-07" } });
  await screen.findByLabelText("Amount for entry 101");
};

test("keeps the selected component across tabs and applies changes and clearing everywhere", async () => {
  api.listComponents.mockResolvedValue({ data: [
    { id: 1, code: "ARREARS", name: "Arrears", kind: "EARNING", active: 1 },
    { id: 2, code: "BONUS", name: "Bonus", kind: "EARNING", active: 1 },
  ] });
  render(<VariableComponents />);
  await screen.findByRole("option", { name: "Arrears (ARREARS)" });
  fireEvent.change(screen.getByLabelText("Component"), { target: { value: "1" } });
  fireEvent.click(screen.getByRole("tab", { name: "Employee History & Reports" }));
  expect(screen.getByLabelText("Component")).toHaveValue("1");
  await waitFor(() => expect(api.listItems).toHaveBeenLastCalledWith(expect.objectContaining({ component_id: "1" })));
  fireEvent.click(screen.getByRole("tab", { name: "Components & Settings" }));
  expect(screen.getByLabelText("Component")).toHaveValue("1");
  await waitFor(() => expect(api.listSettings).toHaveBeenCalledWith("1"));
  fireEvent.change(screen.getByLabelText("Component"), { target: { value: "2" } });
  fireEvent.click(screen.getByRole("tab", { name: "Monthly Workspace" }));
  expect(screen.getByLabelText("Component")).toHaveValue("2");
  await waitFor(() => expect(api.listItems).toHaveBeenLastCalledWith(expect.objectContaining({ component_id: "2" })));
  fireEvent.click(screen.getByRole("tab", { name: "Employee History & Reports" }));
  fireEvent.change(screen.getByLabelText("Component"), { target: { value: "" } });
  await waitFor(() => expect(api.listItems).toHaveBeenLastCalledWith({ page: 1, limit: 50 }));
  fireEvent.click(screen.getByRole("tab", { name: "Monthly Workspace" }));
  expect(screen.getByLabelText("Component")).toHaveValue("");
  expect(screen.getByRole("button", { name: "Add employees" })).toBeDisabled();
});

test("saves explicit zero with the latest version and refreshes on conflict", async () => {
  api.saveItem.mockRejectedValueOnce({ response: { status: 409, data: { error: "Entry changed." } } });
  await chooseComponent();
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(api.saveItem).toHaveBeenCalledWith({ item_id: 101, version: "2", amount: "0.00" }));
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Entry changed."));
  expect(api.listItems).toHaveBeenLastCalledWith(expect.objectContaining({ component_id: "1", payroll_period: "2026-07-01" }));
});

test("adds multiple arrear source months and explains existing entries", async () => {
  api.addItems.mockResolvedValue({ message: "Entries processed.", data: [{ item_id: 101, result: "EXISTS" }, { item_id: 102, result: "CREATE" }, { item_id: 103, result: "REACTIVATE" }] });
  searchActiveEmployees.mockResolvedValue({ employees: [
    { id: 10, display_name: "Employee One", emp_code: "EMP1", entity_name: "Entity A" },
    { id: 11, display_name: "Employee Two", emp_code: "EMP2", entity_name: "Entity A" },
  ] });
  await chooseComponent();
  fireEvent.click(screen.getByRole("button", { name: "Add employees" }));
  const dialog = screen.getByRole("dialog", { name: "Add employees" });
  expect(within(dialog).getByLabelText("Source month 1")).toHaveValue("2026-07");
  fireEvent.change(within(dialog).getByLabelText("Search active employees"), { target: { value: "EMP" } });
  fireEvent.click(await within(dialog).findByRole("button", { name: /Employee One \(EMP1\)/ }));
  fireEvent.change(within(dialog).getByLabelText("Search active employees"), { target: { value: "EMP" } });
  fireEvent.click(await within(dialog).findByRole("button", { name: /Employee Two \(EMP2\)/ }));
  fireEvent.change(within(dialog).getByLabelText("Source month 1"), { target: { value: "2026-05" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Add source month" }));
  fireEvent.change(within(dialog).getByLabelText("Source month 2"), { target: { value: "2026-06" } });
  const previousLoads = api.listItems.mock.calls.length;
  fireEvent.click(within(dialog).getByRole("button", { name: "Add entries" }));
  await waitFor(() => expect(api.addItems).toHaveBeenCalledWith({ component_id: 1, payroll_period: "2026-07-01", entries: [{ employee_id: 10, source_period: "2026-05-01" }, { employee_id: 10, source_period: "2026-06-01" }, { employee_id: 11, source_period: "2026-05-01" }, { employee_id: 11, source_period: "2026-06-01" }] }));
  expect(await within(dialog).findByText("Entry 101: Already exists")).toBeInTheDocument();
  expect(within(dialog).getByText("Entry 102: Created")).toBeInTheDocument();
  expect(within(dialog).getByText("Entry 103: Reactivated")).toBeInTheDocument();
  await waitFor(() => expect(api.listItems.mock.calls.length).toBeGreaterThan(previousLoads));
});

test("disables editing, removal, locking and unlocking for a locked payroll payslip", async () => {
  api.listItems.mockResolvedValue({ total: 2, data: [
    { ...row, id: 101, status: "OPEN", payslip_locked: true },
    { ...row, id: 102, status: "LOCKED", payslip_locked: true },
  ] });
  render(<VariableComponents />);
  await screen.findByRole("option", { name: "Arrears (ARREARS)" });
  fireEvent.change(screen.getByLabelText("Component"), { target: { value: "1" } });
  fireEvent.change(screen.getByLabelText("Payroll month"), { target: { value: "2026-07" } });
  expect(await screen.findByLabelText("Amount for entry 101")).toBeDisabled();
  expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Remove" })).toBeDisabled();
  fireEvent.click(screen.getByLabelText("Select entry 101"));
  expect(screen.getByRole("button", { name: "Lock selected" })).toBeDisabled();
  fireEvent.click(screen.getByLabelText("Select entry 101"));
  fireEvent.click(screen.getByLabelText("Select entry 102"));
  expect(screen.getByRole("button", { name: "Unlock selected" })).toBeDisabled();
  expect(screen.getAllByText("Unlock the employee payslip for this payroll month before changing variable components.")).toHaveLength(2);
  const previousLoads = api.listItems.mock.calls.length;
  fireEvent.click(screen.getByRole("button", { name: "Refresh entries" }));
  await waitFor(() => expect(api.listItems.mock.calls.length).toBeGreaterThan(previousLoads));
});

test("allows changes when payslip_locked is false or absent", async () => {
  api.listItems.mockResolvedValue({ total: 2, data: [
    { ...row, id: 101, payslip_locked: false },
    { ...row, id: 102 },
  ] });
  render(<VariableComponents />);
  await screen.findByRole("option", { name: "Arrears (ARREARS)" });
  fireEvent.change(screen.getByLabelText("Component"), { target: { value: "1" } });
  fireEvent.change(screen.getByLabelText("Payroll month"), { target: { value: "2026-07" } });
  expect(await screen.findByLabelText("Amount for entry 101")).toBeEnabled();
  expect(screen.getByLabelText("Amount for entry 102")).toBeEnabled();
  expect(screen.getAllByRole("button", { name: "Remove" }).every((button) => !button.disabled)).toBe(true);
});

test("shows a newly returned payslip conflict and refreshes stale entry state", async () => {
  api.saveItem.mockRejectedValue({ response: { status: 409, data: { error: "Unlock the employee payslip for 2026-07-01 before changing variable components." } } });
  await chooseComponent();
  const previousLoads = api.listItems.mock.calls.length;
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Unlock the employee payslip for 2026-07-01 before changing variable components."));
  await waitFor(() => expect(api.listItems.mock.calls.length).toBeGreaterThan(previousLoads));
  expect(api.saveItem).toHaveBeenCalledWith({ item_id: 101, version: "2", amount: "0.00" });
});

test("shows skipped add results and the backend error after a partial success", async () => {
  api.addItems.mockResolvedValue({ message: "Entries processed.", data: [
    { employee_id: 5, source_period: "2026-06-01", result: "SKIPPED", error: "Unlock the employee payslip for 2026-07-01 before changing variable components." },
    { item_id: 12, result: "CREATE" },
  ] });
  await chooseComponent();
  fireEvent.click(screen.getByRole("button", { name: "Add employees" }));
  const dialog = screen.getByRole("dialog", { name: "Add employees" });
  fireEvent.change(within(dialog).getByLabelText("Search active employees"), { target: { value: "EMP" } });
  fireEvent.click(await within(dialog).findByRole("button", { name: /Employee One \(EMP1\)/ }));
  fireEvent.click(within(dialog).getByRole("button", { name: "Add entries" }));
  expect(await within(dialog).findByText(/Skipped — Unlock the employee payslip for 2026-07-01/)).toBeInTheDocument();
  expect(within(dialog).getByText("Entry 12: Created")).toBeInTheDocument();
});

test.each(["ARR", "ARREARS"])("rejects future source months for %s", async (code) => {
  api.listComponents.mockResolvedValue({ data: [{ id: 1, code, name: "Arrears", kind: "EARNING", active: 1 }] });
  await chooseComponent(code);
  fireEvent.click(screen.getByRole("button", { name: "Add employees" }));
  const dialog = screen.getByRole("dialog", { name: "Add employees" });
  fireEvent.change(within(dialog).getByLabelText("Search active employees"), { target: { value: "EMP" } });
  fireEvent.click(await within(dialog).findByRole("button", { name: /Employee One \(EMP1\)/ }));
  const input = within(dialog).getByLabelText("Source month 1");
  expect(input).toHaveAttribute("max", "2026-07");
  fireEvent.change(input, { target: { value: "2026-08" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Add entries" }));
  expect(within(dialog).getByRole("alert")).toHaveTextContent("cannot be after its payroll month");
  expect(api.addItems).not.toHaveBeenCalled();
});

test("requires source months, prevents duplicates and allows the default to be removed", async () => {
  await chooseComponent();
  fireEvent.click(screen.getByRole("button", { name: "Add employees" }));
  const dialog = screen.getByRole("dialog", { name: "Add employees" });
  fireEvent.change(within(dialog).getByLabelText("Search active employees"), { target: { value: "EMP" } });
  fireEvent.click(await within(dialog).findByRole("button", { name: /Employee One \(EMP1\)/ }));
  fireEvent.click(within(dialog).getByRole("button", { name: "Remove source month 1" }));
  fireEvent.click(within(dialog).getByRole("button", { name: "Add entries" }));
  expect(within(dialog).getByRole("alert")).toHaveTextContent("Select at least one valid source month");
  fireEvent.click(within(dialog).getByRole("button", { name: "Add source month" }));
  fireEvent.click(within(dialog).getByRole("button", { name: "Add entries" }));
  expect(within(dialog).getByRole("alert")).toHaveTextContent("complete every source month");
  fireEvent.change(within(dialog).getByLabelText("Source month 1"), { target: { value: "2026-06" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Add source month" }));
  fireEvent.change(within(dialog).getByLabelText("Source month 2"), { target: { value: "2026-06" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Add entries" }));
  expect(within(dialog).getByRole("alert")).toHaveTextContent("Select each source month only once");
  expect(api.addItems).not.toHaveBeenCalled();
});

test("sends selected source months for other components without an arrears limit", async () => {
  api.listComponents.mockResolvedValue({ data: [{ id: 1, code: "BONUS", name: "Arrears", kind: "EARNING", active: 1 }] });
  api.addItems.mockResolvedValue({ message: "Entries processed.", data: [{ item_id: 103, result: "CREATE" }] });
  await chooseComponent("BONUS");
  fireEvent.click(screen.getByRole("button", { name: "Add employees" }));
  const dialog = screen.getByRole("dialog", { name: "Add employees" });
  fireEvent.change(within(dialog).getByLabelText("Search active employees"), { target: { value: "EMP" } });
  fireEvent.click(await within(dialog).findByRole("button", { name: /Employee One \(EMP1\)/ }));
  const source = within(dialog).getByLabelText("Source month 1");
  expect(source).not.toHaveAttribute("max");
  fireEvent.change(source, { target: { value: "2026-08" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Add entries" }));
  await waitFor(() => expect(api.addItems).toHaveBeenCalledWith({ component_id: 1, payroll_period: "2026-07-01", entries: [{ employee_id: 10, source_period: "2026-08-01" }] }));
  await within(dialog).findByText("Entry 103: Created");
});

test("shows partial lock totals, skipped entries and warnings", async () => {
  api.changeLocks.mockResolvedValue({ data: { locked_count: 0, totals: { amount: "0.00", pf: "0.00", esi: "0.00" }, skipped: [{ item_id: 101, error: "Amount is required." }], warnings: ["Check settings"] } });
  await chooseComponent();
  fireEvent.click(screen.getByLabelText("Select entry 101"));
  fireEvent.click(screen.getByRole("button", { name: "Lock selected" }));
  const dialog = screen.getByRole("dialog", { name: "Lock selected entries" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Lock" }));
  expect(await within(dialog).findByText("Locked: 0")).toBeInTheDocument();
  expect(within(dialog).getByText("Entry 101: Amount is required.")).toBeInTheDocument();
  expect(within(dialog).getByText("Check settings")).toBeInTheDocument();
  expect(api.changeLocks).toHaveBeenCalledWith({ action: "lock", component_id: 1, payroll_period: "2026-07-01", item_ids: [101] });
});

test("requires unlock reason and sends selected locked entries", async () => {
  api.listItems.mockResolvedValue({ total: 1, data: [{ ...row, status: "LOCKED" }] });
  api.changeLocks.mockResolvedValue({ data: { unlocked_count: 1, skipped: [] } });
  render(<VariableComponents />);
  await screen.findByRole("option", { name: "Arrears (ARREARS)" });
  fireEvent.change(screen.getByLabelText("Component"), { target: { value: "1" } });
  fireEvent.change(screen.getByLabelText("Payroll month"), { target: { value: "2026-07" } });
  fireEvent.click(await screen.findByLabelText("Select entry 101"));
  fireEvent.click(screen.getByRole("button", { name: "Unlock selected" }));
  const dialog = screen.getByRole("dialog", { name: "Unlock entries" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Unlock" }));
  expect(within(dialog).getByRole("alert")).toHaveTextContent("reason is required");
  fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "Correct amount" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Unlock" }));
  await waitFor(() => expect(api.changeLocks).toHaveBeenCalledWith(expect.objectContaining({ action: "unlock", item_ids: [101], reason: "Correct amount" })));
  expect(await within(dialog).findByText("Unlocked: 1")).toBeInTheDocument();
});

test("displays settings conflicts without changing the requested month", async () => {
  api.createSettings.mockRejectedValue({ response: { status: 409, data: { error: "Settings already exist for this effective month." } } });
  render(<VariableComponents />);
  fireEvent.click(screen.getByRole("tab", { name: "Components & Settings" }));
  await screen.findByRole("option", { name: "Arrears (ARREARS)" });
  fireEvent.change(screen.getByLabelText("Component"), { target: { value: "1" } });
  await waitFor(() => expect(screen.getByRole("button", { name: "Add settings version" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "Add settings version" }));
  fireEvent.change(screen.getByLabelText("Effective-from month"), { target: { value: "2026-07" } });
  expect(screen.queryByLabelText("Change reason")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Settings already exist for this effective month.");
  expect(api.createSettings).toHaveBeenCalledWith(expect.objectContaining({ effective_from_period: "2026-07-01", pf: { enabled: true, mode: "PERCENTAGE", value: "12" }, esi: { enabled: true, mode: "PERCENTAGE", value: "0.75" } }));
});

test("requires a reason when the selected component already has settings", async () => {
  api.listSettings.mockResolvedValue({ data: [{ id: 5, effective_from_period: "2026-06-01", change_reason: "Initial version" }] });
  api.createSettings.mockResolvedValue({ message: "Settings saved." });
  render(<VariableComponents />);
  fireEvent.click(screen.getByRole("tab", { name: "Components & Settings" }));
  await screen.findByRole("option", { name: "Arrears (ARREARS)" });
  fireEvent.change(screen.getByLabelText("Component"), { target: { value: "1" } });
  expect(await screen.findByText("Initial version")).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole("button", { name: "Add settings version" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "Add settings version" }));
  expect(screen.getByLabelText("Change reason")).toBeRequired();
  fireEvent.change(screen.getByLabelText("Effective-from month"), { target: { value: "2026-07" } });
  fireEvent.change(screen.getByLabelText("Change reason"), { target: { value: "Policy update" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(api.createSettings).toHaveBeenCalledWith(expect.objectContaining({ component_id: 1, change_reason: "Policy update" })));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Add settings version" })).not.toBeInTheDocument());
});

test("does not allow adding settings if history cannot be verified", async () => {
  api.listSettings.mockResolvedValue({ data: null });
  render(<VariableComponents />);
  fireEvent.click(screen.getByRole("tab", { name: "Components & Settings" }));
  await screen.findByRole("option", { name: "Arrears (ARREARS)" });
  fireEvent.change(screen.getByLabelText("Component"), { target: { value: "1" } });
  expect(await screen.findByRole("alert")).toHaveTextContent("Unable to verify settings history");
  expect(screen.getByRole("button", { name: "Add settings version" })).toBeDisabled();
});

test("shows all workbook errors and stale template guidance", async () => {
  api.importWorkbook.mockRejectedValue({ response: { status: 409, data: { error: "Roster changed.", row_errors: [{ row: 5, error: "Invalid" }, { item_id: 102, error: "Missing" }] } } });
  await chooseComponent();
  fireEvent.click(screen.getByRole("button", { name: "Import Excel" }));
  const dialog = screen.getByRole("dialog", { name: "Import workbook" });
  fireEvent.change(within(dialog).getByLabelText(/Excel workbook/), { target: { files: [new File(["x"], "test.xlsx")] } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Import" }));
  const alert = await within(dialog).findByRole("alert");
  expect(alert).toHaveTextContent("Row 5: Invalid");
  expect(alert).toHaveTextContent("Entry 102: Missing");
  expect(alert).toHaveTextContent("Download and fill a fresh template");
});

test("shows successful import totals and protected rows skipped by the backend", async () => {
  api.importWorkbook.mockResolvedValue({ message: "Workbook imported.", data: { batch_id: 20, row_count: 2, imported_count: 1, skipped_count: 1, skipped: [{ item_id: 11, employee_id: 5, error: "Unlock the employee payslip for 2026-07-01 before changing variable components." }] } });
  await chooseComponent();
  fireEvent.click(screen.getByRole("button", { name: "Import Excel" }));
  const dialog = screen.getByRole("dialog", { name: "Import workbook" });
  fireEvent.change(within(dialog).getByLabelText(/Excel workbook/), { target: { files: [new File(["x"], "test.xlsx")] } });
  const previousLoads = api.listItems.mock.calls.length;
  fireEvent.click(within(dialog).getByRole("button", { name: "Import" }));
  expect(await within(dialog).findByText("Rows: 2 · Imported: 1 · Skipped: 1")).toBeInTheDocument();
  expect(within(dialog).getByText(/Entry 11: Unlock the employee payslip for 2026-07-01/)).toBeInTheDocument();
  await waitFor(() => expect(api.listItems.mock.calls.length).toBeGreaterThan(previousLoads));
});

test("filters individual history and exports the same unpaginated filters", async () => {
  api.downloadWorkbook.mockResolvedValue({ blob: new Blob(["data"]), filename: "report.xlsx" });
  window.URL.createObjectURL = jest.fn(() => "blob:test");
  window.URL.revokeObjectURL = jest.fn();
  jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  render(<VariableComponents />);
  fireEvent.click(screen.getByRole("tab", { name: "Employee History & Reports" }));
  fireEvent.change(screen.getByLabelText("From payroll month"), { target: { value: "2026-04" } });
  fireEvent.change(screen.getByLabelText("To payroll month"), { target: { value: "2026-07" } });
  fireEvent.mouseDown(screen.getByRole("button", { name: /Entities/ }));
  fireEvent.click(await screen.findByRole("option", { name: "Entity A" }));
  fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });
  fireEvent.focus(screen.getByLabelText("Search active employees"));
  fireEvent.change(screen.getByLabelText("Search active employees"), { target: { value: "EMP" } });
  fireEvent.click(await screen.findByRole("button", { name: /Employee One \(EMP1\)/ }));
  await waitFor(() => expect(api.listItems).toHaveBeenLastCalledWith(expect.objectContaining({ employee_id: 10, entity_ids: "1", from_period: "2026-04-01", to_period: "2026-07-01" })));
  fireEvent.click(screen.getByRole("button", { name: "Export filtered report" }));
  await waitFor(() => expect(api.downloadWorkbook).toHaveBeenCalledWith({ type: "report", employee_id: 10, entity_ids: "1", from_period: "2026-04-01", to_period: "2026-07-01" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Export filtered report" })).toBeEnabled());
  HTMLAnchorElement.prototype.click.mockRestore();
});

test("supports selecting and clearing multiple entities", async () => {
  render(<VariableComponents />);
  fireEvent.click(screen.getByRole("tab", { name: "Employee History & Reports" }));
  const selector = screen.getByRole("button", { name: "Entities" });
  await waitFor(() => expect(getEntityCombo).toHaveBeenCalled());
  fireEvent.mouseDown(selector);
  fireEvent.click(await screen.findByRole("option", { name: "Entity A" }));
  fireEvent.click(screen.getByRole("option", { name: "Entity B" }));
  await waitFor(() => expect(api.listItems).toHaveBeenLastCalledWith(expect.objectContaining({ entity_ids: "1,2" })));
  fireEvent.click(screen.getByRole("option", { name: "All entities" }));
  await waitFor(() => expect(api.listItems).toHaveBeenLastCalledWith({ page: 1, limit: 50 }));
  expect(selector).toHaveTextContent("All entities");
});

test("shows human-readable audit changes for JSON strings and objects", async () => {
  api.getItemHistory.mockResolvedValue({ data: [
    { id: 1, action: "UNLOCK", before_values: '{"status":"LOCKED","version":4,"amount":"1200.00"}', after_values: { status: "OPEN", version: 5, amount: "1200.00" }, reason: "Correction", acted_by_id: 7, acted_by: "HR Manager", acted_at: "2026-07-15 10:00:00" },
    { id: 2, action: "CREATE", before_values: null, after_values: '{"source_period":"2026-05-01","amount":null,"status":"OPEN","source":"MANUAL"}', acted_by_id: 7, acted_by: "HR Manager", acted_at: "2026-07-01" },
    { id: 3, action: "EDIT", before_values: "{invalid", after_values: null },
  ] });
  await chooseComponent();
  fireEvent.click(screen.getByRole("button", { name: "Audit" }));
  const dialog = screen.getByRole("dialog", { name: "Entry audit history" });
  expect(await within(dialog).findByText(/Correction/)).toBeInTheDocument();
  expect(within(dialog).getByText("Entry unlocked")).toBeInTheDocument();
  expect(within(dialog).getByText("15-07-2026 10:00 AM")).toBeInTheDocument();
  expect(within(dialog).getAllByText("HR Manager").length).toBeGreaterThan(0);
  expect(within(dialog).getByText("Status: Locked → Open")).toBeInTheDocument();
  expect(within(dialog).getByText("Source month: May, 2026")).toBeInTheDocument();
  expect(within(dialog).getByText("Entry method: Manual")).toBeInTheDocument();
  expect(within(dialog).queryByText("Amount: — → 1200.00")).not.toBeInTheDocument();
  expect(within(dialog).queryByText(/: — →/)).not.toBeInTheDocument();
  expect(within(dialog).queryByText(/Amount: — →/)).not.toBeInTheDocument();
  expect(within(dialog).getByText("Correction")).toBeInTheDocument();
  expect(within(dialog).getByText("Change details are unavailable.")).toBeInTheDocument();
  expect(within(dialog).queryByText(/By user #/)).not.toBeInTheDocument();
  expect(within(dialog).queryByText(/"version"/)).not.toBeInTheDocument();
  expect(api.getItemHistory).toHaveBeenCalledWith(101);
});

test("displays formatted months and PF and ESI amounts in both workspaces", async () => {
  api.listItems.mockResolvedValue({ total: 1, data: [{ ...row, displayed_pf_amount: "144.0000", displayed_esi_amount: "9.9999" }] });
  await chooseComponent();
  expect(screen.getByText("July, 2026")).toBeInTheDocument();
  expect(screen.getByText("May, 2026")).toBeInTheDocument();
  expect(screen.getByText("144.00")).toBeInTheDocument();
  expect(screen.getByText("10.00")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab", { name: "Employee History & Reports" }));
  expect(await screen.findByText("July, 2026")).toBeInTheDocument();
  expect(screen.getByText("144.00")).toBeInTheDocument();
  expect(screen.getByText("10.00")).toBeInTheDocument();
});

test("formats settings values without changing stored precision", async () => {
  api.listSettings.mockResolvedValue({ data: [{ id: 1, effective_from_period: "2026-12-01", pf_enabled: "1", pf_mode: "PERCENTAGE", pf_value: "12.3456", esi_enabled: 1, esi_mode: "PERCENTAGE", esi_value: "0.7500", change_reason: "Rules" }] });
  render(<VariableComponents />);
  fireEvent.click(screen.getByRole("tab", { name: "Components & Settings" }));
  await screen.findByRole("option", { name: "Arrears (ARREARS)" });
  fireEvent.change(screen.getByLabelText("Component"), { target: { value: "1" } });
  expect(await screen.findByText("December, 2026")).toBeInTheDocument();
  expect(screen.getByText("PERCENTAGE: 12.35")).toHaveAttribute("title", "Exact value: 12.3456");
  expect(screen.getByText("PERCENTAGE: 0.75")).toBeInTheDocument();
});
