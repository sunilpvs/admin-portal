import PropTypes from "prop-types";
import { formatDisplayDate, formatDisplayDateTime } from "../../utils/dateFormat";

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

const renderDate = (value) => formatDisplayDate(value);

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
  const sortedSalaries = [...salaries].sort(
    (left, right) => String(right.effective_from || "").localeCompare(String(left.effective_from || ""))
  );

  return (
    <div
      className="modal d-block"
      tabIndex="-1"
      role="dialog"
      aria-modal="true"
      aria-labelledby="salary-history-title"
      style={{
        background: "rgba(15, 23, 42, 0.6)",
        zIndex: 11001,
        overflowY: "auto",
      }}
    >
      <div
        className="modal-dialog modal-dialog-centered modal-dialog-scrollable modal-lg"
        style={{ width: "calc(100vw - 2rem)", maxWidth: "1050px" }}
      >
        <div
          className="modal-content shadow-lg border-0 overflow-hidden"
          style={{ maxHeight: "calc(100vh - 3rem)", borderRadius: "0.85rem" }}
        >
          <div className="modal-header border-bottom px-4 py-3 bg-white">
            <div>
              <h5 className="modal-title fw-bold mb-1" id="salary-history-title">Salary History</h5>
              {employee && (
                <div className="small text-muted">
                  <span className="fw-semibold text-dark">{employee.emp_code || "—"}</span>
                  <span className="mx-2">•</span>
                  {employee.employee_name || "—"}
                  <span className="mx-2">•</span>
                  {salaries.length} revision{salaries.length === 1 ? "" : "s"}
                </div>
              )}
            </div>
            <button type="button" className="btn-close" aria-label="Close salary history" onClick={close}></button>
          </div>

          <div className="modal-body p-3 p-lg-4">
            {loading ? (
              <p className="text-muted mb-0">Loading salary history...</p>
            ) : salaries.length === 0 ? (
              <p className="text-muted mb-0">No salary history found for this employee.</p>
            ) : (
              <div className="position-relative ps-2 ps-md-4">
                <div
                  aria-hidden="true"
                  className="position-absolute bg-primary opacity-25"
                  style={{ left: "20px", top: "12px", bottom: "12px", width: "2px" }}
                />
                {sortedSalaries.map((salary, index) => {
                  const difference = getDifference(salary);
                  const isActive = salary.effective_to == null;
                  return (
                    <section className="position-relative ps-4 pb-4" key={salary.id || index}>
                      <span
                        aria-hidden="true"
                        className={`position-absolute rounded-circle border border-3 border-white ${isActive ? "bg-success" : "bg-primary"}`}
                        style={{ left: "-1px", top: "14px", width: "14px", height: "14px", zIndex: 1 }}
                      />
                      <article
                        className="card"
                        style={{
                          borderTop: "1px solid #dbe3ee",
                          borderRight: "1px solid #dbe3ee",
                          borderBottom: "1px solid #dbe3ee",
                          borderLeft: `4px solid ${isActive ? "#198754" : "#6c757d"}`,
                          borderRadius: "0.75rem",
                          boxShadow: "0 2px 7px rgba(15, 23, 42, 0.08)",
                          background: isActive ? "linear-gradient(90deg, #f0fdf4 0%, #ffffff 58%)" : "#ffffff",
                          transition: "transform 180ms ease, box-shadow 180ms ease, border-color 180ms ease",
                        }}
                        onMouseEnter={(event) => {
                          event.currentTarget.style.transform = "translateY(-3px)";
                          event.currentTarget.style.boxShadow = "0 10px 22px rgba(15, 23, 42, 0.13)";
                          event.currentTarget.style.borderTopColor = "#93b4ef";
                          event.currentTarget.style.borderRightColor = "#93b4ef";
                          event.currentTarget.style.borderBottomColor = "#93b4ef";
                        }}
                        onMouseLeave={(event) => {
                          event.currentTarget.style.transform = "translateY(0)";
                          event.currentTarget.style.boxShadow = "0 2px 7px rgba(15, 23, 42, 0.08)";
                          event.currentTarget.style.borderTopColor = "#dbe3ee";
                          event.currentTarget.style.borderRightColor = "#dbe3ee";
                          event.currentTarget.style.borderBottomColor = "#dbe3ee";
                        }}
                      >
                        <div className="card-body p-3">
                          <div className="d-flex flex-wrap justify-content-between align-items-start gap-3">
                            <div className="flex-grow-1">
                              <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                                <h6 className="fw-bold mb-0 fs-6">
                                  {REVISION_LABELS[salary.revision_type] || salary.revision_type || "Salary revision"}
                                </h6>
                                <span className={`badge ${REVISION_BADGES[salary.revision_type] || "bg-secondary"}`}>
                                  {salary.revision_type || "REVISION"}
                                </span>
                                {isActive && (
                                  <span className="badge bg-success d-inline-flex align-items-center gap-1 px-2">
                                    <span
                                      aria-hidden="true"
                                      className="rounded-circle bg-white"
                                      style={{ width: 6, height: 6 }}
                                    />
                                    Active record
                                  </span>
                                )}
                              </div>
                              <div className="text-muted small">
                                {renderDate(salary.effective_from)}
                                <span className="mx-2">to</span>
                                {salary.effective_to ? renderDate(salary.effective_to) : "Present"}
                              </div>
                            </div>
                            <div className="text-end">
                              <div className="small text-muted">Revised gross</div>
                              <div className="h5 fw-bold text-dark mb-0">{formatCurrency(salary.gross)}</div>
                            </div>
                          </div>

                          <div className="row g-3 my-2 align-items-stretch">
                            <div className="col-6 col-md-3">
                              <div className="small text-muted">Previous gross</div>
                              <div className="fw-semibold text-nowrap">{formatCurrency(salary.previous_gross)}</div>
                            </div>
                            <div className="col-6 col-md-3">
                              <div className="small text-muted">Change</div>
                              <div className={`fw-semibold text-nowrap ${difference > 0 ? "text-success" : difference < 0 ? "text-danger" : ""}`}>
                                {formatDifference(difference)}
                              </div>
                            </div>
                            <div className="col-12 col-md-6">
                              <div className="small text-muted">Notes</div>
                              <div className="fw-semibold text-break">{salary.notes || "—"}</div>
                            </div>
                          </div>

                          <div className="border-top pt-2 d-flex flex-wrap gap-3 small">
                            <div>
                              <span className="text-muted">Created by </span>
                              <span className="fw-semibold">{salary.createdBy || "—"}</span>
                              <span className="text-muted"> on {formatDisplayDateTime(salary.created_at)}</span>
                            </div>
                          </div>
                        </div>
                      </article>
                    </section>
                  );
                })}
              </div>
            )}
          </div>

          <div className="modal-footer bg-light border-top px-4">
            <button type="button" className="btn btn-outline-secondary px-4" onClick={close}>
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
