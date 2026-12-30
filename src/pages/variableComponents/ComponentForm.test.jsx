import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toast } from "react-hot-toast";
import ComponentForm from "./ComponentForm";
import { createComponent, createSettings, listSettings } from "../../services/hr/variableComponentsService";

jest.mock("react-hot-toast", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
jest.mock("../../services/hr/variableComponentsService", () => ({
  createComponent: jest.fn(), createSettings: jest.fn(), listSettings: jest.fn(),
}));

const existing = { id: 8, code: "BONUS", name: "Bonus", kind: "EARNING" };
let reload;
let onComplete;

beforeEach(() => {
  jest.resetAllMocks();
  reload = jest.fn().mockResolvedValue([]);
  onComplete = jest.fn();
  createComponent.mockResolvedValue({ data: { id: 8 }, message: "Component created." });
  createSettings.mockResolvedValue({ message: "Settings saved." });
  listSettings.mockResolvedValue({ data: [] });
});

const setup = (component = null, initialVersion = true) => {
  render(<ComponentForm component={component} initialVersion={initialVersion} reload={reload} onComplete={onComplete} onClose={jest.fn()} />);
  if (!component) {
    fireEvent.change(screen.getByLabelText("Code"), { target: { value: "BONUS" } });
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Bonus" } });
  }
  fireEvent.change(screen.getByLabelText("Effective-from month"), { target: { value: "2026-12" } });
};

const save = () => fireEvent.click(screen.getByRole("button", { name: "Save" }));

test("creates the component and initial settings in order and reports success only after both finish", async () => {
  let resolveSettings;
  createSettings.mockImplementation(() => new Promise((resolve) => { resolveSettings = resolve; }));
  setup();
  expect(screen.queryByLabelText("Change reason")).not.toBeInTheDocument();
  fireEvent.click(screen.getByLabelText("PF applicable"));
  fireEvent.change(screen.getByLabelText("PF value"), { target: { value: "12.1234" } });
  fireEvent.click(screen.getByLabelText("ESI applicable"));
  fireEvent.change(screen.getByLabelText("ESI mode"), { target: { value: "FIXED" } });
  fireEvent.change(screen.getByLabelText("ESI value"), { target: { value: "144.00" } });
  save();
  await waitFor(() => expect(createSettings).toHaveBeenCalledTimes(1));
  expect(createComponent).toHaveBeenCalledWith({ code: "BONUS", name: "Bonus", kind: "EARNING" });
  expect(createSettings).toHaveBeenCalledWith({
    component_id: 8, effective_from_period: "2026-12-01",
    pf: { enabled: true, mode: "PERCENTAGE", value: "12.1234" },
    esi: { enabled: true, mode: "FIXED", value: "144.00" },
  });
  expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  expect(toast.success).not.toHaveBeenCalled();
  resolveSettings({ message: "Settings saved." });
  await waitFor(() => expect(onComplete).toHaveBeenCalledWith(8));
  expect(toast.success).toHaveBeenCalledWith("Component created. Settings saved.");
});

test("disables and clears PF and ESI when creating a deduction", async () => {
  setup();
  fireEvent.click(screen.getByLabelText("PF applicable"));
  fireEvent.change(screen.getByLabelText("Kind"), { target: { value: "DEDUCTION" } });
  expect(screen.getByLabelText("PF applicable")).toBeDisabled();
  expect(screen.getByLabelText("ESI applicable")).toBeDisabled();
  save();
  await waitFor(() => expect(createSettings).toHaveBeenCalledWith(expect.objectContaining({ pf: { enabled: false }, esi: { enabled: false } })));
  expect(createComponent).toHaveBeenCalledWith(expect.objectContaining({ kind: "DEDUCTION" }));
});

test.each([
  ["PERCENTAGE", "100.0001"],
  ["PERCENTAGE", "12.12345"],
  ["FIXED", "144.001"],
])("rejects invalid %s value %s before either request", (mode, value) => {
  setup();
  fireEvent.click(screen.getByLabelText("PF applicable"));
  fireEvent.change(screen.getByLabelText("PF mode"), { target: { value: mode } });
  fireEvent.change(screen.getByLabelText("PF value"), { target: { value } });
  save();
  expect(screen.getByRole("alert")).toHaveTextContent("valid PF and ESI values");
  expect(createComponent).not.toHaveBeenCalled();
  expect(createSettings).not.toHaveBeenCalled();
});

test("accepts the percentage upper bound with four decimal places", async () => {
  setup();
  fireEvent.click(screen.getByLabelText("PF applicable"));
  fireEvent.change(screen.getByLabelText("PF value"), { target: { value: "100.0000" } });
  save();
  await waitFor(() => expect(createSettings).toHaveBeenCalledWith(expect.objectContaining({
    pf: { enabled: true, mode: "PERCENTAGE", value: "100.0000" },
  })));
});

test("retries settings only after a definite failure", async () => {
  createSettings.mockRejectedValueOnce({ response: { status: 400, data: { error: "Invalid settings." } } });
  setup();
  save();
  expect(await screen.findByRole("alert")).toHaveTextContent("Invalid settings.");
  expect(screen.getByText(/initial settings were not saved/)).toBeInTheDocument();
  expect(toast.success).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Retry settings only" }));
  await waitFor(() => expect(onComplete).toHaveBeenCalledWith(8));
  expect(createComponent).toHaveBeenCalledTimes(1);
  expect(createSettings).toHaveBeenCalledTimes(2);
  expect(createSettings.mock.calls.map(([payload]) => payload)).toEqual([
    expect.not.objectContaining({ change_reason: expect.anything() }),
    expect.not.objectContaining({ change_reason: expect.anything() }),
  ]);
  expect(createSettings.mock.calls[1][0].component_id).toBe(8);
});

test("checks a lost component response and recovers without repeating creation", async () => {
  createComponent.mockRejectedValueOnce(new Error("Network Error"));
  reload.mockResolvedValueOnce([]).mockResolvedValue([existing]);
  setup();
  save();
  expect(await screen.findByText(/Found: Bonus/)).toBeInTheDocument();
  expect(screen.getByRole("alert")).toHaveTextContent("Network Error");
  fireEvent.click(screen.getByRole("button", { name: "Review this component's settings" }));
  expect(await screen.findByText("No settings versions found.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Continue to retry settings" })).toBeDisabled();
  fireEvent.click(screen.getByLabelText("I checked that the requested settings were not saved."));
  fireEvent.click(screen.getByRole("button", { name: "Continue to retry settings" }));
  fireEvent.click(screen.getByRole("button", { name: "Retry settings only" }));
  await waitFor(() => expect(onComplete).toHaveBeenCalledWith(8));
  expect(createComponent).toHaveBeenCalledTimes(1);
  expect(createSettings).toHaveBeenCalledTimes(1);
});

