import PropTypes from "prop-types";

const formatCurrency = (value) => {
  if (value === null || value === undefined || value === "") return "—";
  const num = parseFloat(value);
  return Number.isFinite(num)
    ? `₹${num.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : value;
};

const getDifference = (salary) => {
  const previous = Number.parseFloat(salary.previous_gross);
  const revised = Number.parseFloat(salary.gross);
  if (!Number.isFinite(previous) || !Number.isFinite(revised)) return null;
  return revised - previous;
};

const formatDifference = (value) => {
  if (value === null) return "—";
  const sign = value >= 0 ? "+" : "-";
  return `${sign}₹${Math.abs(value).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

const MONTH_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

// Parsed manually (not via Date) to avoid UTC/local timezone day-shift issues.
const parseDateParts = (value) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || "");
  if (!match) return null;
  const [, year, month, day] = match;
  return { year: Number(year), month: Number(month), day: Number(day) };
};

const renderDate = (value) => {
  const parts = parseDateParts(value);
  if (!parts) return "—";

  const display = `${String(parts.day).padStart(2, "0")}-${MONTH_SHORT[parts.month - 1]}-${parts.year}`;
  const title = `${String(parts.day).padStart(2, "0")}-${String(parts.month).padStart(2, "0")}-${parts.year}`;

  return <span title={title}>{display}</span>;
};

const REVISION_LABELS = {
  INITIAL: "Initial salary",
  INCREMENT: "Salary increment",
  ADJUSTMENT: "Salary adjustment",
};

const REVISION_BADGES = {
  INITIAL: "bg-secondary",
  INCREMENT: "bg-success",
  ADJUSTMENT: "bg-primary",
};

const SalaryHistoryModal = ({ loading, employee, salaries, close }) => {
  return (
    <div
      className="modal d-block"
      tabIndex="-1"
      style={{ background: "rgba(0,0,0,0.5)" }}
    >
      <div className="modal-dialog modal-dialog-centered modal-lg">
        <div className="modal-content">
          <div className="modal-header bg-light">
            <h5 className="modal-title fw-semibold">
              Salary History
              {employee ? ` — ${employee.emp_code || ""} ${employee.employee_name || ""}` : ""}
            </h5>
            <button type="button" className="btn-close" onClick={close}></button>
          </div>

          <div className="modal-body">
            {loading ? (
              <p className="text-muted mb-0">Loading salary history...</p>
            ) : salaries.length === 0 ? (
              <p className="text-muted mb-0">No salary history found for this employee.</p>
            ) : (
              <div className="table-responsive">
                <table className="table table-sm table-bordered align-middle">
                  <thead className="table-dark">
                    <tr>
                      <th>Previous Gross</th>
                      <th>Difference</th>
                      <th>Revised Gross</th>
                      <th>Effective From</th>
                      <th>Effective To</th>
                      <th>Revision Type</th>
                      <th>Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...salaries]
                      .sort((left, right) => String(right.effective_from || "").localeCompare(String(left.effective_from || "")))
                      .map((salary, index) => (
                      <tr key={salary.id || index} className={salary.effective_to == null ? "table-success" : ""}>
                        <td>{formatCurrency(salary.previous_gross)}</td>
                        <td>{formatDifference(getDifference(salary))}</td>
                        <td>{formatCurrency(salary.gross)}</td>
                        <td>{renderDate(salary.effective_from)}</td>
                        <td>{renderDate(salary.effective_to)}</td>
                        <td>
                          <span className={`badge px-2 py-1 ${REVISION_BADGES[salary.revision_type] || "bg-secondary"}`} style={{ fontSize: "0.85rem" }}>
                            {REVISION_LABELS[salary.revision_type] || salary.revision_type || "—"}
                          </span>
                          {salary.effective_to == null && <span className="badge px-2 py-1 bg-success ms-1" style={{ fontSize: "0.85rem" }}>Active</span>}
                        </td>
                        <td>{salary.notes || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="modal-footer bg-light">
            <button type="button" className="btn btn-secondary" onClick={close}>
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

SalaryHistoryModal.propTypes = {
  loading: PropTypes.bool,
  employee: PropTypes.object,
  salaries: PropTypes.array.isRequired,
  close: PropTypes.func.isRequired,
};

export default SalaryHistoryModal;
