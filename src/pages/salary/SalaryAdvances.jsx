import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  Autocomplete,
  Box,
  CircularProgress,
  Tab,
  Tabs,
  TextField,
} from "@mui/material";
import "bootstrap/dist/css/bootstrap.min.css";
import { toast } from "react-hot-toast";
import Header from "../../components/Header";
import { getEntityCombo } from "../../services/admin/entityService";
import {
  addEmiTerm,
  addPrincipalRepayment,
  commitAnnualImport,
  commitRepaymentImport,
  createAdvance,
  exportAdvanceFySummary,
  exportAdvances,
  getAdvance,
  getAdvanceFySummary,
  getAdvanceItemHistory,
  getAdvanceMonth,
  getAdvances,
  lockAdvanceMonth,
  previewAdvanceMonth,
  previewAnnualImport,
  previewRepaymentImport,
  setAdvanceMonthItemLock,
  unlockAdvanceMonth,
  updateAdvanceMonthItem,
} from "../../services/hr/advanceService";
import { searchActiveEmployees } from "../../services/hr/employeeService";
import {
  formatDateReferences,
  formatDisplayDate,
  formatDisplayDateTime,
  formatDisplayMonth,
} from "../../utils/dateFormat";
import { AppContext } from "../../context/AppContext";

const decimalPattern = /^\d+(?:\.\d{1,2})?$/;

const formatDate = formatDisplayDate;
const formatDateTime = formatDisplayDateTime;

const payslipBlockMessage = (record) =>
  record?.payslip_blocking_period
    ? `Unlock the employee payslip for ${formatDisplayMonth(record.payslip_blocking_period)} before changing this advance.`
    : "";

const getSkippedResults = (response) => {
  const skipped = Array.isArray(response?.skipped) ? response.skipped : [];
  const results = Array.isArray(response?.results)
    ? response.results.filter((result) => result?.status === "skipped")
    : [];
  return [...skipped, ...results].filter(
    (result, index, all) =>
      all.findIndex(
        (candidate) =>
          String(candidate?.advance_id) === String(result?.advance_id) &&
          String(candidate?.employee_id) === String(result?.employee_id)
      ) === index
  );
};

const currency = (value) => {
  if (value === null || value === undefined || value === "") return "—";
  const [whole, fraction = ""] = String(value).split(".");
  const normalizedWhole = whole.replace(/^-/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const negative = String(value).startsWith("-");
  return `${negative ? "-" : ""}₹${normalizedWhole}.${(fraction + "00").slice(0, 2)}`;
};

const getEmployeeName = (...records) => {
  for (const record of records) {
    if (!record) continue;
    const name =
      record.employee_name ||
      record.display_name ||
      [record.first_name || record.f_name, record.last_name || record.l_name]
        .filter(Boolean)
        .join(" ");
    if (name) return name;
  }
  return "—";
};

const getNewEmployeeCode = (...records) =>
  records.find((record) => record?.emp_code || record?.new_emp_code)?.emp_code ||
  records.find((record) => record?.new_emp_code)?.new_emp_code ||
  "—";

const getOldEmployeeCode = (...records) =>
  records.find((record) => record?.old_emp_code || record?.old_employee_code)?.old_emp_code ||
  records.find((record) => record?.old_employee_code)?.old_employee_code ||
  "—";

const getErrorMessage = (error, fallback) => {
  if (error?.response?.status === 500) return "The server encountered an unexpected error.";
  return formatDateReferences(
    error?.response?.data?.error || error?.response?.data?.message || fallback
  );
};

const getMonthErrorMessage = (error) =>
  error?.code === "MONTH_REFRESH_REQUIRED"
    ? "The action may have succeeded, but the month could not be refreshed. Close this dialog and reload the month before retrying."
    : typeof error?.response?.data?.error === "string" && error.response.data.error.trim()
      ? formatDateReferences(error.response.data.error)
      : "The advance request could not be completed. Please try again.";

const triggerDownload = ({ blob, filename }) => {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
  }
};

const statusBadge = (status) => {
  const normalized = String(status || "").toUpperCase();
  return normalized === "LOCKED"
    ? "badge bg-secondary"
    : normalized === "OPEN"
      ? "badge bg-success"
      : "badge bg-light text-dark border";
};

const fyLabel = (year) => `${year}-${String(Number(year) + 1).slice(-2)}`;

const getEmployeeOptionName = (employee) =>
  employee?.display_name ||
  [employee?.first_name, employee?.last_name].filter(Boolean).join(" ") ||
  "Unnamed employee";

const getEmployeeOptionLabel = (employee) =>
  `${getEmployeeOptionName(employee)} (${employee?.emp_code || "No code"})`;

