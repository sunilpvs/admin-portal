import "@testing-library/jest-dom";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toast } from "react-hot-toast";
import { AppContext } from "../../context/AppContext";
import Employee from "./Employee";
import {
  addEmployee,
  getEmployeeById,
  getEmployees,
  updateEmployee,
  updateTdsApplicability,
} from "../../services/hr/employeeService";

jest.mock("./EmployeeTable", () => (props) => (
  <button type="button" disabled={!props.employees.length} onClick={() => props.onEdit(103)}>Edit employee</button>
));
jest.mock("./EmployeeViewModal", () => () => null);
jest.mock("./EmployeeImportModal", () => () => null);
jest.mock("react-hot-toast", () => ({
  toast: Object.assign(jest.fn(), { success: jest.fn(), error: jest.fn() }),
}));
jest.mock("../../services/hr/employeeService", () => ({
  addEmployee: jest.fn(),
  getEmployeeById: jest.fn(),
  getEmployees: jest.fn(),
  updateEmployee: jest.fn(),
  updateTdsApplicability: jest.fn(),
  checkDuplicateEmail: jest.fn(),
}));
jest.mock("../../services/admin/countryService", () => ({ getCountryCombo: () => Promise.resolve({ data: [] }) }));
jest.mock("../../services/admin/stateService", () => ({ getStateCombo: () => Promise.resolve({ data: [] }) }));
jest.mock("../../services/admin/cityService", () => ({ getCityCombo: () => Promise.resolve({ data: [] }) }));
jest.mock("../../services/admin/entityService", () => ({
  getEntityCombo: () => Promise.resolve({ data: { entities: [] } }),
  getDomainsCombo: () => Promise.resolve({ data: [] }),
}));
jest.mock("../../services/admin/departmentService", () => ({ getDepartmentCombo: () => Promise.resolve([]) }));
jest.mock("../../services/admin/designationService", () => ({ getDesignationCombo: () => Promise.resolve([]) }));
jest.mock("../../services/admin/officeLocationService", () => ({ getOfficeLocationCombo: () => Promise.resolve({ data: [] }) }));

const renderEmployee = () =>
  render(<AppContext.Provider value={{ userData: { id: 1 } }}><Employee /></AppContext.Provider>);

const openEdit = async () => {
  await waitFor(() => expect(screen.getByRole("button", { name: "Edit employee" })).toBeEnabled());
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Edit employee" }));
  });
  await screen.findByText("Edit Employee");
  await waitFor(() => expect(screen.getByLabelText("TDS Applicable")).toBeEnabled());
};

beforeEach(() => {
  jest.clearAllMocks();
  getEmployees.mockResolvedValue({ employees: [{ id: 103, tds_applicable: 0 }], total: 1 });
  getEmployeeById.mockResolvedValue({ id: 103, first_name: "Test", gender: "Male", tds_applicable: 0 });
  addEmployee.mockResolvedValue({ message: "Employee created" });
  updateEmployee.mockResolvedValue({ message: "Employee updated" });
  updateTdsApplicability.mockResolvedValue({ message: "TDS updated" });
});

test("creation defaults to No and Yes does not enter the creation payload", async () => {
  renderEmployee();
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "+ Create Employee" }));
  });
  await waitFor(() => expect(screen.getByLabelText("TDS Applicable")).toBeEnabled());
  expect(screen.getByLabelText("TDS Applicable")).toHaveValue("No");
  fireEvent.change(screen.getByLabelText("TDS Applicable"), { target: { value: "Yes" } });
  fireEvent.change(screen.getByLabelText("Gender"), { target: { value: "Male" } });
  fireEvent.change(document.querySelector('[name="monthlyGross"]'), { target: { value: "1000" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(addEmployee).toHaveBeenCalledTimes(1));
  expect(addEmployee.mock.calls[0][0]).toMatchObject({ gender: "Male" });
  expect(addEmployee.mock.calls[0][0]).not.toHaveProperty("tds_applicable");
  expect(updateTdsApplicability).not.toHaveBeenCalled();
  await waitFor(() => expect(toast).toHaveBeenCalledWith(
    expect.stringContaining("Open the new employee"),
    expect.any(Object)
  ));
  await waitFor(() => expect(screen.queryByText("Create Employee")).not.toBeInTheDocument());
});

test.each([
  [1, "Yes"],
  [true, "Yes"],
  [0, "No"],
  [false, "No"],
  ["1", "Yes"],
  ["0", "No"],
])("maps read value %s to %s", async (value, label) => {
  getEmployeeById.mockResolvedValue({ id: 103, gender: "Male", tds_applicable: value });
  renderEmployee();
  await waitFor(() => expect(getEmployees).toHaveBeenCalled());
  await openEdit();
  expect(screen.getByLabelText("TDS Applicable")).toHaveValue(label);
});

