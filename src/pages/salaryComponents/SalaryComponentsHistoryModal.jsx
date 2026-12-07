import PropTypes from "prop-types";

const formatCurrency = (value) => {
  if (value === null || value === undefined || value === "") return "—";
  const number = Number.parseFloat(value);
  return Number.isFinite(number)
    ? `₹${number.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : value;
};

const formatDate = (value) => {
  if (!value) return "—";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : value;
};

const SalaryComponentsHistoryModal = ({
  loading,
  employee,
  components,
  activeComponent,
  close,
}) => (
  <div className="modal d-block" tabIndex="-1" style={{ background: "rgba(0,0,0,0.5)" }}>
    <div className="modal-dialog modal-dialog-centered modal-xl">
      <div className="modal-content">
        <div className="modal-header bg-light">
          <h5 className="modal-title fw-semibold">
            Salary Components History
            {employee ? ` — ${employee.employee_code || ""} ${employee.employee_name || ""}` : ""}
          </h5>
          <button type="button" className="btn-close" onClick={close} aria-label="Close"></button>
        </div>
        <div className="modal-body">
          {loading ? (
            <p className="text-muted mb-0">Loading salary component history...</p>
          ) : components.length === 0 ? (
            <p className="text-muted mb-0">No salary component history found for this employee.</p>
          ) : (
            <div className="table-responsive">
              <table className="table table-sm table-bordered align-middle text-center">
                <thead className="table-dark">
                  <tr>
                    <th>Basic</th><th>HRA</th><th>Other Allowances</th><th>Gross</th>
                    <th>ESI</th><th>PF</th><th>Professional Tax</th><th>Total Deductions</th>
                    <th>Net Salary</th><th>Effective From</th><th>Effective To</th><th>Status</th>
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
                          <td>{formatCurrency(component.esi)}</td>
                          <td>{formatCurrency(component.provident_fund)}</td>
                          <td>{formatCurrency(component.professional_tax)}</td>
                          <td>{formatCurrency(component.total_deductions)}</td>
                          <td>{formatCurrency(component.net_salary)}</td>
                          <td>{formatDate(component.effective_from)}</td>
                          <td>{formatDate(component.effective_to)}</td>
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
