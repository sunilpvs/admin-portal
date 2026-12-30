import PropTypes from "prop-types";
import { formatDisplayDate } from "../../utils/dateFormat";

const formatCurrency = (value) => {
  if (value === null || value === undefined || value === "") return "—";
  const number = Number.parseFloat(value);
  return Number.isFinite(number)
    ? `₹${number.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : value;
};

const formatDate = (value, field) => {
  if (value === null || value === "") {
    return field === "effective_to" ? "No end date" : "—";
  }
  return formatDisplayDate(value);
};

const SalaryComponentsHistoryModal = ({
  loading,
  employee,
  components,
  activeComponent,
  close,
}) => (
  <div className="modal d-block" tabIndex="-1" style={{ background: "rgba(0,0,0,0.5)", zIndex: 11001, padding: "0.5rem" }}>
    <div
      className="modal-dialog modal-dialog-centered modal-dialog-scrollable modal-xl"
      role="dialog"
      aria-modal="true"
      aria-label="Salary component history"
      style={{ width: "calc(100vw - 2rem)", maxWidth: "1140px", zIndex: 11001 }}
    >
      <div className="modal-content text-body" style={{ maxHeight: "calc(100vh - 2rem)" }}>
        <div className="modal-header bg-light">
          <div>
            <h5 className="modal-title fw-semibold">Salary component history</h5>
            <div className="small text-body mt-1">
              {employee?.employee_name || "—"}{employee?.employee_code ? ` (${employee.employee_code})` : ""}
            </div>
          </div>
          <button type="button" className="btn-close" onClick={close} aria-label="Close" />
        </div>
        <div className="modal-body">
          <p className="small text-muted">The active salary-component revision is highlighted.</p>
          {loading ? (
            <div className="text-center py-4" role="status">Loading component revisions...</div>
          ) : components.length === 0 ? (
            <p className="text-muted">No salary component history found for this employee.</p>
          ) : (
            <div className="table-responsive">
              <table className="table table-bordered align-middle text-center text-nowrap">
                <thead className="table-light">
                  <tr>
                    <th>Basic</th><th>HRA</th><th>Other Allowances</th><th>Gross</th>
                    <th>Total Deductions</th><th>Net Salary</th><th>Effective From</th>
                    <th>Effective To</th><th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {[...components]
                    .sort((left, right) => String(right.effective_from || "").localeCompare(String(left.effective_from || "")))
                    .map((component, index) => {
                      const isActive = activeComponent
                        ? component.effective_from === activeComponent.effective_from
                        : component.effective_to == null;
                      return (
                        <tr key={`${component.effective_from}-${index}`} className={isActive ? "table-success" : ""}>
                          <td>{formatCurrency(component.basic_salary)}</td>
                          <td>{formatCurrency(component.hra)}</td>
                          <td>{formatCurrency(component.other_allowances)}</td>
                          <td>{formatCurrency(component.gross_salary)}</td>
                          <td>{formatCurrency(component.total_deductions)}</td>
                          <td>{formatCurrency(component.net_salary)}</td>
                          <td>{formatDate(component.effective_from)}</td>
                          <td>{formatDate(component.effective_to, "effective_to")}</td>
                          <td>{isActive ? <span className="badge bg-success">Active</span> : "—"}</td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <div className="modal-footer bg-light">
          <button type="button" className="btn btn-secondary" onClick={close}>Close</button>
        </div>
      </div>
    </div>
  </div>
);

SalaryComponentsHistoryModal.propTypes = {
  loading: PropTypes.bool,
  employee: PropTypes.object,
  components: PropTypes.array.isRequired,
  activeComponent: PropTypes.object,
  close: PropTypes.func.isRequired,
};

export default SalaryComponentsHistoryModal;
