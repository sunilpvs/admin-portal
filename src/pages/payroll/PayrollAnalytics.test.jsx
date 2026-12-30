import "@testing-library/jest-dom";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import PayrollAnalytics from "./PayrollAnalytics";
import { getPayrollReport } from "../../services/hr/payslipService";

jest.mock("@nivo/line", () => ({
  ResponsiveLine: ({ "aria-label": label }) => <div aria-label={label || "line chart"} />,
}));
jest.mock("@nivo/bar", () => ({
  ResponsiveBar: () => <div aria-label="bar chart" />,
}));
jest.mock("@nivo/pie", () => ({
  ResponsivePie: () => <div aria-label="pie chart" />,
}));
jest.mock("../../services/hr/payslipService", () => ({
  getPayrollReport: jest.fn(),
}));

const report = {
  data: {
    filters: {
      mode: "MONTH",
      start_period: "2026-12-01",
      end_period: "2026-12-01",
    },
    summary: {
      employee_count: 1,
      payroll_count: 1,
      month_count: 1,
      total_earnings: "100000.00",
      total_deductions: "25000.50",
      net_pay: "74999.50",
      tds_total: "5000.00",
      advance_total: "10000.00",
      variable_earnings: "2000.00",
      variable_deductions: "500.00",
      variable_total: "1500.00",
      salary_deductions: "9500.50",
    },
    charts: {
      monthly: [{
        payroll_period: "2026-12-01",
        total_earnings: "100000.00",
        total_deductions: "25000.50",
        net_pay: "74999.50",
      }],
      by_entity: [{ entity_id: 1, entity_name: "PVS Consultancy", net_pay: "74999.50" }],
      by_location: [{ location_id: 3, location_name: "Kakinada", net_pay: "74999.50" }],
    },
    employees: [{
      employee_id: 5,
      employee_name: "Bhaskara Teja",
      emp_code: "EMP-00001",
      entity_name: "PVS Consultancy",
      location_name: "Kakinada",
      payroll_count: 1,
      total_earnings: "100000.00",
      total_deductions: "25000.50",
      tds_total: "5000.00",
      advance_total: "10000.00",
      variable_total: "1500.00",
      net_pay: "74999.50",
    }],
    records: {
      page: 1,
      per_page: 25,
      total: 26,
      data: [{
        snapshot_id: 501,
        payslip_id: 41,
        employee_name: "Bhaskara Teja",
        emp_code: "EMP-00001",
        entity_name: "PVS Consultancy",
        location_name: "Kakinada",
        payroll_period: "2026-12-01",
        paid_days: "30.00",
        lop_days: "0.00",
        total_earnings: "100000.00",
        salary_deductions: "9500.50",
        tds_total: "5000.00",
        advance_total: "10000.00",
        variable_earnings: "2000.00",
        variable_deductions: "500.00",
        variable_total: "1500.00",
        total_deductions: "25000.50",
        net_pay: "74999.50",
        locked_at: "2026-12-31 10:30:00",
      }],
    },
    options: {
      entities: [{ entity_id: 1, entity_name: "PVS Consultancy" }],
      locations: [{ location_id: 3, location_name: "Kakinada" }],
    },
  },
};

const renderAnalytics = (props = {}) =>
  render(
    <MemoryRouter initialEntries={["/payslips?view=analytics"]}>
      <PayrollAnalytics
        onViewDetails={jest.fn()}
        onDownload={jest.fn()}
        downloadingId={null}
        {...props}
      />
    </MemoryRouter>
  );

beforeEach(() => {
  jest.clearAllMocks();
  getPayrollReport.mockResolvedValue(report);
});

test("loads the default report without period filters and formats Indian currency", async () => {
  renderAnalytics();
  await waitFor(() => expect(getPayrollReport).toHaveBeenCalledWith({}));
  expect((await screen.findAllByText("₹74,999.50")).length).toBeGreaterThan(0);
  expect(screen.getByLabelText(/Monthly payroll trend with 1 periods/)).toBeInTheDocument();
});

