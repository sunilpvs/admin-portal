import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import PayslipManagement from "./PayslipManagement";
import {
  downloadPayslipPdf,
  getPayslipDetails,
  listPayslips,
  lockPayslips,
  unlockPayslips,
} from "../../services/hr/payslipService";

jest.mock("../../services/hr/payslipService", () => ({
  downloadPayslipPdf: jest.fn(),
  getPayslipDetails: jest.fn(),
  listPayslips: jest.fn(),
  lockPayslips: jest.fn(),
  refreshPayslips: jest.fn(),
  unlockPayslips: jest.fn(),
  unlockPayslips: jest.fn(),
}));

beforeEach(() => jest.clearAllMocks());

const renderPage = () => render(
  <MemoryRouter>
    <PayslipManagement />
  </MemoryRouter>
);

const initialRows = {
  total: 2,
  data: [
    {
      payslip_id: 41,
      employee_id: 105,
      employee_code: "EMP0105",
      employee_name: "Example Employee",
      payroll_period: "2026-12-01",
      status: "OPEN",
      snapshot_version: null,
      readiness: "PENDING",
      blockers: [{ source: "TDS", message: "TDS month is not locked." }],
    },
    {
      payslip_id: 42,
      employee_id: 106,
      employee_code: "EMP0106",
      employee_name: "Another Employee",
      payroll_period: "2026-12-01",
      status: "OPEN",
      snapshot_version: null,
      readiness: "READY",
      blockers: [],
    },
  ],
};

