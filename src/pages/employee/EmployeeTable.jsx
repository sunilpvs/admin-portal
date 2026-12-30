import PropTypes from "prop-types";
import { Box } from "@mui/material";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import Header from "../../components/Header";
import { useContext, useMemo, useState } from "react";
import { AppContext } from "../../context/AppContext";

const getDisplayName = (employee) =>
  employee.display_name ||
  `${employee.first_name || ""} ${employee.last_name || ""}`.trim() ||
  "—";

const getEmail = (employee) => employee.email || employee.personal_email || "—";

const getMobile = (employee) => employee.mobile || "—";

const getEmployeeCode = (employee) => employee.old_emp_code || employee.emp_code || "—";

const getEntity = (employee) => employee.entity_name || employee.entity || "—";

const getEmployeeStatus = (employee) => {
  const status = employee.emp_status;

  if (status === 1 || status === "1" || status === "Active") return "Active";
  if (status === 0 || status === "0" || status === "Inactive") return "Inactive";
  if (status === "Pending") return "Pending";

  return status || "—";
};

function EmployeeTable({
  employees,
  total,
  currentPage,
  itemsPerPage,
  loading,
  onPageChange,
  onLimitChange,
  onSearch,
  searchTerm,
  filters,
  filterOptions,
  filterOptionsLoading,
  appliedFilters,
  filterError,
  onFilterChange,
  onClearFilters,
  onView,
  onEdit,
  onExport,
  isExporting,
}) {
  const appContext = useContext(AppContext);
  const can = appContext?.can || (() => true);
  const [sortConfig, setSortConfig] = useState({
    key: "displayName",
    direction: "asc",
  });

  const filteredEmployees = useMemo(() => {
    const search = searchTerm.toLowerCase();
    if (!search) return employees;

    return employees.filter((employee) => {
      const displayName = getDisplayName(employee).toLowerCase();
      const email = getEmail(employee).toLowerCase();
      const mobile = getMobile(employee).toLowerCase();
      const empCode = getEmployeeCode(employee).toLowerCase();
      const empStatus = getEmployeeStatus(employee).toLowerCase();
      const entity = getEntity(employee).toLowerCase();

      return (
        displayName.includes(search) ||
        email.includes(search) ||
        mobile.includes(search) ||
        empCode.includes(search) ||
        empStatus.includes(search) ||
        entity.includes(search)
      );
    });
  }, [employees, searchTerm]);

  const sortedEmployees = useMemo(() => {
    return [...filteredEmployees].sort((a, b) => {
      const key = sortConfig.key;
      const dir = sortConfig.direction === "asc" ? 1 : -1;

      let valueA = "";
      let valueB = "";

      if (key === "displayName") {
        valueA = getDisplayName(a).toLowerCase();
        valueB = getDisplayName(b).toLowerCase();
      } else if (key === "email") {
        valueA = getEmail(a).toLowerCase();
        valueB = getEmail(b).toLowerCase();
      } else if (key === "mobile") {
        valueA = getMobile(a).toLowerCase();
        valueB = getMobile(b).toLowerCase();
      } else if (key === "emp_code") {
        valueA = getEmployeeCode(a).toLowerCase();
        valueB = getEmployeeCode(b).toLowerCase();
      } else if (key === "emp_status") {
        valueA = getEmployeeStatus(a).toLowerCase();
        valueB = getEmployeeStatus(b).toLowerCase();
      } else if (key === "entity") {
        valueA = getEntity(a).toLowerCase();
        valueB = getEntity(b).toLowerCase();
      }

      if (valueA < valueB) return -1 * dir;
      if (valueA > valueB) return 1 * dir;
      return 0;
    });
  }, [filteredEmployees, sortConfig]);

  const totalPages = Math.ceil(total / itemsPerPage) || 1;
  const startIndex = (currentPage - 1) * itemsPerPage;

  const goToPage = (pageNum) => {
    if (pageNum >= 1 && pageNum <= totalPages) {
      onPageChange(pageNum);
    }
  };

  const handleSort = (column) => {
    if (sortConfig.key === column) {
      setSortConfig({
        key: column,
        direction: sortConfig.direction === "asc" ? "desc" : "asc",
      });
    } else {
      setSortConfig({
        key: column,
        direction: "asc",
      });
    }
  };

  const getSortArrow = (column) => {
    if (sortConfig.key === column) {
      return sortConfig.direction === "asc" ? "▲" : "▼";
    }
    return "";
  };

  const pageNumbers = [];
  const maxVisiblePages = 5;
  let startPage = Math.max(1, currentPage - Math.floor(maxVisiblePages / 2));
  let endPage = Math.min(totalPages, startPage + maxVisiblePages - 1);

  if (endPage - startPage + 1 < maxVisiblePages) {
    startPage = Math.max(1, endPage - maxVisiblePages + 1);
  }

  for (let i = startPage; i <= endPage; i += 1) {
    pageNumbers.push(i);
  }

  const appliedFilterEntries = Object.entries(appliedFilters || {}).filter(
    ([key]) => key !== "manager_email"
  );
  const appliedFilterLabels = {
    entity_id: "Entity",
    office_location_id: "Branch",
    department_id: "Department",
    designation_id: "Designation",
    status: "Status",
    attendance_mode: "Attendance",
    tds_applicable: "TDS",
    payroll_eligible: "Payroll eligibility",
    payroll_period: "Payroll month",
  };

  return (
    <Box m="20px">
      <Header title="Employee Management" subtitle="Admin / Employee" />

      <div className="container mt-4 p-3 bg-white rounded shadow-sm">
        <div className="d-flex align-items-center justify-content-between flex-wrap mb-3">
          <div
            className="position-relative me-3 mb-2"
            style={{ flex: 1, minWidth: "200px" }}
          >
            <input
              type="text"
              placeholder="Search Employee..."
              value={searchTerm}
              onChange={(e) => onSearch(e.target.value)}
              className="form-control"
            />

            {searchTerm && (
              <button
                type="button"
                onClick={() => onSearch("")}
                style={{
                  position: "absolute",
                  right: "10px",
                  top: "50%",
                  transform: "translateY(-50%)",
                  border: "none",
                  background: "transparent",
                  fontSize: "16px",
                  cursor: "pointer",
                  color: "#999",
                }}
              >
                ×
              </button>
            )}
          </div>

          <div className="d-flex align-items-center mb-2">
            <label className="form-label me-2 mb-0 text-body">
              Items per page:
            </label>

            <select
              className="form-select"
              style={{ width: "120px" }}
              value={itemsPerPage}
              onChange={(e) => {
                onLimitChange(parseInt(e.target.value, 10));
                onPageChange(1);
              }}
            >
              {[5, 10, 20, 50].map((num) => (
                <option key={num} value={num}>
                  {num}
                </option>
              ))}
            </select>

            {can("employee.manage.all") && <button
              className="btn btn-success ms-4"
              onClick={onExport}
              disabled={isExporting}
            >
              {isExporting ? "Exporting..." : "Export Excel"}
            </button>}
          </div>
        </div>

        <div className="card border-0 bg-light mb-3">
          <div className="card-body">
            <div className="d-flex align-items-center justify-content-between mb-2">
              <h2 className="h6 mb-0 text-body">Employee filters</h2>
              {can("employee.manage.all") && <button
                type="button"
                className="btn btn-sm btn-outline-secondary"
                onClick={onClearFilters}
                disabled={loading}
              >
                Clear filters
              </button>}
            </div>

            <div className="row g-2">
              <div className="col-12 col-sm-6 col-lg-3">
                <label className="form-label small fw-semibold" htmlFor="employee-filter-entity">
                  Entity
                </label>
                <select
                  id="employee-filter-entity"
                  className="form-select form-select-sm"
                  value={filters.entityId}
                  disabled={filterOptionsLoading}
                  onChange={(event) => onFilterChange("entityId", event.target.value)}
                >
                  <option value="">All</option>
                  {filterOptions.entities.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.entity_name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-12 col-sm-6 col-lg-3">
                <label className="form-label small fw-semibold" htmlFor="employee-filter-department">
                  Department
                </label>
                <select
                  id="employee-filter-department"
                  className="form-select form-select-sm"
                  value={filters.departmentId}
                  disabled={filterOptionsLoading}
                  onChange={(event) => onFilterChange("departmentId", event.target.value)}
                >
                  <option value="">All</option>
                  {filterOptions.departments.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-12 col-sm-6 col-lg-3">
                <label className="form-label small fw-semibold" htmlFor="employee-filter-designation">
                  Designation
                </label>
                <select
                  id="employee-filter-designation"
                  className="form-select form-select-sm"
                  value={filters.designationId}
                  disabled={filterOptionsLoading}
                  onChange={(event) => onFilterChange("designationId", event.target.value)}
                >
                  <option value="">All</option>
                  {filterOptions.designations.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-12 col-sm-6 col-lg-3">
                <label className="form-label small fw-semibold" htmlFor="employee-filter-branch">
                  Branch
                </label>
                <select
                  id="employee-filter-branch"
                  className="form-select form-select-sm"
                  value={filters.officeLocationId}
                  disabled={filterOptionsLoading}
                  onChange={(event) => onFilterChange("officeLocationId", event.target.value)}
                >
                  <option value="">All</option>
                  {filterOptions.officeLocations.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-12 col-sm-6 col-lg-3">
                <label className="form-label small fw-semibold" htmlFor="employee-filter-status">
                  Status
                </label>
                <select
                  id="employee-filter-status"
                  className="form-select form-select-sm"
                  value={filters.status}
                  onChange={(event) => onFilterChange("status", event.target.value)}
                >
                  <option value="">All</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>

              <div className="col-12 col-sm-6 col-lg-3">
                <label className="form-label small fw-semibold" htmlFor="employee-filter-attendance">
                  Attendance mode
                </label>
                <select
                  id="employee-filter-attendance"
                  className="form-select form-select-sm"
                  value={filters.attendanceMode}
                  onChange={(event) => onFilterChange("attendanceMode", event.target.value)}
                >
                  <option value="">All</option>
                  <option value="SELF">Self</option>
                  <option value="HR">HR</option>
                </select>
              </div>

              {can("employee.manage.all") && <div className="col-12 col-sm-6 col-lg-3">
                <label className="form-label small fw-semibold" htmlFor="employee-filter-tds">
                  TDS applicability
                </label>
                <select
                  id="employee-filter-tds"
                  className="form-select form-select-sm"
                  value={filters.tdsApplicable}
                  onChange={(event) => onFilterChange("tdsApplicable", event.target.value)}
                >
                  <option value="">All</option>
                  <option value="1">Applicable</option>
                  <option value="0">Not applicable</option>
                </select>
              </div>}

              {can("employee.manage.all") && <div className="col-12 col-sm-6 col-lg-3">
                <label className="form-label small fw-semibold" htmlFor="employee-filter-payroll-period">
                  Payroll month
                </label>
                <input
                  id="employee-filter-payroll-period"
                  className="form-control form-control-sm"
                  type="month"
                  value={filters.payrollPeriod}
                  onChange={(event) => onFilterChange("payrollPeriod", event.target.value)}
                />
              </div>}

              {can("employee.manage.all") && <div className="col-12 col-sm-6 col-lg-3">
                <label className="form-label small fw-semibold" htmlFor="employee-filter-payroll">
                  Payroll eligibility
                </label>
                <select
                  id="employee-filter-payroll"
                  className="form-select form-select-sm"
                  value={filters.payrollEligible}
                  disabled={!filters.payrollPeriod}
                  aria-describedby="employee-filter-payroll-help"
                  onChange={(event) => onFilterChange("payrollEligible", event.target.value)}
                >
                  <option value="">All</option>
                  <option value="1">Eligible</option>
                  <option value="0">Not eligible</option>
                </select>
                {!filters.payrollPeriod && (
                  <div id="employee-filter-payroll-help" className="form-text">
                    Select a payroll month to filter eligibility.
                  </div>
                )}
              </div>}
            </div>

            {filterError && (
              <div className="alert alert-danger py-2 mb-0 mt-3" role="alert">
                {filterError}
              </div>
            )}

            {appliedFilterEntries.length > 0 && (
              <div className="small text-muted mt-3" aria-label="Applied employee filters">
                Applied:{" "}
                {appliedFilterEntries
                  .map(([key, value]) => `${appliedFilterLabels[key] || key}: ${value}`)
                  .join(" · ")}
              </div>
            )}
          </div>
        </div>

        <div className="table-responsive">
          <table className="table table-hover table-bordered align-middle text-center">
            <thead className="table-dark">
              <tr>
                <th>Sr. No.</th>
                <th
                  onClick={() => handleSort("entity")}
                  style={{ cursor: "pointer" }}
                >
                  Entity{" "}
                  <span className="float-end">{getSortArrow("entity")}</span>
                </th>
                <th
                  onClick={() => handleSort("emp_code")}
                  style={{ cursor: "pointer" }}
                >
                  Employee Code{" "}
                  <span className="float-end">
                    {getSortArrow("emp_code")}
                  </span>
                </th>
                <th
                  onClick={() => handleSort("displayName")}
                  style={{ cursor: "pointer" }}
                >
                  Name{" "}
                  <span className="float-end">
                    {getSortArrow("displayName")}
                  </span>
                </th>
                <th
                  onClick={() => handleSort("email")}
                  style={{ cursor: "pointer" }}
                >
                  Email{" "}
                  <span className="float-end">{getSortArrow("email")}</span>
                </th>
                <th
                  onClick={() => handleSort("mobile")}
                  style={{ cursor: "pointer" }}
                >
                  Mobile{" "}
                  <span className="float-end">{getSortArrow("mobile")}</span>
                </th>
                <th
                  onClick={() => handleSort("emp_status")}
                  style={{ cursor: "pointer" }}
                >
                  Status{" "}
                  <span className="float-end">
                    {getSortArrow("emp_status")}
                  </span>
                </th>
                <th style={{ display: "none" }}>ID</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="7" className="text-muted">
                    Loading employees...
                  </td>
                </tr>
              ) : sortedEmployees.length === 0 ? (
                <tr>
                  <td colSpan="7" className="text-muted">
                    No employees found.
                  </td>
                </tr>
              ) : (
                sortedEmployees.map((data, index) => (
                  <tr key={data.id}>
                    <td>{startIndex + index + 1}</td>
                    <td>{getEntity(data)}</td>
                    <td>{getEmployeeCode(data)}</td>
                    <td>{getDisplayName(data)}</td>
                    <td>{getEmail(data)}</td>
                    <td>{getMobile(data)}</td>
                    <td>{getEmployeeStatus(data)}</td>
                    <td style={{ display: "none" }}>{data.id}</td>
                    <td>
                      {can("employee.manage.all") && <button
                        type="button"
                        className="btn btn-sm btn-outline-primary me-2"
                        onClick={() => onEdit(data.id)}
                      >
                        Edit
                      </button>}
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-secondary"
                        title="View employee details"
                        onClick={() => onView(data.id)}
                      >
                        <VisibilityOutlinedIcon fontSize="small" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="d-flex justify-content-between align-items-center mt-3">
          <span className="text-body">
            Showing {sortedEmployees.length} of {total} employees
          </span>

          <div>
            <button
              className="btn btn-outline-secondary btn-sm me-1"
              onClick={() => goToPage(currentPage - 1)}
              disabled={loading || currentPage <= 1}
            >
              Prev
            </button>

            {pageNumbers.map((pageNum) => (
              <button
                key={pageNum}
                className={`btn btn-sm me-1 ${
                  currentPage === pageNum
                    ? "btn-primary"
                    : "btn-outline-secondary"
                }`}
                onClick={() => goToPage(pageNum)}
              >
                {pageNum}
              </button>
            ))}

            <button
              className="btn btn-outline-secondary btn-sm"
              onClick={() => goToPage(currentPage + 1)}
              disabled={loading || currentPage * itemsPerPage >= total}
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </Box>
  );
}

EmployeeTable.propTypes = {
  employees: PropTypes.array.isRequired,
  total: PropTypes.number.isRequired,
  currentPage: PropTypes.number.isRequired,
  itemsPerPage: PropTypes.number.isRequired,
  loading: PropTypes.bool,
  onPageChange: PropTypes.func.isRequired,
  onLimitChange: PropTypes.func.isRequired,
  onSearch: PropTypes.func.isRequired,
  searchTerm: PropTypes.string.isRequired,
  filters: PropTypes.shape({
    entityId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
    departmentId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
    designationId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
    officeLocationId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
    status: PropTypes.string.isRequired,
    attendanceMode: PropTypes.string.isRequired,
    tdsApplicable: PropTypes.string.isRequired,
    payrollEligible: PropTypes.string.isRequired,
    payrollPeriod: PropTypes.string.isRequired,
  }).isRequired,
  filterOptions: PropTypes.shape({
    entities: PropTypes.array.isRequired,
    departments: PropTypes.array.isRequired,
    designations: PropTypes.array.isRequired,
    officeLocations: PropTypes.array.isRequired,
  }).isRequired,
  filterOptionsLoading: PropTypes.bool.isRequired,
  appliedFilters: PropTypes.object.isRequired,
  filterError: PropTypes.string.isRequired,
  onFilterChange: PropTypes.func.isRequired,
  onClearFilters: PropTypes.func.isRequired,
  onView: PropTypes.func.isRequired,
  onEdit: PropTypes.func.isRequired,
  onExport: PropTypes.func.isRequired,
  isExporting: PropTypes.bool,
};

export default EmployeeTable;