test("selects a financial year and requests it exclusively", async () => {
  renderAnalytics();
  await screen.findAllByText("₹74,999.50");
  fireEvent.click(screen.getByRole("tab", { name: "Financial year" }));
  fireEvent.change(screen.getByLabelText("Financial year start"), { target: { value: "2026" } });
  await waitFor(() => expect(getPayrollReport).toHaveBeenLastCalledWith({ fy_start_year: "2026" }));
  const request = getPayrollReport.mock.calls.at(-1)[0];
  expect(request.payroll_period).toBeUndefined();
  expect(request.from_period).toBeUndefined();
  expect(request.to_period).toBeUndefined();
});

test("validates an inclusive custom range", async () => {
  renderAnalytics();
  await screen.findAllByText("₹74,999.50");
  fireEvent.click(screen.getByRole("tab", { name: "Custom range" }));
  fireEvent.change(screen.getByLabelText("From month"), { target: { value: "2026-11" } });
  fireEvent.change(screen.getByLabelText("To month"), { target: { value: "2026-04" } });
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "The end month cannot be earlier than the start month."
  );
  expect(getPayrollReport).toHaveBeenCalledTimes(1);
});

test("debounces employee search and applies entity and branch filters", async () => {
  jest.useFakeTimers();
  renderAnalytics();
  await act(async () => {});
  expect(getPayrollReport).toHaveBeenCalledTimes(1);

  fireEvent.change(screen.getByLabelText("Employee search"), { target: { value: "Bhaskara" } });
  act(() => jest.advanceTimersByTime(450));
  await act(async () => {});
  expect(getPayrollReport).toHaveBeenLastCalledWith({ employee_search: "Bhaskara" });

  fireEvent.change(screen.getByLabelText("Entity"), { target: { value: "1" } });
  await act(async () => {});
  expect(getPayrollReport).toHaveBeenLastCalledWith({
    employee_search: "Bhaskara",
    entity_id: "1",
  });

  fireEvent.change(screen.getByLabelText("Branch"), { target: { value: "3" } });
  await act(async () => {});
  expect(getPayrollReport).toHaveBeenLastCalledWith({
    employee_search: "Bhaskara",
    entity_id: "1",
    location_id: "3",
  });
  jest.useRealTimers();
});

test("selects an employee, paginates, and uses snapshot PDF details", async () => {
  const onViewDetails = jest.fn();
  const onDownload = jest.fn();
  renderAnalytics({ onViewDetails, onDownload });
  await screen.findAllByText("₹74,999.50");

  fireEvent.click(screen.getByRole("button", { name: "Bhaskara Teja" }));
  await waitFor(() => expect(getPayrollReport).toHaveBeenLastCalledWith({ employee_id: 5 }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Next" })).toBeEnabled());

  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  await waitFor(() => expect(getPayrollReport).toHaveBeenLastCalledWith({
    employee_id: 5,
    page: 2,
  }));
  await waitFor(() => expect(screen.getByRole("button", { name: "View Details" })).toBeEnabled());

  fireEvent.click(screen.getByRole("button", { name: "View Details" }));
  expect(onViewDetails).toHaveBeenCalledWith(expect.objectContaining({ payslip_id: 41 }));
  fireEvent.click(screen.getByRole("button", { name: "PDF" }));
  expect(onDownload).toHaveBeenCalledWith(expect.objectContaining({ snapshot_id: 501 }));
});

test("shows an empty report without replacing chart data controls with errors", async () => {
  getPayrollReport.mockResolvedValue({
    data: {
      filters: { mode: "MONTH", start_period: "2026-10-01" },
      summary: {
        employee_count: 0,
        payroll_count: 0,
        month_count: 0,
        total_earnings: "0.00",
        total_deductions: "0.00",
        net_pay: "0.00",
      },
      charts: { monthly: [], by_entity: [], by_location: [] },
      employees: [],
      records: { page: 1, per_page: 25, total: 0, data: [] },
      options: { entities: [], locations: [] },
    },
  });
  renderAnalytics();
  expect(await screen.findByRole("heading", { name: "No locked payrolls found" })).toBeInTheDocument();
  expect(screen.getAllByText("₹0.00", { selector: ".h4" }).length).toBeGreaterThan(0);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
