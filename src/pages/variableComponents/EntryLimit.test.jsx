import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import VariableComponents from "./VariableComponents";
import * as api from "../../services/hr/variableComponentsService";

jest.mock("react-hot-toast", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
jest.mock("../../services/admin/entityService", () => ({ getEntityCombo: () => Promise.resolve({ data: [] }) }));
jest.mock("./EmployeePicker", () => ({ onChange }) => <div>
  <button onClick={() => onChange(Array.from({ length: 5000 }, (_, id) => ({ id: id + 1 })))}>Select 5000 employees</button>
  <button onClick={() => onChange(Array.from({ length: 5001 }, (_, id) => ({ id: id + 1 })))}>Select 5001 employees</button>
</div>);
jest.mock("../../services/hr/variableComponentsService", () => ({
  listComponents: jest.fn(), listItems: jest.fn(), addItems: jest.fn(),
}));

test("accepts exactly 5,000 entries and rejects 5,001", async () => {
  api.listComponents.mockResolvedValue({ data: [{ id: 1, code: "ARR", name: "Arrears", active: 1 }] });
  api.listItems.mockResolvedValue({ data: [], total: 0 });
  api.addItems.mockResolvedValue({ message: "Entries processed.", data: [] });
  render(<VariableComponents />);
  await screen.findByRole("option", { name: "Arrears (ARR)" });
  fireEvent.change(screen.getByLabelText("Component"), { target: { value: "1" } });
  fireEvent.change(screen.getByLabelText("Payroll month"), { target: { value: "2026-12" } });
  await waitFor(() => expect(screen.getByRole("button", { name: "Add employees" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "Add employees" }));
  const dialog = screen.getByRole("dialog", { name: "Add employees" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Select 5001 employees" }));
  fireEvent.click(within(dialog).getByRole("button", { name: "Add entries" }));
  expect(within(dialog).getByRole("alert")).toHaveTextContent("at most 5,000 entries");
  expect(api.addItems).not.toHaveBeenCalled();
  fireEvent.click(within(dialog).getByRole("button", { name: "Select 5000 employees" }));
  fireEvent.click(within(dialog).getByRole("button", { name: "Add entries" }));
  await waitFor(() => expect(api.addItems).toHaveBeenCalledTimes(1));
  const payload = api.addItems.mock.calls[0][0];
  expect(payload.entries).toHaveLength(5000);
  expect(payload.entries[0]).toEqual({ employee_id: 1, source_period: "2026-12-01" });
  expect(payload.entries[4999]).toEqual({ employee_id: 5000, source_period: "2026-12-01" });
  expect(await within(dialog).findByText("Entries processed.")).toBeInTheDocument();
});