test("requires a reason and sends a separate applicability update", async () => {
  renderEmployee();
  await waitFor(() => expect(getEmployees).toHaveBeenCalled());
  await openEdit();
  fireEvent.change(screen.getByLabelText("TDS Applicable"), { target: { value: "Yes" } });
  fireEvent.click(screen.getByRole("button", { name: "Update" }));
  expect(updateEmployee).not.toHaveBeenCalled();
  expect(updateTdsApplicability).not.toHaveBeenCalled();
  expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("reason is required"));
  fireEvent.change(screen.getByLabelText("TDS applicability reason (required)"), { target: { value: " Finance confirmed " } });
  fireEvent.click(screen.getByRole("button", { name: "Update" }));
  await waitFor(() => expect(updateTdsApplicability).toHaveBeenCalledWith(103, true, "Finance confirmed"));
  expect(updateEmployee).not.toHaveBeenCalled();
  await waitFor(() => expect(screen.queryByText("Edit Employee")).not.toBeInTheDocument());
});

test("preserves values and retries only applicability after employee update succeeds", async () => {
  updateTdsApplicability.mockRejectedValueOnce({ response: { data: { error: "TDS failed" } } });
  renderEmployee();
  await waitFor(() => expect(getEmployees).toHaveBeenCalled());
  await openEdit();
  fireEvent.change(document.querySelector('[name="firstName"]'), { target: { value: "Updated" } });
  fireEvent.change(screen.getByLabelText("TDS Applicable"), { target: { value: "Yes" } });
  fireEvent.change(screen.getByLabelText("TDS applicability reason (required)"), { target: { value: "Finance review" } });
  fireEvent.click(screen.getByRole("button", { name: "Update" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Employee details saved. TDS applicability update failed: TDS failed");
  expect(document.querySelector('[name="firstName"]')).toHaveValue("Updated");
  expect(screen.getByLabelText("TDS Applicable")).toHaveValue("Yes");
  expect(screen.getByLabelText("TDS applicability reason (required)")).toHaveValue("Finance review");
  expect(updateEmployee.mock.calls[0][1]).not.toHaveProperty("tds_applicable");
  fireEvent.click(screen.getByRole("button", { name: "Update" }));
  await waitFor(() => expect(updateTdsApplicability).toHaveBeenCalledTimes(2));
  expect(updateEmployee).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(screen.queryByText("Edit Employee")).not.toBeInTheDocument());
});

test("retries only employee update after applicability succeeds", async () => {
  updateEmployee.mockRejectedValueOnce({ response: { data: { error: "Employee failed" } } });
  renderEmployee();
  await waitFor(() => expect(getEmployees).toHaveBeenCalled());
  await openEdit();
  fireEvent.change(document.querySelector('[name="firstName"]'), { target: { value: "Updated" } });
  fireEvent.change(screen.getByLabelText("TDS Applicable"), { target: { value: "Yes" } });
  fireEvent.change(screen.getByLabelText("TDS applicability reason (required)"), { target: { value: "Finance review" } });
  fireEvent.click(screen.getByRole("button", { name: "Update" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Employee update failed: Employee failed TDS applicability saved.");
  expect(document.querySelector('[name="firstName"]')).toHaveValue("Updated");
  expect(screen.getByLabelText("TDS Applicable")).toHaveValue("Yes");
  fireEvent.click(screen.getByRole("button", { name: "Update" }));
  await waitFor(() => expect(updateEmployee).toHaveBeenCalledTimes(2));
  expect(updateTdsApplicability).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(screen.queryByText("Edit Employee")).not.toBeInTheDocument());
});

test("sends false when changing an applicable employee to No", async () => {
  getEmployeeById.mockResolvedValue({ id: 103, gender: "Male", tds_applicable: 1 });
  renderEmployee();
  await openEdit();
  fireEvent.change(screen.getByLabelText("TDS Applicable"), { target: { value: "No" } });
  fireEvent.change(screen.getByLabelText("TDS applicability reason (required)"), { target: { value: "Finance review" } });
  fireEvent.click(screen.getByRole("button", { name: "Update" }));
  await waitFor(() => expect(updateTdsApplicability).toHaveBeenCalledWith(103, false, "Finance review"));
  await waitFor(() => expect(screen.queryByText("Edit Employee")).not.toBeInTheDocument());
});
