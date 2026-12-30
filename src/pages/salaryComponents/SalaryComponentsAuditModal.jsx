import { useEffect, useState } from "react";
import PropTypes from "prop-types";
import { getSalaryComponentAudit } from "../../services/hr/salaryComponentService";
import { formatDisplayDate, formatDisplayDateTime } from "../../utils/dateFormat";

const CURRENCY_FIELDS = new Set([
  "basic",
  "basic_salary",
  "hra",
  "other_allowances",
  "esi",
  "provident_fund",
  "professional_tax",
  "total_deductions",
  "total_earnings",
  "gross_salary",
  "net_salary",
]);
const DATE_FIELDS = new Set(["effective_from", "effective_to"]);
const FIELD_LABELS = {
  basic: "Basic",
  basic_salary: "Basic Salary",
  hra: "HRA",
  esi: "ESI",
  provident_fund: "PF",
  effective_from: "Effective From",
  effective_to: "Effective To",
};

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

const formatDateTime = (value) => {
  return formatDisplayDateTime(value);
};

const formatField = (field) =>
  FIELD_LABELS[field] ||
  field.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

const formatValue = (field, value) => {
  if (CURRENCY_FIELDS.has(field)) return formatCurrency(value);
  if (DATE_FIELDS.has(field)) return formatDate(value, field);
  return value === null || value === undefined || value === "" ? "—" : String(value);
};

const getErrorMessage = (error) =>
  error?.response?.status === 400
    ? error?.response?.data?.error || "Invalid audit filters."
    : error?.response?.data?.error ||
      error?.response?.data?.message ||
      "Unable to load salary component audit history.";

