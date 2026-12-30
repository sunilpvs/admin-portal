import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import EmployeeTable from "./EmployeeTable";

const emptyFilters = {
  entityId: "",
  departmentId: "",
  designationId: "",
  officeLocationId: "",
  status: "",
  attendanceMode: "",
  tdsApplicable: "",
  payrollEligible: "",
  payrollPeriod: "",
};

const options = {
  entities: [{ id: 9, entity_name: "PVS Consultancy Services" }],
  departments: [{ id: 4, name: "Engineering" }],
  designations: [{ id: 7, name: "Senior Developer" }],
  officeLocations: [{ id: 2, name: "Chennai Office" }],
};

const TableHarness = ({ onFilterChange }) => {
  const [filters, setFilters] = useState(emptyFilters);

  return (
    <EmployeeTable
      employees={[]}
      total={25}
      currentPage={1}
      itemsPerPage={10}
      loading={false}
      onPageChange={jest.fn()}
      onLimitChange={jest.fn()}
      onSearch={jest.fn()}
      searchTerm=""
      filters={filters}
      filterOptions={options}
      filterOptionsLoading={false}
      appliedFilters={{}}
      filterError=""
      onFilterChange={(name, value) => {
        setFilters((current) => ({
          ...current,
          [name]: value,
          ...(name === "payrollPeriod" && !value ? { payrollEligible: "" } : {}),
        }));
        onFilterChange(name, value);
      }}
      onClearFilters={() => setFilters(emptyFilters)}
      onView={jest.fn()}
      onEdit={jest.fn()}
      onExport={jest.fn()}
      isExporting={false}
    />
  );
};

test("renders employee filter controls with lookup IDs and enables payroll eligibility after a month", () => {
  const onFilterChange = jest.fn();
  render(<TableHarness onFilterChange={onFilterChange} />);

  expect(screen.getByLabelText("Payroll eligibility")).toBeDisabled();

  fireEvent.change(screen.getByLabelText("Entity"), { target: { value: "9" } });
  fireEvent.change(screen.getByLabelText("Department"), { target: { value: "4" } });
  fireEvent.change(screen.getByLabelText("Designation"), { target: { value: "7" } });
  fireEvent.change(screen.getByLabelText("Branch"), { target: { value: "2" } });
  fireEvent.change(screen.getByLabelText("Status"), { target: { value: "active" } });
  fireEvent.change(screen.getByLabelText("Attendance mode"), { target: { value: "SELF" } });
  fireEvent.change(screen.getByLabelText("TDS applicability"), { target: { value: "1" } });
  fireEvent.change(screen.getByLabelText("Payroll month"), { target: { value: "2026-12" } });

  expect(screen.getByLabelText("Payroll eligibility")).toBeEnabled();
  fireEvent.change(screen.getByLabelText("Payroll eligibility"), { target: { value: "1" } });

  expect(onFilterChange).toHaveBeenCalledWith("entityId", "9");
  expect(onFilterChange).toHaveBeenCalledWith("departmentId", "4");
  expect(onFilterChange).toHaveBeenCalledWith("designationId", "7");
  expect(onFilterChange).toHaveBeenCalledWith("officeLocationId", "2");
  expect(onFilterChange).toHaveBeenCalledWith("payrollPeriod", "2026-12");
  expect(onFilterChange).toHaveBeenCalledWith("payrollEligible", "1");
  expect(screen.getByLabelText("Payroll eligibility")).toHaveValue("1");
});

test("shows filter validation errors and disables pagination at the result boundaries", () => {
  render(
    <EmployeeTable
      employees={[]}
      total={10}
      currentPage={1}
      itemsPerPage={10}
      loading={false}
      onPageChange={jest.fn()}
      onLimitChange={jest.fn()}
      onSearch={jest.fn()}
      searchTerm=""
      filters={emptyFilters}
      filterOptions={options}
      filterOptionsLoading={false}
      appliedFilters={{}}
      filterError="payroll_period is required when payroll_eligible is provided."
      onFilterChange={jest.fn()}
      onClearFilters={jest.fn()}
      onView={jest.fn()}
      onEdit={jest.fn()}
      onExport={jest.fn()}
      isExporting={false}
    />
  );

  expect(screen.getByRole("alert")).toHaveTextContent(
    "payroll_period is required when payroll_eligible is provided."
  );
  expect(screen.getByRole("button", { name: "Prev" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
});