const Modal = ({ title, subtitle, onClose, children, size = "" }) => (
  <div
    className="modal d-block"
    tabIndex="-1"
    data-testid="advance-modal-backdrop"
    style={{ background: "rgba(0,0,0,0.5)", zIndex: 11001, padding: "0.5rem" }}
  >
    <div
      className={`modal-dialog modal-dialog-centered modal-dialog-scrollable ${size}`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-testid="advance-modal-dialog"
      style={{
        width: "calc(100vw - 2rem)",
        zIndex: 11001,
        maxWidth: size.includes("modal-xl")
          ? "1140px"
          : size.includes("modal-lg")
            ? "800px"
            : "500px",
      }}
    >
      <div
        className="modal-content text-body"
        data-testid="advance-modal-content"
        style={{ maxHeight: "calc(100vh - 2rem)" }}
      >
        <div className="modal-header bg-light">
          <div>
            <h5 className="modal-title fw-semibold">{title}</h5>
            {subtitle && <div className="small text-body mt-1">{subtitle}</div>}
          </div>
          <button type="button" className="btn-close" onClick={onClose} />
        </div>
        {children}
      </div>
    </div>
  </div>
);

const CreateAdvanceModal = ({ onClose, onSubmit }) => {
  const [form, setForm] = useState({
    employee_id: "",
    advance_date: new Date().toISOString().slice(0, 10),
    original_principal: "",
    monthly_emi: "",
    effective_from_period: "",
    advance_ref: "",
    reason: "",
    notes: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [employeeSearch, setEmployeeSearch] = useState("");
  const [employeeOptions, setEmployeeOptions] = useState([]);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [employeeLoading, setEmployeeLoading] = useState(false);
  const [employeeError, setEmployeeError] = useState("");
  const [employeeHasMore, setEmployeeHasMore] = useState(false);
  const employeeSearchRequestRef = useRef(0);

  const setField = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  useEffect(() => {
    const searchTerm = employeeSearch.trim();
    if (searchTerm.length < 2) {
      setEmployeeOptions([]);
      setEmployeeHasMore(false);
      setEmployeeError("");
      setEmployeeLoading(false);
      return undefined;
    }

    const requestId = ++employeeSearchRequestRef.current;
    let active = true;
    setEmployeeOptions([]);
    setEmployeeHasMore(false);
    setEmployeeError("");
    setEmployeeLoading(true);

    const timerId = window.setTimeout(async () => {
      try {
        const response = await searchActiveEmployees(searchTerm);
        if (!active || requestId !== employeeSearchRequestRef.current) return;
        setEmployeeOptions(Array.isArray(response?.employees) ? response.employees : []);
        setEmployeeHasMore(Boolean(response?.has_more));
      } catch (error) {
        if (!active || requestId !== employeeSearchRequestRef.current) return;
        setEmployeeOptions([]);
        setEmployeeError(
          getErrorMessage(error, "Unable to search employees. Please try again.")
        );
      } finally {
        if (active && requestId === employeeSearchRequestRef.current) {
          setEmployeeLoading(false);
        }
      }
    }, 300);

    return () => {
      active = false;
      window.clearTimeout(timerId);
    };
  }, [employeeSearch]);

  const autocompleteOptions =
    selectedEmployee &&
    !employeeOptions.some(
      (option) => String(option.id) === String(selectedEmployee.id)
    )
      ? [selectedEmployee, ...employeeOptions]
      : employeeOptions;

  const submit = async (event) => {
    event.preventDefault();
    if (!form.employee_id) return toast.error("Select an employee.");
    if (!decimalPattern.test(form.original_principal) || Number(form.original_principal) <= 0)
      return toast.error("Principal must be a positive amount.");
    if (!decimalPattern.test(form.monthly_emi) || Number(form.monthly_emi) <= 0)
      return toast.error("Monthly EMI must be a positive amount.");
    if (!/^\d{4}-\d{2}-01$/.test(form.effective_from_period))
      return toast.error("First EMI payroll period must be the first day of a month.");
    if (form.effective_from_period < form.advance_date.slice(0, 7) + "-01")
      return toast.error("The first EMI period cannot precede the advance month.");

    setSubmitting(true);
    try {
      await onSubmit({
        employee_id: Number(form.employee_id),
        advance_date: form.advance_date,
        original_principal: form.original_principal,
        monthly_emi: form.monthly_emi,
        effective_from_period: form.effective_from_period,
        ...(form.advance_ref.trim() ? { advance_ref: form.advance_ref.trim() } : {}),
        ...(form.reason.trim() ? { reason: form.reason.trim() } : {}),
        ...(form.notes.trim() ? { notes: form.notes.trim() } : {}),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal title="Create Salary Advance" onClose={onClose} size="modal-lg">
      <form onSubmit={submit}>
        <div className="modal-body">
          <div className="mb-3">
            <Autocomplete
              fullWidth
              sx={{ width: "100%" }}
              options={autocompleteOptions}
              value={selectedEmployee}
              inputValue={employeeSearch}
              loading={employeeLoading}
              filterOptions={() => employeeOptions}
              getOptionLabel={getEmployeeOptionLabel}
              isOptionEqualToValue={(option, value) =>
                String(option.id) === String(value.id)
              }
              noOptionsText={
                employeeError
                  ? "Unable to load employees."
                  : employeeSearch.trim().length < 2
                    ? "Enter at least 2 characters to search."
                    : "No active employees found."
              }
              loadingText="Searching employees..."
              componentsProps={{
                paper: {
                  sx: {
                    backgroundColor: "#fff",
                    color: "#212529",
                    border: "1px solid rgba(0, 0, 0, 0.15)",
                    boxShadow: "0 0.5rem 1rem rgba(0, 0, 0, 0.15)",
                    "& .MuiAutocomplete-listbox": { padding: "0.25rem 0" },
                    "& .MuiAutocomplete-option": {
                      minHeight: "auto",
                      alignItems: "flex-start",
                      padding: "0.65rem 1rem",
                      color: "#212529",
                      "&[aria-selected='true'], &.Mui-focused": {
                        backgroundColor: "#f1f3f5",
                      },
                    },
                    "& .employee-option-name": {
                      color: "#212529",
                      fontSize: "0.9375rem",
                      lineHeight: 1.35,
                      marginBottom: "0.125rem",
                    },
                    "& .employee-option-meta": {
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "center",
                      gap: "0.25rem 0.5rem",
                      color: "#495057",
                      fontSize: "0.875rem",
                      lineHeight: 1.4,
                    },
                    "& .employee-option-code": {
                      color: "#084298",
                      backgroundColor: "#e7f1ff",
                      borderRadius: "0.25rem",
                      fontWeight: 600,
                      padding: "0.0625rem 0.3125rem",
                    },
                  },
                },
                popper: { sx: { zIndex: 11002 } },
              }}
              onInputChange={(_, value, reason) => {
                if (reason === "input" || reason === "clear") {
                  setEmployeeSearch(value);
                }
              }}
              onChange={(_, employee) => {
                setSelectedEmployee(employee);
                setField("employee_id", employee ? String(employee.id) : "");
                setEmployeeSearch(employee ? getEmployeeOptionLabel(employee) : "");
              }}
              renderOption={(props, employee) => (
                <li {...props} key={employee.id}>
                  <div>
                    <div className="fw-semibold employee-option-name">
                      {getEmployeeOptionName(employee)}
                    </div>
                    <div className="employee-option-meta">
                      <span className="employee-option-code">
                        Code: {employee.emp_code || "No current code"}
                      </span>
                      {employee.old_emp_code && (
                        <span>Old code: {employee.old_emp_code}</span>
                      )}
                      {employee.entity_name && (
                        <span>Entity: {employee.entity_name}</span>
                      )}
                    </div>
                  </div>
                </li>
              )}
              renderInput={(params) => (
                <TextField
                  {...params}
                  fullWidth
                  label="Employee"
                  placeholder="Search by employee name or code"
                  required
                  sx={{
                    "& .MuiInputLabel-root": { color: "#495057" },
                    "& .MuiInputLabel-root.Mui-focused": { color: "#0d6efd" },
                    "& .MuiInputLabel-root.Mui-error": { color: "#dc3545" },
                    "& .MuiInputBase-input": { color: "#212529" },
                    "& .MuiOutlinedInput-root": {
                      backgroundColor: "#fff",
                      "& .MuiOutlinedInput-notchedOutline": {
                        borderColor: "#ced4da",
                      },
                      "&:hover .MuiOutlinedInput-notchedOutline": {
                        borderColor: "#86b7fe",
                      },
                      "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
                        borderColor: "#0d6efd",
                      },
                      "&.Mui-error .MuiOutlinedInput-notchedOutline": {
                        borderColor: "#dc3545",
                      },
                    },
                    "& .MuiFormHelperText-root": { color: "#6c757d" },
                    "& .MuiFormHelperText-root.Mui-error": { color: "#dc3545" },
                    "& .MuiSvgIcon-root": { color: "#6c757d" },
                  }}
                  error={Boolean(employeeError)}
                  helperText={
                    employeeError ||
                    (employeeHasMore
                      ? "More matches exist; refine your search to see specific results."
                      : selectedEmployee &&
                          employeeSearch !== getEmployeeOptionLabel(selectedEmployee)
                        ? `Selected: ${getEmployeeOptionLabel(selectedEmployee)}`
                        : "Search by employee name or code. Enter at least 2 characters.")
                  }
                  InputProps={{
                    ...params.InputProps,
                    endAdornment: (
                      <>
                        {employeeLoading && (
                          <CircularProgress color="inherit" size={20} />
                        )}
                        {params.InputProps.endAdornment}
                      </>
                    ),
                  }}
                />
              )}
            />
          </div>
          <div className="row">
            <div className="col-md-6 mb-3">
              <label htmlFor="advance-date" className="form-label">Advance Date</label>
              <input id="advance-date" type="date" className="form-control" value={form.advance_date} onChange={(e) => setField("advance_date", e.target.value)} required />
            </div>
            <div className="col-md-6 mb-3">
              <label htmlFor="advance-original-principal" className="form-label">Original Principal</label>
              <input id="advance-original-principal" type="number" step="0.01" min="0.01" className="form-control" value={form.original_principal} onChange={(e) => setField("original_principal", e.target.value)} required />
            </div>
            <div className="col-md-6 mb-3">
              <label htmlFor="advance-monthly-emi" className="form-label">Initial Monthly EMI</label>
              <input id="advance-monthly-emi" type="number" step="0.01" min="0.01" className="form-control" value={form.monthly_emi} onChange={(e) => setField("monthly_emi", e.target.value)} required />
            </div>
            <div className="col-md-6 mb-3">
              <label htmlFor="advance-first-emi-period" className="form-label">First EMI Payroll Period</label>
              <input
                id="advance-first-emi-period"
                type="month"
                className="form-control"
                value={form.effective_from_period.slice(0, 7)}
                min={form.advance_date.slice(0, 7)}
                onChange={(e) =>
                  setField(
                    "effective_from_period",
                    e.target.value ? `${e.target.value}-01` : ""
                  )
                }
                required
              />
              <div className="form-text">The payroll period is the first day of the selected month.</div>
            </div>
          </div>
          <div className="mb-3">
            <label htmlFor="advance-reference" className="form-label">Advance Reference <span className="text-muted">(optional)</span></label>
            <input id="advance-reference" type="text" className="form-control" value={form.advance_ref} onChange={(e) => setField("advance_ref", e.target.value)} placeholder="Leave blank to auto-generate" />
          </div>
          <div className="mb-3">
            <label htmlFor="advance-reason" className="form-label">Reason <span className="text-muted">(optional)</span></label>
            <input id="advance-reason" type="text" className="form-control" value={form.reason} onChange={(e) => setField("reason", e.target.value)} />
          </div>
          <div className="mb-3">
            <label htmlFor="advance-notes" className="form-label">Notes</label>
            <textarea id="advance-notes" className="form-control" rows="3" value={form.notes} onChange={(e) => setField("notes", e.target.value)} />
          </div>
        </div>
        <div className="modal-footer bg-light">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>{submitting ? "Creating..." : "Create Advance"}</button>
        </div>
      </form>
    </Modal>
  );
};

const AdvanceDetailsModal = ({ advance, employee, loading, onClose, onRefresh, onEmi, onRepayment }) => {
  const { can } = useContext(AppContext);
  const [emiOpen, setEmiOpen] = useState(false);
  const [repaymentOpen, setRepaymentOpen] = useState(false);
  if (!advance) return null;

  return (
    <>
      <Modal title={`Advance ${advance.advance_ref || advance.id}`} onClose={onClose} size="modal-xl">
        {loading ? (
          <div className="modal-body text-center py-5" role="status">
            <div className="spinner-border text-primary" aria-label="Loading advance details" />
            <div className="mt-2">Loading advance details...</div>
          </div>
        ) : (
          <div className="modal-body">
          <div className="row g-3 mb-4">
            {[
              ["Employee", getEmployeeName(advance, employee)],
              ["Old Employee Code", getOldEmployeeCode(advance, employee)],
              ["New Employee Code", getNewEmployeeCode(advance, employee)],
            ].map(([label, value]) => (
              <div className="col-md-4" key={label}>
                <div className="border rounded p-3 h-100 bg-light">
                  <div className="text-muted small">{label}</div>
                  <div className="fw-semibold">{value}</div>
                </div>
              </div>
            ))}
          </div>
          <div className="row g-3 mb-4">
            {[
              ["Principal", currency(advance.original_principal)],
              ["Advance Date", formatDate(advance.advance_date)],
              ["Current Balance", currency(advance.current_balance)],
              ["Status", advance.status || "—"],
            ].map(([label, value]) => (
              <div className="col-md-3" key={label}>
                <div className="border rounded p-3 h-100 bg-light">
                  <div className="text-muted small">{label}</div>
                  <div className="fw-semibold">{value}</div>
                </div>
              </div>
            ))}
          </div>
          {advance.notes && <p><strong>Notes:</strong> {advance.notes}</p>}
          <div className="d-flex justify-content-end gap-2 mb-3">
            {can("advance.prepare") && <button className="btn btn-outline-primary btn-sm" onClick={() => setEmiOpen(true)}>Change Future EMI</button>}
            {can("advance.prepare") && <button className="btn btn-outline-primary btn-sm" onClick={() => setRepaymentOpen(true)}>Record Principal Repayment</button>}
          </div>
          <h6 className="border-bottom pb-2">EMI Terms</h6>
          <div className="table-responsive mb-4">
            <table className="table table-sm table-bordered">
              <thead className="table-light"><tr><th>Monthly EMI</th><th>Effective From</th><th>Effective To</th><th>Reason</th></tr></thead>
              <tbody>{(advance.emi_terms || []).length ? advance.emi_terms.map((term) => (
                <tr key={term.id}><td>{currency(term.monthly_emi)}</td><td>{formatDisplayMonth(term.effective_from_period)}</td><td>{formatDisplayMonth(term.effective_to_period)}</td><td>{term.reason || "—"}</td></tr>
              )) : <tr><td colSpan="4" className="text-center text-muted">No EMI terms</td></tr>}</tbody>
            </table>
          </div>
          <h6 className="border-bottom pb-2">Principal Repayments</h6>
          <div className="table-responsive mb-4">
            <table className="table table-sm table-bordered">
              <thead className="table-light"><tr><th>Date</th><th>Amount</th><th>Reason</th><th>Applied Period</th></tr></thead>
              <tbody>{(advance.principal_repayments || []).length ? advance.principal_repayments.map((row, index) => (
                <tr key={row.id || index}><td>{formatDate(row.repayment_date)}</td><td>{currency(row.amount)}</td><td>{row.reason}</td><td>{formatDisplayMonth(row.applied_period)}</td></tr>
              )) : <tr><td colSpan="4" className="text-center text-muted">No principal repayments</td></tr>}</tbody>
            </table>
          </div>
          <h6 className="border-bottom pb-2">Monthly History</h6>
          <div className="table-responsive">
            <table className="table table-sm table-bordered">
              <thead className="table-light"><tr><th>Period</th><th>Status</th><th>EMI</th><th>Deduction</th><th>Action</th><th>Reason</th><th>Correction</th><th>Payslip guard</th></tr></thead>
              <tbody>{(advance.monthly_history || []).length ? advance.monthly_history.map((row, index) => (
                <tr key={row.id || index}>
                  <td>{formatDisplayMonth(row.payroll_period)}</td><td><span className={statusBadge(row.status)}>{row.status}</span></td>
                  <td>{currency(row.emi_amount)}</td><td>{currency(row.deduction_amount)}</td><td>{row.action}</td>
                  <td>{row.reason || row.correction_reason || "—"}</td><td>{currency(row.correction_amount)}</td>
                  <td className={payslipBlockMessage(row) ? "text-warning-emphasis" : "text-muted"}>
                    {payslipBlockMessage(row) || "Not blocked"}
                  </td>
                </tr>
              )) : <tr><td colSpan="8" className="text-center text-muted">No monthly history</td></tr>}</tbody>
            </table>
          </div>
          </div>
        )}
        <div className="modal-footer bg-light"><button className="btn btn-secondary" onClick={onClose}>Close</button></div>
      </Modal>
      {emiOpen && <EmiModal advance={advance} onClose={() => setEmiOpen(false)} onSubmit={async (payload) => { await onEmi(payload); setEmiOpen(false); onRefresh(); }} />}
      {repaymentOpen && <RepaymentModal advance={advance} onClose={() => setRepaymentOpen(false)} onSubmit={async (payload) => { await onRepayment(payload); setRepaymentOpen(false); onRefresh(); }} />}
    </>
  );
};

const EmiModal = ({ advance, onClose, onSubmit }) => {
  const [monthlyEmi, setMonthlyEmi] = useState("");
  const [period, setPeriod] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const submit = async (event) => {
    event.preventDefault();
    if (!decimalPattern.test(monthlyEmi) || Number(monthlyEmi) <= 0)
      return toast.error("Monthly EMI must be a positive amount.");
    if (!/^\d{4}-\d{2}-01$/.test(period))
      return toast.error("Effective-from period must be the first day of a month.");
    setSubmitting(true);
    try {
      await onSubmit({ monthly_emi: monthlyEmi, effective_from_period: period, reason: reason.trim() });
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to save EMI term"));
    } finally {
      setSubmitting(false);
    }
  };
  return (
    <Modal title="Change Future EMI" onClose={onClose}>
      <form onSubmit={submit}>
        <div className="modal-body">
          <div className="mb-3"><label className="form-label">Monthly EMI</label><input type="number" step="0.01" min="0.01" className="form-control" value={monthlyEmi} onChange={(e) => setMonthlyEmi(e.target.value)} required /></div>
          <div className="mb-3"><label className="form-label">Effective From Period</label><input type="date" className="form-control" value={period} onChange={(e) => setPeriod(e.target.value)} required /></div>
          <div className="mb-3"><label className="form-label">Reason</label><textarea className="form-control" rows="3" value={reason} onChange={(e) => setReason(e.target.value)} /></div>
        </div>
        <div className="modal-footer bg-light"><button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>Cancel</button><button type="submit" className="btn btn-primary" disabled={submitting}>{submitting ? "Saving..." : "Save EMI Term"}</button></div>
      </form>
    </Modal>
  );
};

const RepaymentModal = ({ advance, onClose, onSubmit }) => {
  const [date, setDate] = useState("");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const submit = async (event) => {
    event.preventDefault();
    if (!date) return toast.error("Repayment date is required.");
    if (!decimalPattern.test(amount) || Number(amount) <= 0) return toast.error("Repayment amount must be positive.");
    if (!reason.trim()) return toast.error("Repayment reason is required.");
    setSubmitting(true);
    try {
      await onSubmit({ repayment_date: date, amount, reason: reason.trim() });
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to save principal repayment"));
    } finally {
      setSubmitting(false);
    }
  };
  return (
    <Modal title="Record Principal Repayment" onClose={onClose}>
      <form onSubmit={submit}>
        <div className="modal-body">
          <div className="alert alert-light border">Current outstanding balance: <strong>{currency(advance.current_balance)}</strong></div>
          <div className="mb-3"><label className="form-label">Repayment Date</label><input type="date" className="form-control" value={date} onChange={(e) => setDate(e.target.value)} required /></div>
          <div className="mb-3"><label className="form-label">Amount</label><input type="number" step="0.01" min="0.01" className="form-control" value={amount} onChange={(e) => setAmount(e.target.value)} required /></div>
          <div className="mb-3"><label className="form-label">Reason</label><textarea className="form-control" rows="3" value={reason} onChange={(e) => setReason(e.target.value)} required /></div>
        </div>
        <div className="modal-footer bg-light"><button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>Cancel</button><button type="submit" className="btn btn-primary" disabled={submitting}>{submitting ? "Saving..." : "Record Repayment"}</button></div>
      </form>
    </Modal>
  );
};

const AdvanceItemHistoryModal = ({ period, item, onClose }) => {
  const [historyData, setHistoryData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    getAdvanceItemHistory(period, item.advance_id)
      .then((response) => {
        if (!response?.data || !Array.isArray(response.data.history)) {
          throw new Error("Invalid lock history response.");
        }
        if (active) setHistoryData(response.data);
      })
      .catch((requestError) => {
        if (active) setError(getMonthErrorMessage(requestError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [period, item.advance_id, attempt]);

  const employeeName = getEmployeeName(historyData, item);
  const employeeCode = historyData?.employee_code || item.emp_code;
  const reference = historyData?.advance_ref || item.advance_ref || `Advance ${item.advance_id}`;
  const subtitle = `${employeeName}${employeeCode ? ` (${employeeCode})` : ""} · ${reference} · ${formatDisplayMonth(period)}`;

  return (
    <Modal title="Advance lock history" subtitle={subtitle} onClose={onClose} size="modal-lg">
      <div className="modal-body text-body">
        <p className="small text-muted">
          Only lock and unlock events are shown. Migrated events may use creation details and are not independently verified original lock details.
        </p>
        {loading ? (
          <div className="text-center py-4" role="status">Loading lock history...</div>
        ) : error ? (
          <div className="alert alert-danger" role="alert">
            <div>{error}</div>
            <button type="button" className="btn btn-sm btn-outline-danger mt-2" onClick={() => setAttempt((value) => value + 1)}>Retry</button>
          </div>
        ) : historyData?.history.length ? (
          <div className="table-responsive">
            <table className="table table-bordered table-hover align-middle">
              <thead className="table-light"><tr><th>Action</th><th>Status change</th><th>Actor</th><th>Date / time</th><th>Reason</th></tr></thead>
              <tbody>
                {historyData.history.map((entry) => (
                  <tr key={entry.audit_id}>
                    <td>{entry.action || "—"}</td>
                    <td>{entry.old_status || "—"} → {entry.new_status || "—"}</td>
                    <td>{entry.actor_name || (entry.actor_id != null && String(entry.actor_id).trim() ? entry.actor_id : "—")}</td>
                    <td>{formatDateTime(entry.occurred_at)}</td>
                    <td style={{ overflowWrap: "anywhere" }}>{entry.reason?.trim() || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-center text-muted py-4">No lock history available</div>
        )}
      </div>
      <div className="modal-footer bg-light">
        <button type="button" className="btn btn-secondary" onClick={onClose}>Close</button>
      </div>
    </Modal>
  );
};

const MonthReview = () => {
  const { can } = useContext(AppContext);
  const [period, setPeriod] = useState(`${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}-01`);
  const [month, setMonth] = useState(null);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(null);
  const [action, setAction] = useState("DEDUCT");
  const [deduction, setDeduction] = useState("");
  const [reason, setReason] = useState("");
  const [correction, setCorrection] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [unlockReason, setUnlockReason] = useState("");
  const [monthLockOpen, setMonthLockOpen] = useState(false);
  const [monthUnlockOpen, setMonthUnlockOpen] = useState(false);
  const [itemLockTarget, setItemLockTarget] = useState(null);
  const [itemUnlockReason, setItemUnlockReason] = useState("");
  const [lockError, setLockError] = useState("");
  const [refreshRequired, setRefreshRequired] = useState(false);
  const [historyTarget, setHistoryTarget] = useState(null);
  const [operationSkipped, setOperationSkipped] = useState([]);
  const loadRequestRef = useRef(0);

  const applyLockResponse = async (response) => {
    let updatedMonth = response?.data;
    if (!updatedMonth || !Array.isArray(updatedMonth.items)) {
      try {
        const refreshed = await getAdvanceMonth(period);
        updatedMonth = refreshed?.data;
        if (!updatedMonth || !Array.isArray(updatedMonth.items)) {
          throw new Error("The refreshed advance month was not returned.");
        }
      } catch (error) {
        setRefreshRequired(true);
        const refreshError = new Error("The advance month needs to be reloaded.");
        refreshError.code = "MONTH_REFRESH_REQUIRED";
        throw refreshError;
      }
    }
    setMonth(updatedMonth);
    setRefreshRequired(false);
  };

  const load = useCallback(async (allowNotFound = true) => {
    if (!/^\d{4}-\d{2}-01$/.test(period)) return toast.error("Select a valid payroll period.");
    const requestId = ++loadRequestRef.current;
    setLoading(true);
    try {
      const response = await getAdvanceMonth(period);
      if (requestId === loadRequestRef.current) {
        setMonth(response.data || null);
        setRefreshRequired(false);
      }
    } catch (error) {
      if (requestId === loadRequestRef.current) {
        if (allowNotFound && error?.response?.status === 404) setMonth(null);
        else toast.error(getMonthErrorMessage(error));
      }
    } finally {
      if (requestId === loadRequestRef.current) setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    load();
    return () => { loadRequestRef.current += 1; };
  }, [load]);

  useEffect(() => {
    const refreshAfterPayslipUnlock = () => {
      load(false);
    };
    window.addEventListener("payslips-unlocked", refreshAfterPayslipUnlock);
    return () => window.removeEventListener("payslips-unlocked", refreshAfterPayslipUnlock);
  }, [load]);

  const preview = async () => {
    setLoading(true);
    try {
      const response = await previewAdvanceMonth(period);
      setMonth(response.data || null);
      setOperationSkipped(getSkippedResults(response));
      toast.success(response.message || "Advance month preview is ready.");
    } catch (error) {
      toast.error(getMonthErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  const openEdit = (item) => {
    setEditing(item);
    setAction(item.action || "DEDUCT");
    setDeduction(item.deduction_amount || item.emi_amount || "");
    setReason(item.reason || "");
    setCorrection(item.correction_amount || "");
  };

  const saveItem = async (event) => {
    event.preventDefault();
    if (["SKIPPED", "WAIVED"].includes(action) && !reason.trim()) return toast.error("A reason is required.");
    if (action === "CORRECTION" && (!decimalPattern.test(correction.replace("-", "")) || correction === "0.00" || correction === "0")) return toast.error("Enter a non-zero signed correction amount.");
    if (action === "CORRECTION" && !reason.trim()) return toast.error("A correction reason is required.");
    if (action === "DEDUCT" && correction && !reason.trim()) return toast.error("A correction reason is required when attaching a correction.");

    setSubmitting(true);
    try {
      const payload = { advance_id: editing.advance_id, action };
      if (action === "DEDUCT") {
        payload.deduction_amount = deduction;
        if (correction) {
          payload.correction_amount = correction;
          payload.correction_reason = reason.trim();
        }
      } else if (action === "SKIPPED" || action === "WAIVED") {
        payload.reason = reason.trim();
      } else {
        payload.correction_amount = correction;
        payload.correction_reason = reason.trim();
      }
      const response = await updateAdvanceMonthItem(period, payload);
      setMonth(response.data || month);
      setEditing(null);
      toast.success(response.message || "Month item updated.");
    } catch (error) {
      toast.error(getMonthErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  const confirmLock = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setLockError("");
    try {
      const response = await lockAdvanceMonth(period);
      await applyLockResponse(response);
      setOperationSkipped(getSkippedResults(response));
      setMonthLockOpen(false);
      toast.success(response.message || "Advance month is locked.");
    } catch (error) {
      setLockError(getMonthErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  const confirmUnlock = async (event) => {
    event.preventDefault();
    if (!unlockReason.trim()) return toast.error("A reason is required to unlock the month.");
    setSubmitting(true);
    setLockError("");
    try {
      const response = await unlockAdvanceMonth(period, unlockReason.trim());
      await applyLockResponse(response);
      setOperationSkipped(getSkippedResults(response));
      setUnlockReason("");
      setMonthUnlockOpen(false);
      toast.success(response.message || "Advance month is unlocked.");
    } catch (error) {
      setLockError(getMonthErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  const saveItemLock = async (event) => {
    event.preventDefault();
    if (!itemLockTarget) return;
    if (itemLockTarget.action === "unlock" && !itemUnlockReason.trim()) {
      return toast.error("A reason is required to unlock this advance record.");
    }
    setSubmitting(true);
    setLockError("");
    try {
      const response = await setAdvanceMonthItemLock(
        period,
        itemLockTarget.advance_id,
        itemLockTarget.action,
        itemUnlockReason.trim()
      );
      await applyLockResponse(response);
      setItemLockTarget(null);
      setItemUnlockReason("");
      toast.success(response.message || `Advance record ${itemLockTarget.action}ed.`);
    } catch (error) {
      setLockError(getMonthErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  const items = useMemo(() => month?.items || [], [month]);
  const itemLockStatus = (item) => item.item_lock_status ?? item.status;
  const lockedItemCount = items.filter((item) => itemLockStatus(item) === "LOCKED").length;
  const openItemCount = items.filter((item) => itemLockStatus(item) === "OPEN").length;
  const isLiveMonth = month?.source_type === "LIVE";
  const isItemBlocked = (item) => Boolean(item.payslip_blocking_period);
  const totals = useMemo(() => items.reduce((sum, item) => {
    const deduction = Number(item.deduction_amount || 0);
    const correction = Number(item.correction_amount || 0);
    return { deduction: sum.deduction + deduction, correction: sum.correction + correction };
  }, { deduction: 0, correction: 0 }), [items]);

  return (
    <>
      <div className="d-flex align-items-end gap-2 mb-3 flex-wrap">
        <div><label className="form-label text-body" htmlFor="advance-payroll-period">Payroll Period</label><input id="advance-payroll-period" type="month" className="form-control" value={period.slice(0, 7)} disabled={loading || submitting} onChange={(e) => { setMonth(null); setRefreshRequired(false); setOperationSkipped([]); setPeriod(e.target.value ? `${e.target.value}-01` : ""); }} /></div>
        <button className="btn btn-outline-primary" onClick={() => load(false)} disabled={loading || submitting}>Load Month</button>
        {can("advance.prepare") && <button className="btn btn-primary" onClick={preview} disabled={loading || submitting || refreshRequired || month?.source_type === "HISTORICAL_IMPORT"}>Create / Refresh Preview</button>}
      </div>
      {refreshRequired && <div className="alert alert-warning">The month may have changed. Reload it before making further changes.</div>}
      {operationSkipped.length > 0 && (
        <div className="alert alert-warning" role="status">
          <strong>{operationSkipped.length} advance record{operationSkipped.length === 1 ? "" : "s"} skipped.</strong>
          <ul className="mb-0 mt-2">
            {operationSkipped.map((result, index) => (
              <li key={`${result.advance_id || "advance"}-${result.employee_id || "employee"}-${index}`}>
                Advance {result.advance_ref || result.advance_id || "—"}
                {result.emp_code ? ` (${result.emp_code})` : result.employee_id ? ` — Employee ${result.employee_id}` : ""}:{" "}
                {formatDateReferences(result.reason) || "The advance record could not be changed."}
              </li>
            ))}
          </ul>
        </div>
      )}
      {month?.status === "LOCKED" && isLiveMonth && <div className="alert alert-secondary"><strong>Month locked.</strong> Individual open records can still be edited and locked again. Reopening or relocking records does not rewrite generated payslips.</div>}
      {!month && !loading && <div className="text-center text-muted py-4">No month preview loaded for {formatDisplayMonth(period)}. Create a preview to schedule deductions.</div>}
      {loading && <div className="text-center py-4"><div className="spinner-border text-primary" /></div>}
      {month && !loading && (
        <>
          <div className="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
            <div className="text-body"><strong>{formatDisplayMonth(month.payroll_period)}</strong> <span className="ms-2">Month:</span> <span className={statusBadge(month.status)}>{month.status}</span> <span className="badge bg-light text-dark border ms-1">{month.source_type}</span> <span className="ms-2">Records locked: {lockedItemCount} of {items.length}</span></div>
            <div className="d-flex flex-wrap gap-2">
            {can("advance.lock") && isLiveMonth && (month.status !== "LOCKED" || openItemCount > 0) && (
              <button className="btn btn-success" onClick={() => { setLockError(""); setMonthLockOpen(true); }} disabled={submitting || refreshRequired}>
                {month.status === "LOCKED" ? "Lock Open Records" : "Lock Month"}
              </button>
            )}
            {can("advance.lock") && isLiveMonth && (month.status === "LOCKED" || lockedItemCount > 0) && (
              <button
                className="btn btn-warning"
                onClick={() => { setLockError(""); setUnlockReason(""); setMonthUnlockOpen(true); }}
                disabled={submitting || refreshRequired}
              >
                Unlock Month
              </button>
            )}
            </div>
          </div>
          {month.source_type === "HISTORICAL_IMPORT" && <div className="alert alert-warning">Historical imported period. Payroll editing and locking controls are disabled.</div>}
          <div className="table-responsive">
            <table className="table table-bordered align-middle">
              <thead className="table-light"><tr><th>Employee</th><th>Advance</th><th>EMI</th><th>Deduction</th><th>Action</th><th>Correction</th><th>Balance</th><th>Lock status</th><th>Actions</th></tr></thead>
              <tbody>{items.length ? items.map((item) => (
                <tr key={item.id || `${item.advance_id}-${item.employee_id}`}>
                  <td>{item.emp_code}<br /><span className="text-muted">{item.first_name} {item.last_name}</span></td>
                  <td>{item.advance_ref}</td><td>{currency(item.emi_amount)}</td><td>{currency(item.deduction_amount)}</td>
                  <td>{item.action}{item.action === "CORRECTION" && Number(item.correction_amount) < 0 ? " (refund)" : ""}</td>
                  <td>{currency(item.correction_amount)}<div className="small text-muted">{item.correction_reason || ""}</div></td>
                  <td>{currency(item.balance_as_of_period)}</td>
                  <td><span className={`badge ${itemLockStatus(item) === "LOCKED" ? "bg-warning text-dark" : itemLockStatus(item) === "OPEN" ? "bg-success" : "bg-secondary"}`}>{itemLockStatus(item) || "UNKNOWN"}</span>
                    {isLiveMonth && (itemLockStatus(item) !== "LOCKED" || month.status !== "LOCKED") && <div className="small text-muted">Not payroll-ready</div>}
                    {isItemBlocked(item) && <div className="small text-warning-emphasis mt-1">{payslipBlockMessage(item)}</div>}
                    {itemLockStatus(item) === "LOCKED" && item.item_locked_by && <div className="small text-muted">By {item.item_locked_by}</div>}
                    {itemLockStatus(item) === "LOCKED" && item.item_locked_at && <div className="small text-muted">{formatDateTime(item.item_locked_at)}</div>}
                  </td>
                  <td><div className="d-flex flex-wrap gap-1">
                    {can("advance.lock") && isLiveMonth && item.source_type !== "HISTORICAL_IMPORT" && itemLockStatus(item) === "LOCKED" ? (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-warning"
                        disabled={submitting || refreshRequired || isItemBlocked(item)}
                        title={payslipBlockMessage(item) || undefined}
                        onClick={() => { setLockError(""); setItemUnlockReason(""); setItemLockTarget({ ...item, action: "unlock" }); }}
                      >
                        Unlock
                      </button>
                    ) : can("advance.lock") && isLiveMonth && item.source_type !== "HISTORICAL_IMPORT" && itemLockStatus(item) === "OPEN" ? (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-success"
                        disabled={submitting || refreshRequired || isItemBlocked(item)}
                        title={payslipBlockMessage(item) || undefined}
                        onClick={() => { setLockError(""); setItemUnlockReason(""); setItemLockTarget({ ...item, action: "lock" }); }}
                      >
                        Lock
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-secondary"
                      aria-label={`History for ${item.advance_ref || `advance ${item.advance_id}`}`}
                      disabled={submitting || !Number.isSafeInteger(Number(item.advance_id)) || Number(item.advance_id) <= 0}
                      onClick={() => setHistoryTarget({ item, period })}
                    >
                      History
                    </button>
                    {can("advance.prepare") && isLiveMonth && item.source_type !== "HISTORICAL_IMPORT" && itemLockStatus(item) === "OPEN" ? (
                      <button className="btn btn-sm btn-outline-primary" onClick={() => openEdit(item)} disabled={submitting || refreshRequired || isItemBlocked(item)} title={payslipBlockMessage(item) || undefined}>Edit</button>
                    ) : null}
                  </div></td>
                </tr>
              )) : <tr><td colSpan="9" className="text-center text-muted">No scheduled deductions</td></tr>}</tbody>
              <tfoot><tr><th colSpan="3">Totals</th><th>{currency(totals.deduction.toFixed(2))}</th><th></th><th>{currency(totals.correction.toFixed(2))}</th><th colSpan="3"></th></tr></tfoot>
            </table>
          </div>
        </>
      )}
      {isLiveMonth && monthLockOpen && (
        <Modal title="Lock advance month" onClose={() => { if (!submitting) setMonthLockOpen(false); }}>
          <form onSubmit={confirmLock}>
            <div className="modal-body">
              {lockError && <div className="alert alert-danger" role="alert">{lockError}</div>}
              <p>Lock all open advance records and the month for {formatDisplayMonth(period)}? Already locked records will remain locked.</p>
            </div>
            <div className="modal-footer bg-light">
              <button type="button" className="btn btn-secondary" disabled={submitting} onClick={() => setMonthLockOpen(false)}>Cancel</button>
              <button type="submit" className="btn btn-success" disabled={submitting || refreshRequired}>{submitting ? "Locking..." : "Lock all records"}</button>
            </div>
          </form>
        </Modal>
      )}
      {isLiveMonth && monthUnlockOpen && (
        <Modal title="Unlock advance month" onClose={() => { if (!submitting) setMonthUnlockOpen(false); }}>
          <form onSubmit={confirmUnlock}>
            <div className="modal-body">
              {lockError && <div className="alert alert-danger" role="alert">{lockError}</div>}
              <p>Reopen all locked advance records and the month for {formatDisplayMonth(period)}. Open records are excluded from locked deductions until locked again.</p>
              <label className="form-label text-body" htmlFor="advance-month-unlock-reason">Reason (required)</label>
              <textarea
                id="advance-month-unlock-reason"
                className="form-control"
                maxLength={1000}
                value={unlockReason || ""}
                onChange={(event) => { setUnlockReason(event.target.value); setLockError(""); }}
              />
              <div className="form-text">{unlockReason.length}/1000 characters</div>
            </div>
            <div className="modal-footer bg-light">
              <button type="button" className="btn btn-secondary" disabled={submitting} onClick={() => setMonthUnlockOpen(false)}>Cancel</button>
              <button type="submit" className="btn btn-warning" disabled={submitting || refreshRequired || !unlockReason?.trim()}>
                {submitting ? "Unlocking..." : "Unlock all records"}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {itemLockTarget && (
        <Modal
          title={itemLockTarget.action === "lock" ? "Lock advance record" : "Unlock advance record"}
          onClose={() => { if (!submitting) setItemLockTarget(null); }}
        >
          <form onSubmit={saveItemLock}>
            <div className="modal-body">
              {lockError && <div className="alert alert-danger" role="alert">{lockError}</div>}
              <p>{itemLockTarget.action === "lock" ? "Lock" : "Unlock"} {itemLockTarget.advance_ref} for {itemLockTarget.emp_code} in {formatDisplayMonth(period)}?</p>
              {itemLockTarget.action === "unlock" && (
                <>
                  <label className="form-label text-body" htmlFor="advance-item-unlock-reason">Reason (required)</label>
                  <textarea
                    id="advance-item-unlock-reason"
                    className="form-control"
                    maxLength={1000}
                    value={itemUnlockReason}
                    onChange={(event) => { setItemUnlockReason(event.target.value); setLockError(""); }}
                  />
                  <div className="form-text">{itemUnlockReason.length}/1000 characters</div>
                </>
              )}
            </div>
            <div className="modal-footer bg-light">
              <button type="button" className="btn btn-secondary" disabled={submitting} onClick={() => setItemLockTarget(null)}>Cancel</button>
              <button
                type="submit"
                className={`btn ${itemLockTarget.action === "lock" ? "btn-success" : "btn-warning"}`}
                disabled={submitting || refreshRequired || (itemLockTarget.action === "unlock" && !itemUnlockReason.trim())}
              >
                {submitting ? "Saving..." : itemLockTarget.action === "lock" ? "Lock record" : "Unlock record"}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {historyTarget && (
        <AdvanceItemHistoryModal
          period={historyTarget.period}
          item={historyTarget.item}
          onClose={() => setHistoryTarget(null)}
        />
      )}
      {editing && (
        <Modal title={`Review ${editing.advance_ref}`} onClose={() => setEditing(null)}>
          <form onSubmit={saveItem}>
            <div className="modal-body">
              <div className="mb-3"><label className="form-label">Action</label><select className="form-select" value={action} onChange={(e) => setAction(e.target.value)}><option value="DEDUCT">DEDUCT</option><option value="SKIPPED">SKIPPED</option><option value="WAIVED">WAIVED</option><option value="CORRECTION">CORRECTION</option></select></div>
              {action === "DEDUCT" && <div className="mb-3"><label className="form-label">Deduction Amount</label><input type="number" step="0.01" className="form-control" value={deduction} onChange={(e) => setDeduction(e.target.value)} /></div>}
              {["SKIPPED", "WAIVED"].includes(action) && <div className="mb-3"><label className="form-label">Required Reason</label><textarea className="form-control" rows="3" value={reason} onChange={(e) => setReason(e.target.value)} required /></div>}
              {["CORRECTION", "DEDUCT"].includes(action) && <><div className="mb-3"><label className="form-label">{action === "CORRECTION" ? "Correction Amount (signed)" : "Optional Correction Amount (signed)"}</label><input type="text" className="form-control" value={correction} onChange={(e) => setCorrection(e.target.value)} placeholder="-100.00" /></div><div className="mb-3"><label className="form-label">{action === "CORRECTION" ? "Correction Reason" : "Correction Reason (required if correction is entered)"}</label><textarea className="form-control" rows="3" value={reason} onChange={(e) => setReason(e.target.value)} /></div></>}
            </div>
            <div className="modal-footer bg-light"><button type="button" className="btn btn-secondary" onClick={() => setEditing(null)} disabled={submitting}>Cancel</button><button type="submit" className="btn btn-primary" disabled={submitting}>Save Item</button></div>
          </form>
        </Modal>
      )}
    </>
  );
};

const FySummary = ({ filters }) => {
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const exportingRef = useRef(false);

  const load = useCallback(async () => {
    if (!/^\d{4}$/.test(year)) return toast.error("Enter a valid four-digit financial-year start year.");
    setLoading(true);
    try {
      const response = await getAdvanceFySummary(Number(year));
      setRows(response.data || []);
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to load financial-year summary"));
    } finally {
      setLoading(false);
    }
  }, [year]);

  const exportSummary = async () => {
    if (exportingRef.current) return;
    if (!/^\d{4}$/.test(year)) {
      toast.error("Enter a valid four-digit financial-year start year.");
      return;
    }

    exportingRef.current = true;
    setExporting(true);
    try {
      const download = await exportAdvanceFySummary(Number(year), filters);
      triggerDownload(download);
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to export financial-year summary"));
    } finally {
      exportingRef.current = false;
      setExporting(false);
    }
  };

  useEffect(() => {
    load();
  }, [load]);

  return (
    <>
      <div className="d-flex align-items-end gap-2 mb-3">
        <div><label htmlFor="advance-fy-start-year" className="form-label">Financial Year Start Year</label><input id="advance-fy-start-year" type="number" min="2000" max="2100" className="form-control" value={year} onChange={(e) => setYear(e.target.value)} /></div>
        <button className="btn btn-primary" onClick={load} disabled={loading}>Load FY Summary</button>
        <button
          className="btn btn-outline-success"
          onClick={exportSummary}
          disabled={exporting}
          aria-busy={exporting}
        >
          {exporting ? "Exporting..." : "Export Excel"}
        </button>
      </div>
      {loading ? <div className="text-center py-4"><div className="spinner-border text-primary" /></div> : (
        <div className="table-responsive">
          <table className="table table-bordered align-middle">
            <thead className="table-light"><tr><th>Employee</th><th>Advance</th><th>FY</th><th>Opening Balance</th><th>Disbursed</th><th>EMI Recoveries</th><th>Principal Repayments</th><th>Closing Balance</th></tr></thead>
            <tbody>{rows.length ? rows.map((row, index) => (
              <tr key={`${row.advance_ref}-${index}`}><td>{row.emp_code}<br /><span className="text-muted">{row.f_name} {row.l_name}</span></td><td>{row.advance_ref}</td><td>FY {fyLabel(row.fy_start_year)}</td><td>{currency(row.opening_balance)}</td><td>{currency(row.disbursed)}</td><td>{currency(row.emi_recoveries)}</td><td>{currency(row.principal_repayments)}</td><td className="fw-semibold">{currency(row.closing_balance)}</td></tr>
            )) : <tr><td colSpan="8" className="text-center text-muted">No financial-year records</td></tr>}</tbody>
          </table>
        </div>
      )}
    </>
  );
};

const ImportPanel = ({ type }) => {
  const annual = type === "annual";
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [rowErrors, setRowErrors] = useState([]);
  const [loading, setLoading] = useState(false);

  const resetPreview = (nextFile) => {
    setFile(nextFile);
    setPreview(null);
    setRowErrors([]);
  };

  const previewImport = async () => {
    if (!/^\d{4}$/.test(year)) return toast.error("Select a valid financial-year start year.");
    if (!file) return toast.error("Select an .xlsx workbook.");
    if (!/\.xlsx$/i.test(file.name)) return toast.error("Only .xlsx workbooks are accepted.");
    setLoading(true);
    setPreview(null);
    setRowErrors([]);
    try {
      const response = annual ? await previewAnnualImport(Number(year), file) : await previewRepaymentImport(Number(year), file);
      setPreview(response.data || response);
      toast.success(response.message || "Workbook preview passed.");
    } catch (error) {
      const data = error?.response?.data;
      setRowErrors(Array.isArray(data?.row_errors) ? data.row_errors : []);
      toast.error(getErrorMessage(error, "Workbook preview failed."));
    } finally {
      setLoading(false);
    }
  };

  const commitImport = async () => {
    if (!preview) return;
    const label = annual ? "Annual advance import" : "Principal repayments import";
    if (!window.confirm(`Commit ${label} for FY ${fyLabel(year)}? The workbook will be uploaded and validated again before import.`)) return;
    setLoading(true);
    try {
      const response = annual ? await commitAnnualImport(Number(year), file) : await commitRepaymentImport(Number(year), file);
      setPreview(response.data || response);
      setRowErrors([]);
      toast.success(response.message || "Workbook committed successfully.");
    } catch (error) {
      const data = error?.response?.data;
      setRowErrors(Array.isArray(data?.row_errors) ? data.row_errors : []);
      toast.error(getErrorMessage(error, "Workbook commit failed."));
    } finally {
      setLoading(false);
    }
  };

  const rows = preview?.rows || [];
  const previewPassed = preview && preview.preview !== false;
  return (
    <>
      {annual && <div className="alert alert-light border">Annual imports must be committed in FY order. A failed reconciliation must be resolved before proceeding to later years or principal repayment imports.</div>}
      <div className="row g-3 align-items-end mb-3">
        <div className="col-md-3"><label htmlFor={`advance-${type}-fy-year`} className="form-label">FY Start Year</label><input id={`advance-${type}-fy-year`} type="number" min="2000" max="2100" className="form-control" value={year} onChange={(e) => { setYear(e.target.value); setPreview(null); setRowErrors([]); }} /></div>
        <div className="col-md-5"><label htmlFor={`advance-${type}-workbook`} className="form-label">Workbook (.xlsx)</label><input id={`advance-${type}-workbook`} type="file" accept=".xlsx" className="form-control" onChange={(e) => resetPreview(e.target.files?.[0] || null)} /></div>
        <div className="col-md-4"><button className="btn btn-outline-primary me-2" onClick={previewImport} disabled={loading || !file}>Preview</button>{previewPassed && <button className="btn btn-danger" onClick={commitImport} disabled={loading}>Confirm & Commit</button>}</div>
      </div>
      {loading && <div className="text-center py-3"><div className="spinner-border text-primary" /></div>}
      {rowErrors.length > 0 && (
        <div className="alert alert-danger">
          <strong>Import validation failed</strong>
          <ul className="mb-0 mt-2">{rowErrors.map((row, index) => <li key={index}>Row {row.row_number || "—"}{row.advance_ref ? ` — ${row.advance_ref}` : ""}: {row.error || "Validation error"}</li>)}</ul>
        </div>
      )}
      {preview && (
        <div className="card border">
          <div className="card-body">
            <h6>{preview.preview ? "Preview — no data committed" : "Commit completed"}</h6>
            {preview.message && <p className="text-muted">{preview.message}</p>}
            {preview.historical_periods && <p><strong>Historical periods:</strong> {preview.historical_periods.map(formatDisplayMonth).join(", ")}</p>}
            <div className="table-responsive"><table className="table table-sm table-bordered"><thead className="table-light"><tr><th>Row</th><th>Advance Reference</th><th>Outcome</th></tr></thead><tbody>{rows.length ? rows.map((row, index) => <tr key={index}><td>{row.row_number}</td><td>{row.advance_ref || "—"}</td><td>{row.outcome || row.error || "VALIDATED"}</td></tr>) : <tr><td colSpan="3" className="text-center text-muted">No row report</td></tr>}</tbody></table></div>
          </div>
        </div>
      )}
    </>
  );
};

const SalaryAdvances = () => {
  const { can } = useContext(AppContext);
  const [tab, setTab] = useState(0);
  const [advances, setAdvances] = useState([]);
  const [entities, setEntities] = useState([]);
  const [loading, setLoading] = useState(false);
  const [listError, setListError] = useState("");
  const [exportingAdvances, setExportingAdvances] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [entityFilter, setEntityFilter] = useState("");
  const [appliedFilters, setAppliedFilters] = useState({});
  const [entitiesLoading, setEntitiesLoading] = useState(false);
  const [entitiesError, setEntitiesError] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const detailRequestRef = useRef(0);
  const listRequestRef = useRef(0);
  const exportingAdvancesRef = useRef(false);

  const loadAdvances = useCallback(async () => {
    const requestId = ++listRequestRef.current;
    setLoading(true);
    setListError("");
    try {
      const response = await getAdvances(appliedFilters);
      if (requestId === listRequestRef.current) {
        setAdvances(Array.isArray(response.data) ? response.data : []);
      }
    } catch (error) {
      if (requestId === listRequestRef.current) {
        const message = getErrorMessage(error, "Failed to load salary advances");
        setListError(message);
        toast.error(message);
      }
    } finally {
      if (requestId === listRequestRef.current) setLoading(false);
    }
  }, [appliedFilters]);

  const tabItems = [
    { key: "list", label: "Advance List" },
    { key: "month", label: "Monthly HR Review" },
    { key: "summary", label: "FY Summary" },
    can("advance.import.annual") && { key: "annual", label: "Annual Import" },
    can("advance.import.principal") && { key: "repayment", label: "Principal Repayment Import" },
  ].filter(Boolean);
  const activeTab = tabItems[tab]?.key;

  useEffect(() => {
    if (activeTab === "list") loadAdvances();
  }, [activeTab, loadAdvances]);

  useEffect(() => {
    if (tab >= tabItems.length) setTab(0);
  }, [tab, tabItems.length]);

  const loadEntities = useCallback(async () => {
    setEntitiesLoading(true);
    setEntitiesError("");
    try {
      const response = await getEntityCombo(["id", "entity_name"]);
      const data =
        response?.data?.entities ||
        response?.entities ||
        response?.data?.data ||
        response?.data ||
        [];
      setEntities(Array.isArray(data) ? data : []);
    } catch (error) {
      const message = getErrorMessage(error, "Failed to load entity options");
      setEntitiesError(message);
      toast.error(message);
    } finally {
      setEntitiesLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEntities();
  }, [loadEntities]);

  const openDetail = async (advance) => {
    const requestId = ++detailRequestRef.current;
    setSelected(advance);
    setDetailLoading(true);
    try {
      const response = await getAdvance(advance.id);
      if (requestId === detailRequestRef.current) {
        setSelected(response.data || advance);
      }
    } catch (error) {
      if (requestId === detailRequestRef.current) {
        setSelected(null);
        toast.error(getErrorMessage(error, "Failed to load advance details"));
      }
    } finally {
      if (requestId === detailRequestRef.current) {
        setDetailLoading(false);
      }
    }
  };

  const closeDetails = () => {
    detailRequestRef.current += 1;
    setSelected(null);
    setDetailLoading(false);
  };

  const refreshSelected = async () => {
    if (!selected?.id) return;
    try {
      const response = await getAdvance(selected.id);
      setSelected(response.data || null);
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to refresh advance details"));
    }
  };

  const create = async (payload) => {
    try {
      const response = await createAdvance(payload);
      setCreateOpen(false);
      await loadAdvances();
      toast.success(response.message || "Advance created successfully.");
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to create advance"));
    }
  };

  const applyFilters = () => {
    const nextFilters = {};
    if (search.trim()) nextFilters.search = search.trim();
    if (entityFilter) nextFilters.entity_id = Number(entityFilter);
    setAppliedFilters(nextFilters);
  };

  const clearFilters = () => {
    setSearch("");
    setStatusFilter("");
    setEntityFilter("");
    setAppliedFilters({});
  };

  const openCreate = () => {
    setCreateOpen(true);
  };

  const exportAdvanceList = async () => {
    if (exportingAdvancesRef.current) return;
    exportingAdvancesRef.current = true;
    setExportingAdvances(true);
    try {
      const download = await exportAdvances(appliedFilters);
      triggerDownload(download);
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to export salary advances"));
    } finally {
      exportingAdvancesRef.current = false;
      setExportingAdvances(false);
    }
  };

  const filtered = useMemo(() => advances.filter((advance) => {
    return !statusFilter || String(advance.status).toUpperCase() === statusFilter;
  }), [advances, statusFilter]);

  return (
    <Box m="20px">
      <Header title="Salary Advances" subtitle="HR advance management" />
      <div className="container-fluid mt-4 p-3 bg-white rounded shadow-sm text-body">
        <Tabs
          value={tab}
          onChange={(_, value) => setTab(value)}
          variant="scrollable"
          scrollButtons="auto"
          allowScrollButtonsMobile
          sx={{
            borderBottom: 1,
            borderColor: "divider",
            mb: 3,
            "& .MuiTab-root": {
              color: "#495057",
              fontWeight: 600,
              textTransform: "none",
              minWidth: 0,
              px: 2,
              whiteSpace: "normal",
              lineHeight: 1.2,
            },
            "& .MuiTab-root.Mui-selected": { color: "#212529" },
            "& .MuiTabs-indicator": { backgroundColor: "#0d6efd" },
          }}
        >
          {/* set font size to 1rem */}
          {tabItems.map((item) => <Tab key={item.key} label={<span style={{ fontSize: "1rem" }}>{item.label}</span>} />)}
        </Tabs>
        {activeTab === "list" && (
          <>
            <form
              className="row g-2 align-items-end mb-3"
              onSubmit={(event) => {
                event.preventDefault();
                applyFilters();
              }}
            >
              <div className="col-12 col-md-6 col-xl-3">
                {/* <label htmlFor="advance-employee-search" className="form-label">
                  Employee ID, code, or name
                </label> */}
                <input
                  id="advance-employee-search"
                  type="search"
                  className="form-control"
                  placeholder="Employee ID, code, or name"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
              <div className="col-12 col-sm-6 col-md-3 col-xl-2">
                <label htmlFor="advance-entity-filter" className="form-label">Entity</label>
                <select
                  id="advance-entity-filter"
                  className="form-select"
                  value={entityFilter}
                  onChange={(event) => setEntityFilter(event.target.value)}
                  disabled={entitiesLoading}
                >
                  <option value="">{entitiesLoading ? "Loading entities..." : "All entities"}</option>
                  {entities.map((entity) => (
                    <option key={entity.id} value={entity.id}>{entity.entity_name}</option>
                  ))}
                </select>
                {entitiesError && (
                  <div className="small text-danger mt-1">
                    {entitiesError}{" "}
                    <button type="button" className="btn btn-link btn-sm p-0" onClick={loadEntities}>Retry</button>
                  </div>
                )}
              </div>
              <div className="col-12 col-sm-6 col-md-3 col-xl-2">
                <label htmlFor="advance-status-filter" className="form-label">Status</label>
                <select
                  id="advance-status-filter"
                  className="form-select"
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                >
                  <option value="">All statuses</option>
                  <option value="OPEN">OPEN</option>
                  <option value="LOCKED">LOCKED</option>
                  <option value="CLOSED">CLOSED</option>
                </select>
              </div>
              <div className="col-12 col-md-6 col-xl-2 d-flex gap-2">
                <button type="submit" className="btn btn-primary">
                  Search
                </button>
                <button type="button" className="btn btn-outline-secondary" onClick={clearFilters}>
                  Clear
                </button>
              </div>
              <div className="col-12 col-md-6 col-xl-3 d-flex gap-2 justify-content-md-end">
                <button
                  type="button"
                  className="btn btn-outline-success"
                  onClick={exportAdvanceList}
                  disabled={exportingAdvances}
                  aria-busy={exportingAdvances}
                >
                  {exportingAdvances ? "Exporting..." : "Export Excel"}
                </button>
                {can("advance.prepare") && <button type="button" className="btn btn-primary" onClick={openCreate}>
                  + Create Advance
                </button>}
              </div>
            </form>
            {loading ? (
              <div className="text-center py-5" role="status">
                <div className="spinner-border text-primary" />
                <div className="mt-2">Loading salary advances...</div>
              </div>
            ) : listError ? (
              <div className="alert alert-danger d-flex justify-content-between align-items-center flex-wrap gap-2" role="alert">
                <span>{listError}</span>
                <button type="button" className="btn btn-outline-danger btn-sm" onClick={loadAdvances}>
                  Retry
                </button>
              </div>
            ) : (
              <div className="table-responsive">
                <table className="table table-bordered align-middle">
                  <thead className="table-light">
                    <tr>
                      <th>Employee</th>
                      <th>Entity</th>
                      <th>Reference</th>
                      <th>Advance Date</th>
                      <th>Original Principal</th>
                      <th>Current Balance</th>
                      <th>Current EMI</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.length ? filtered.map((advance) => {
                      const entity = entities.find(
                        (item) => String(item.id) === String(advance.entity_id)
                      );
                      return (
                        <tr key={advance.id}>
                          <td>
                            <div className="fw-semibold">{getEmployeeName(advance)}</div>
                            <div className="text-muted small">{getNewEmployeeCode(advance)}</div>
                          </td>
                          <td>{advance.entity_name || entity?.entity_name || "—"}</td>
                          <td>{advance.advance_ref}</td>
                          <td className="text-nowrap">{formatDate(advance.advance_date)}</td>
                          <td>{currency(advance.original_principal)}</td>
                          <td>{currency(advance.current_balance)}</td>
                          <td>{currency(advance.current_emi)}</td>
                          <td><span className={statusBadge(advance.status)}>{advance.status}</span></td>
                          <td><button className="btn btn-sm btn-outline-primary" onClick={() => openDetail(advance)}>View Details</button></td>
                        </tr>
                      );
                    }) : (
                      <tr><td colSpan="9" className="text-center text-muted py-4">No salary advances found</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
        {activeTab === "month" && <MonthReview />}
        {activeTab === "summary" && <FySummary filters={appliedFilters} />}
        {activeTab === "annual" && <ImportPanel type="annual" />}
        {activeTab === "repayment" && <ImportPanel type="repayment" />}
      </div>
      {createOpen && (
        <CreateAdvanceModal
          onClose={() => setCreateOpen(false)}
          onSubmit={create}
        />
      )}
      {selected && <AdvanceDetailsModal advance={selected} loading={detailLoading} onClose={closeDetails} onRefresh={refreshSelected} onEmi={async (payload) => { const response = await addEmiTerm(selected.id, payload); setSelected(response.data || selected); toast.success(response.message || "EMI term saved successfully."); }} onRepayment={async (payload) => { const response = await addPrincipalRepayment(selected.id, payload); setSelected(response.data || selected); toast.success(response.message || "Principal repayment saved successfully."); }} />}
    </Box>
  );
};

export default SalaryAdvances;