test("checks lost settings response and blocks retry when the version exists", async () => {
  createSettings.mockRejectedValueOnce(new Error("Network Error"));
  listSettings.mockResolvedValue({ data: [{ id: 9, effective_from_period: "2026-12-01", change_reason: "Initial settings", pf_enabled: 1, pf_mode: "PERCENTAGE", pf_value: "12.1234", esi_enabled: 0 }] });
  setup();
  save();
  expect(await screen.findByText(/A version exists for December, 2026/)).toBeInTheDocument();
  expect(screen.getByText(/PF: PERCENTAGE 12.1234/)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Continue to retry settings" })).not.toBeInTheDocument();
  expect(createSettings).toHaveBeenCalledTimes(1);
  expect(toast.success).not.toHaveBeenCalled();
});

test("allows a reviewed retry when lost settings were not saved", async () => {
  createSettings.mockRejectedValueOnce(new Error("Network Error"));
  setup();
  save();
  expect(await screen.findByText("No settings versions found.")).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText("I checked that the requested settings were not saved."));
  fireEvent.click(screen.getByRole("button", { name: "Continue to retry settings" }));
  fireEvent.click(screen.getByRole("button", { name: "Retry settings only" }));
  await waitFor(() => expect(onComplete).toHaveBeenCalledWith(8));
  expect(createComponent).toHaveBeenCalledTimes(1);
  expect(createSettings).toHaveBeenCalledTimes(2);
});

test("shows a temporary settings conflict and retries without recreating the component", async () => {
  createSettings.mockRejectedValueOnce({ response: { status: 409, data: { error: "Payroll records are busy. Please retry." } } });
  setup();
  save();
  expect(await screen.findByRole("alert")).toHaveTextContent("Payroll records are busy. Please retry.");
  fireEvent.click(screen.getByRole("button", { name: "Retry settings only" }));
  await waitFor(() => expect(onComplete).toHaveBeenCalledWith(8));
  expect(createComponent).toHaveBeenCalledTimes(1);
  expect(createSettings).toHaveBeenCalledTimes(2);
  expect(listSettings).not.toHaveBeenCalled();
});

