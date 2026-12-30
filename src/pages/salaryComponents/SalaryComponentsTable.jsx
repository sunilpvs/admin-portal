import PropTypes from "prop-types";
import { Box } from "@mui/material";
import { useMemo } from "react";
import Header from "../../components/Header";
import { formatDisplayDate } from "../../utils/dateFormat";

const formatCurrency = (value) => {
  if (value === null || value === undefined || value === "") return "—";
  const number = Number.parseFloat(value);
  return Number.isFinite(number)
    ? `₹${number.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : value;
};

const SalaryComponentsTable = ({
  components,
  total,
  currentPage,
  itemsPerPage,
  loading,
  searchTerm,
  onPageChange,
  onLimitChange,
  onSearch,
  onHistory,
  onAuditHistory,
}) => {
  const filteredComponents = useMemo(() => {
    const search = searchTerm.toLowerCase().trim();
    if (!search) return components;
    return components.filter((component) =>
      [component.employee_code, component.employee_name]
        .some((value) => String(value || "").toLowerCase().includes(search))
    );
  }, [components, searchTerm]);

  const totalPages = Math.ceil(total / itemsPerPage) || 1;
  const startIndex = (currentPage - 1) * itemsPerPage;
  const pageNumbers = [];
  const startPage = Math.max(1, Math.min(currentPage - 2, totalPages - 4));
  const endPage = Math.min(totalPages, startPage + 4);
  for (let number = startPage; number <= endPage; number += 1) pageNumbers.push(number);

  return (
    <Box m="20px">
      <Header title="Salary Components" subtitle="HR Admin / Salary Components" />

      <div className="container-fluid mt-4 p-3 bg-white rounded shadow-sm">
        <div className="d-flex align-items-center justify-content-between flex-wrap mb-3">
          <div className="position-relative me-3 mb-2" style={{ flex: 1, minWidth: "200px" }}>
            <input
              type="text"
              placeholder="Search by employee code or name..."
              value={searchTerm}
              onChange={(event) => onSearch(event.target.value)}
              className="form-control"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => onSearch("")}
                className="position-absolute end-0 top-50 translate-middle-y border-0 bg-transparent text-secondary me-2"
              >
                ×
              </button>
            )}
          </div>
          <div className="d-flex align-items-center mb-2">
            <label className="form-label me-2 mb-0 text-body">Items per page:</label>
            <select
              className="form-select"
              style={{ width: "120px" }}
              value={itemsPerPage}
              onChange={(event) => onLimitChange(Number.parseInt(event.target.value, 10))}
            >
              {[5, 10, 20, 50].map((number) => <option key={number} value={number}>{number}</option>)}
            </select>
          </div>
        </div>

        <div className="table-responsive">
          <table className="table table-hover table-bordered align-middle text-center">
            <thead className="table-dark">
              <tr>
                <th>Sr. No.</th>
                <th>Employee Code</th>
                <th>Employee Name</th>
                <th>Basic Salary</th>
                <th>HRA</th>
                <th>Other Allowances</th>
                <th>Gross Salary</th>
                <th>Total Deductions</th>
                <th>Net Salary</th>
                <th>Effective From</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="11" className="text-muted">Loading salary components...</td></tr>
              ) : filteredComponents.length === 0 ? (
                <tr><td colSpan="11" className="text-muted">No salary components found.</td></tr>
              ) : filteredComponents.map((component, index) => (
                <tr key={component.employee_id}>
                  <td>{startIndex + index + 1}</td>
                  <td>{component.employee_code || "—"}</td>
                  <td>{component.employee_name || "—"}</td>
                  <td>{formatCurrency(component.basic_salary)}</td>
                  <td>{formatCurrency(component.hra)}</td>
                  <td>{formatCurrency(component.other_allowances)}</td>
                  <td>{formatCurrency(component.gross_salary)}</td>
                  <td>{formatCurrency(component.total_deductions)}</td>
                  <td>{formatCurrency(component.net_salary)}</td>
                  <td>{formatDisplayDate(component.effective_from)}</td>
                  <td>
                    <div className="d-flex gap-1 justify-content-center flex-wrap">
                      <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => onHistory(component)}>
                        History
                      </button>
                      <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => onAuditHistory(component)}>
                        Audit History
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="d-flex justify-content-between align-items-center mt-3">
          <span className="text-body">Showing {filteredComponents.length} of {total} salary component records</span>
          <div>
            <button className="btn btn-outline-secondary btn-sm me-1" onClick={() => onPageChange(currentPage - 1)} disabled={currentPage === 1}>Prev</button>
            {pageNumbers.map((number) => (
              <button key={number} className={`btn btn-sm me-1 ${currentPage === number ? "btn-primary" : "btn-outline-secondary"}`} onClick={() => onPageChange(number)}>
                {number}
              </button>
            ))}
            <button className="btn btn-outline-secondary btn-sm" onClick={() => onPageChange(currentPage + 1)} disabled={currentPage === totalPages}>Next</button>
          </div>
        </div>
      </div>
    </Box>
  );
};

SalaryComponentsTable.propTypes = {
  components: PropTypes.array.isRequired,
  total: PropTypes.number.isRequired,
  currentPage: PropTypes.number.isRequired,
  itemsPerPage: PropTypes.number.isRequired,
  loading: PropTypes.bool,
  searchTerm: PropTypes.string.isRequired,
  onPageChange: PropTypes.func.isRequired,
  onLimitChange: PropTypes.func.isRequired,
  onSearch: PropTypes.func.isRequired,
  onHistory: PropTypes.func.isRequired,
  onAuditHistory: PropTypes.func.isRequired,
};

export default SalaryComponentsTable;