test("shows backend blockers and reports mixed bulk-lock outcomes before reloading the roster", async () => {
  listPayslips
    .mockResolvedValueOnce(initialRows)
    .mockResolvedValueOnce({
      total: 2,
      data: [
        { ...initialRows.data[0], status: "LOCKED", readiness: "LOCKED", blockers: [], snapshot_version: 1 },
        initialRows.data[1],
      ],
    });
  lockPayslips.mockResolvedValue({
    message: "Payslip lock processing completed.",
    data: {
      payroll_period: "2026-12-01",
      locked_count: 1,
      blocked_count: 1,
      unchanged_count: 0,
      results: [
        { payslip_id: 41, result: "LOCKED", version_no: 1 },
        {
          payslip_id: 42,
          result: "BLOCKED",
          blockers: [{ source: "ATTENDANCE", message: "Attendance approval is not currently approved." }],
        },
      ],
    },
  });

  renderPage();
  fireEvent.change(screen.getByLabelText("Payroll month"), {
    target: { value: "2026-12" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Load" }));

  expect(
    await screen.findByText((_, element) =>
      element.tagName === "LI" && element.textContent.includes("TDS month is not locked.")
    )
  ).toBeInTheDocument();
  [
    "Employee",
    "Payroll month",
    "Status",
    "Readiness",
    "Blockers",
    "Snapshot version",
    "Actions",
  ].forEach((column) => {
    expect(screen.getByRole("columnheader", { name: column })).toBeInTheDocument();
  });
  expect(screen.getByText("Pending")).toBeInTheDocument();
  expect(screen.getByText("READY")).toBeInTheDocument();
  expect(screen.getAllByText("OPEN").length).toBeGreaterThan(0);

  fireEvent.click(screen.getByRole("button", { name: "Lock all open" }));

  await waitFor(() => expect(lockPayslips).toHaveBeenCalledWith("2026-12-01", undefined));
  expect(await screen.findByText("BLOCKED")).toBeInTheDocument();
  expect(
    screen.getAllByText((_, element) =>
      element.tagName === "LI" &&
      element.textContent.includes("Attendance approval is not currently approved.")
    ).length
  ).toBeGreaterThan(0);
  expect(screen.getByText(/Locked 1; blocked 1; unchanged 0\./)).toBeInTheDocument();
  await waitFor(() => expect(listPayslips).toHaveBeenCalledTimes(2));
  expect(screen.getAllByText("LOCKED").length).toBeGreaterThan(0);
});

test("locks an individual open payslip from the actions column", async () => {
  listPayslips.mockResolvedValue(initialRows);
  lockPayslips.mockResolvedValue({
    message: "Payslip locked.",
    data: {
      locked_count: 1,
      blocked_count: 0,
      unchanged_count: 0,
      results: [{ payslip_id: 42, result: "LOCKED" }],
    },
  });

  renderPage();
  fireEvent.change(screen.getByLabelText("Payroll month"), {
    target: { value: "2026-12" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Load" }));

  const employeeRow = (await screen.findByText("Another Employee")).closest("tr");
  fireEvent.click(within(employeeRow).getByRole("button", { name: "Lock" }));

  await waitFor(() =>
    expect(lockPayslips).toHaveBeenCalledWith("2026-12-01", [42])
  );
});

test("renders missing salary diagnostics as returned and shows newest saved snapshots first", async () => {
  listPayslips.mockResolvedValue(initialRows);
  getPayslipDetails.mockResolvedValue({
    data: {
      employee: {
        employee_id: 105,
        employee_code: "EMP0105",
        emp_status_id: 1,
        employee_name: "Example Employee",
      },
      salary: {
        record: { salary_id: 7, status: "MISSING", message: "No salary record exists." },
        components_record: {
          salary_components_id: 4,
          status: "NO_RECORD",
          message: "No component record exists.",
        },
        components: [{
          id: 11,
          salary_components_id: 4,
          component_name: "Basic",
          status: "MISSING",
          message: "Salary component data is missing.",
          monthly_amount: null,
          category: "EARNING",
        }],
      },
      diagnostics: [
        {
          source: "TDS",
          component: "TDS",
          status: "NOT_APPLICABLE",
          message: "TDS does not apply.",
          blocking: false,
          source_period: "2026-12-01",
          amount: "125.00",
          reference: "TDS-DEC",
        },
        {
          source: "SALARY",
          component: "Salary",
          status: "NO_RECORD",
          message: "Salary source record not found.",
          blocking: false,
          amount: "0.00",
          source_period: "2026-12-01",
          reference: "SAL-1",
        },
        {
          source: "SALARY_COMPONENT",
          component: "Basic",
          status: "MISSING",
          message: "Basic component data is missing.",
          blocking: true,
        },
      ],
      blockers: [
        { source: "SALARY", message: "No salary record exists." },
        { source: "VARIABLE_COMPONENT", message: "A variable-component item is still open." },
      ],
      versions: [
        {
          version_no: 1,
          snapshot_id: 90,
          snapshot_status: "SUPERSEDED",
          employee_id: 105,
          employee_details: '[{"label":"Employee Name","value":"Example Employee"}]',
          salary_id: 7,
          salary_components_id: 4,
          attendance_approval_id: 8,
          gross_total: "3000.00",
          paid_days: "20",
          lop_days: "1",
          calendar_days: "30",
          locked_at: "2026-12-01 10:00:00",
          snapshot_lines: [{
            line_type: "EARNING",
            source_type: "SALARY_COMPONENT",
            line_code: "BASIC",
            line_name: "Basic",
            source_period: "2026-12-01",
            monthly_amount: "3000.00",
            calculation_basis: "PRORATED",
            amount: "3000.00",
          }],
        },
        {
          version_no: 2,
          snapshot_id: 91,
          snapshot_status: "LOCKED",
          employee_id: 105,
          employee_details: '[{"label":"Employee Name","value":"Example Employee"}]',
          salary_id: 7,
          salary_components_id: 4,
          attendance_approval_id: 8,
          gross_total: "3200.00",
          paid_days: "21",
          lop_days: "0",
          calendar_days: "30",
          locked_at: "2026-12-02 10:00:00",
          snapshot_lines: [{
            line_type: "EARNING",
            source_type: "SALARY_COMPONENT",
            line_code: "BASIC",
            line_name: "Basic",
            source_period: "2026-12-01",
            monthly_amount: "3200.00",
            calculation_basis: "PRORATED",
            amount: "3200.00",
          }],
        },
      ],
    },
  });

  renderPage();
  fireEvent.change(screen.getByLabelText("Payroll month"), { target: { value: "2026-12" } });
  fireEvent.click(screen.getByRole("button", { name: "Load" }));
  fireEvent.click((await screen.findAllByRole("button", { name: "View Details" }))[0]);

  expect(await screen.findByText("Basic component data is missing.")).toBeInTheDocument();
  expect(await screen.findByRole("heading", { name: /Payslip Details/ })).toBeInTheDocument();
  expect(getPayslipDetails).toHaveBeenCalledWith(41);
  expect(screen.getByRole("columnheader", { name: "Category" })).toBeInTheDocument();
  expect(screen.getByText("NOT_APPLICABLE")).toBeInTheDocument();
  expect(screen.getAllByText("NO_RECORD").length).toBeGreaterThan(0);
  expect(screen.queryByText("Source Period")).not.toBeInTheDocument();
  expect(screen.queryByText("TDS-DEC")).not.toBeInTheDocument();
  expect(screen.queryByText("125.00")).not.toBeInTheDocument();
  expect(screen.queryByText("0.00")).not.toBeInTheDocument();
  expect(screen.getAllByText("Earning").length).toBeGreaterThan(0);
  expect(screen.getAllByText("No salary record exists.").length).toBeGreaterThan(0);
  expect(screen.getByText("Variable Component")).toBeInTheDocument();
  expect(screen.queryByText("VARIABLE_COMPONENT")).not.toBeInTheDocument();
  [
    "Employee Id",
    "Emp Status Id",
    "Salary Id",
    "Salary Components Id",
    "Snapshot Id",
    "Employee Details",
    "Attendance Approval Id",
  ].forEach((hiddenField) => {
    expect(screen.queryByText(hiddenField)).not.toBeInTheDocument();
  });
  expect(screen.getAllByRole("heading", { name: /^Version/ }).map((heading) => heading.textContent))
    .toEqual(["Version 2", "Version 1"]);
  expect(screen.getAllByText("Gross Total").length).toBeGreaterThan(0);
  expect(screen.getAllByText("3200.00").length).toBeGreaterThan(0);
  expect(screen.getAllByRole("heading", { name: "Snapshot lines" })).toHaveLength(2);
  ["Type", "Source", "Name", "Monthly amount", "Calculation basis", "Calculated amount"].forEach((heading) => {
    expect(screen.getAllByRole("columnheader", { name: heading }).length).toBeGreaterThan(0);
  });
  expect(screen.getAllByText("Salary Component").length).toBeGreaterThan(0);
  expect(screen.queryByText("BASIC")).not.toBeInTheDocument();
  expect(screen.queryByText("Source Period")).not.toBeInTheDocument();
  expect(screen.getAllByRole("button", { name: "Download PDF" })).toHaveLength(2);
});

test("requires a nonblank unlock reason and enforces the input limit", async () => {
  const lockedRows = {
    total: 1,
    data: [{
      ...initialRows.data[0],
      status: "LOCKED",
      readiness: "LOCKED",
      snapshot_version: 1,
      blockers: [],
    }],
  };
  listPayslips.mockResolvedValueOnce(lockedRows).mockResolvedValueOnce(lockedRows);
  unlockPayslips.mockResolvedValue({
    data: { unlocked_count: 1, unchanged_count: 0, results: [{ payslip_id: 41, result: "UNLOCKED" }] },
  });

  renderPage();
  fireEvent.change(screen.getByLabelText("Payroll month"), { target: { value: "2026-12" } });
  fireEvent.click(screen.getByRole("button", { name: "Load" }));
  fireEvent.click(await screen.findByRole("button", { name: "Unlock" }));

  const reason = screen.getByLabelText("Reason (required)");
  expect(reason).toHaveAttribute("maxLength", "1000");
  const submit = screen.getAllByRole("button", { name: "Unlock" }).slice(-1)[0];
  expect(submit).toBeDisabled();
  fireEvent.change(reason, { target: { value: "   " } });
  expect(submit).toBeDisabled();
  fireEvent.change(reason, { target: { value: "x".repeat(1001) } });
  expect(submit).toBeDisabled();
  expect(unlockPayslips).not.toHaveBeenCalled();

  fireEvent.change(reason, { target: { value: "Corrected source data." } });
  fireEvent.click(submit);
  await waitFor(() => {
    expect(unlockPayslips).toHaveBeenCalledWith([41], "Corrected source data.");
  });
  expect(await screen.findByText(/Unlocked 1; unchanged 0/)).toBeInTheDocument();
});