test("keeps retry blocked if settings history cannot be verified", async () => {
  createSettings.mockRejectedValueOnce(new Error("Network Error"));
  listSettings.mockRejectedValueOnce(new Error("History unavailable"));
  setup();
  save();
  expect(await screen.findByRole("alert")).toHaveTextContent("Network Error");
  await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("History unavailable"));
  expect(screen.queryByRole("button", { name: "Continue to retry settings" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Refresh settings history" }));
  expect(await screen.findByText("No settings versions found.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Continue to retry settings" })).toBeDisabled();
});

test("prevents duplicate creation when a component already exists", async () => {
  reload.mockResolvedValue([existing]);
  setup();
  save();
  expect(await screen.findByText(/A component with this code already exists/)).toBeInTheDocument();
  expect(createComponent).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Review this component's settings" }));
  expect(await screen.findByText("No settings versions found.")).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText("I checked that the requested settings were not saved."));
  fireEvent.click(screen.getByRole("button", { name: "Continue to retry settings" }));
  fireEvent.click(screen.getByRole("button", { name: "Retry settings only" }));
  await waitFor(() => expect(onComplete).toHaveBeenCalledWith(8));
  expect(createComponent).not.toHaveBeenCalled();
});

test("does not apply earning rules to an existing deduction with the same code", async () => {
  reload.mockResolvedValue([{ ...existing, kind: "DEDUCTION" }]);
  setup();
  fireEvent.click(screen.getByLabelText("PF applicable"));
  fireEvent.change(screen.getByLabelText("PF value"), { target: { value: "12" } });
  save();
  expect(await screen.findByText(/existing component has a different kind/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Review this component's settings" })).toBeDisabled();
  expect(createComponent).not.toHaveBeenCalled();
  expect(createSettings).not.toHaveBeenCalled();
});

test("does not create when the component list cannot be verified", async () => {
  reload.mockRejectedValue(new Error("List unavailable"));
  setup();
  save();
  expect(await screen.findByRole("alert")).toHaveTextContent("List unavailable");
  expect(createComponent).not.toHaveBeenCalled();
});

test("configures an existing component without creating it", async () => {
  setup(existing);
  expect(screen.queryByLabelText("Change reason")).not.toBeInTheDocument();
  save();
  await waitFor(() => expect(onComplete).toHaveBeenCalledWith(8));
  expect(createComponent).not.toHaveBeenCalled();
  expect(createSettings).toHaveBeenCalledWith({ component_id: 8, effective_from_period: "2026-12-01", pf: { enabled: false }, esi: { enabled: false } });
});

test("requires a nonblank reason and sends it for subsequent versions", async () => {
  setup(existing, false);
  const reason = screen.getByLabelText("Change reason");
  expect(reason).toBeRequired();
  fireEvent.change(reason, { target: { value: "   " } });
  save();
  expect(screen.getByRole("alert")).toHaveTextContent("a reason");
  expect(createSettings).not.toHaveBeenCalled();
  fireEvent.change(reason, { target: { value: "  Updated rules  " } });
  save();
  await waitFor(() => expect(createSettings).toHaveBeenCalledWith(expect.objectContaining({ component_id: 8, change_reason: "Updated rules" })));
  await waitFor(() => expect(onComplete).toHaveBeenCalledWith(8));
});

test("requires a reason when recovery discovers an existing settings version", async () => {
  reload.mockResolvedValue([existing]);
  listSettings.mockResolvedValue({ data: [{ id: 9, effective_from_period: "2026-11-01", change_reason: "Initial version" }] });
  setup();
  save();
  fireEvent.click(await screen.findByRole("button", { name: "Review this component's settings" }));
  expect(await screen.findByText(/Initial version/)).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText("I checked that the requested settings were not saved."));
  fireEvent.click(screen.getByRole("button", { name: "Continue to retry settings" }));
  fireEvent.change(screen.getByLabelText("Change reason"), { target: { value: "Revised rules" } });
  fireEvent.click(screen.getByRole("button", { name: "Retry settings only" }));
  await waitFor(() => expect(createSettings).toHaveBeenCalledWith(expect.objectContaining({ component_id: 8, change_reason: "Revised rules" })));
  await waitFor(() => expect(onComplete).toHaveBeenCalledWith(8));
  expect(createComponent).not.toHaveBeenCalled();
});