const AuditComparison = ({ event }) => {
  const fields = Array.isArray(event.changed_fields) ? event.changed_fields : [];
  if (fields.length === 0) return <span className="text-muted">No field comparison available.</span>;

  return (
    <div className="table-responsive">
      <table className="table table-sm table-bordered align-middle mb-0 text-nowrap">
        <thead className="table-light">
          <tr><th>Field</th><th>Old value</th><th>New value</th></tr>
        </thead>
        <tbody>{fields.map((field) => (
          <tr key={field}>
            <td>{formatField(field)}</td>
            <td>{formatValue(field, event.old_values?.[field])}</td>
            <td>{formatValue(field, event.new_values?.[field])}</td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
};

AuditComparison.propTypes = { event: PropTypes.object.isRequired };

const SalaryComponentsAuditModal = ({ employee, close }) => {
  const [action, setAction] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [audit, setAudit] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!employee?.employee_id) return undefined;
    let active = true;
    setLoading(true);
    setError("");

    getSalaryComponentAudit({
      employee_id: employee.employee_id,
      action,
      from_date: fromDate,
      to_date: toDate,
      page,
      limit,
    })
      .then((response) => {
        if (!active) return;
        setAudit(Array.isArray(response.audit) ? response.audit : []);
        setTotal(Number(response.total) || 0);
      })
      .catch((requestError) => {
        if (active) setError(getErrorMessage(requestError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [employee?.employee_id, action, fromDate, toDate, page, limit, attempt]);

  const updateFilter = (setter, value) => {
    setter(value);
    setPage(1);
  };
  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="modal d-block" tabIndex="-1" style={{ background: "rgba(0,0,0,0.5)", zIndex: 11001, padding: "0.5rem" }}>
      <div
        className="modal-dialog modal-dialog-centered modal-dialog-scrollable modal-xl"
        role="dialog"
        aria-modal="true"
        aria-label="Salary component audit history"
        style={{ width: "calc(100vw - 2rem)", maxWidth: "1140px", zIndex: 11001 }}
      >
        <div className="modal-content text-body" style={{ maxHeight: "calc(100vh - 2rem)" }}>
          <div className="modal-header bg-light">
            <div>
              <h5 className="modal-title fw-semibold">Salary component audit history</h5>
              <div className="small text-body mt-1">
                {employee?.employee_name || "—"}{employee?.employee_code ? ` (${employee.employee_code})` : ""}
              </div>
            </div>
            <button type="button" className="btn-close" onClick={close} aria-label="Close" />
          </div>
          <div className="modal-body">
            <p className="small text-muted">
              Created revisions and closed component periods are shown newest first. Audit records cannot be edited or deleted.
            </p>
            <div className="row g-2 align-items-end mb-3">
              <div className="col-md-3">
                <label className="form-label mb-1">Action</label>
                <select className="form-select" value={action} onChange={(event) => updateFilter(setAction, event.target.value)}>
                  <option value="">All</option>
                  <option value="CREATED">Created</option>
                  <option value="PERIOD_CLOSED">Period closed</option>
                </select>
              </div>
              <div className="col-md-3">
                <label className="form-label mb-1">From date</label>
                <input type="date" className="form-control" value={fromDate} max={toDate || undefined} onChange={(event) => updateFilter(setFromDate, event.target.value)} />
              </div>
              <div className="col-md-3">
                <label className="form-label mb-1">To date</label>
                <input type="date" className="form-control" value={toDate} min={fromDate || undefined} onChange={(event) => updateFilter(setToDate, event.target.value)} />
              </div>
              <div className="col-md-3">
                <label className="form-label mb-1">Items per page</label>
                <select className="form-select" value={limit} onChange={(event) => updateFilter(setLimit, Number(event.target.value))}>
                  {[10, 20, 50, 100].map((size) => <option key={size} value={size}>{size}</option>)}
                </select>
              </div>
            </div>

            {loading ? (
              <div className="text-center py-4" role="status">Loading audit history...</div>
            ) : error ? (
              <div className="alert alert-danger" role="alert">
                <div>{error}</div>
                <button type="button" className="btn btn-sm btn-outline-danger mt-2" onClick={() => setAttempt((value) => value + 1)}>Retry</button>
              </div>
            ) : audit.length === 0 ? (
              <div className="text-center text-muted py-4">No salary component audit events found</div>
            ) : (
              <>
                <div className="d-flex flex-column gap-3">
                  {audit.map((event) => (
                    <div className="border rounded" key={event.id}>
                      <div className="p-3 bg-light border-bottom d-flex flex-wrap justify-content-between gap-2">
                        <div>
                          <strong>
                            {event.action === "PERIOD_CLOSED"
                              ? `Previous component period closed by ${event.updated_by || "—"}`
                              : `Salary components generated by ${event.updated_by || "—"}`}
                          </strong>
                          <div className="small text-muted">at {formatDateTime(event.changed_at)}</div>
                        </div>
                        <span className={`badge align-self-start ${event.action === "PERIOD_CLOSED" ? "bg-warning text-dark" : "bg-success"}`}>
                          {event.action === "PERIOD_CLOSED" ? "Period closed" : "Created"}
                        </span>
                      </div>
                      <div className="p-3"><AuditComparison event={event} /></div>
                    </div>
                  ))}
                </div>
                <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mt-3">
                  <span className="text-muted small">Showing {audit.length} of {total} audit events</span>
                  <div>
                    <button type="button" className="btn btn-sm btn-outline-secondary me-2" disabled={page === 1} onClick={() => setPage((value) => value - 1)}>Prev</button>
                    <span className="small me-2">Page {page} of {totalPages}</span>
                    <button type="button" className="btn btn-sm btn-outline-secondary" disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)}>Next</button>
                  </div>
                </div>
              </>
            )}
          </div>
          <div className="modal-footer bg-light">
            <button type="button" className="btn btn-secondary" onClick={close}>Close</button>
          </div>
        </div>
      </div>
    </div>
  );
};

SalaryComponentsAuditModal.propTypes = {
  employee: PropTypes.object.isRequired,
  close: PropTypes.func.isRequired,
};

export default SalaryComponentsAuditModal;
