import { useEffect, useMemo, useState } from "react";
import { CircularProgress } from "@mui/material";
import { toast } from "react-hot-toast";
import { getEmployees, updateTdsApplicability } from "../../services/hr/employeeService";
import { exportTdsFySummary, getTdsEmployeeSummary } from "../../services/hr/tdsService";
import { filterEmployeeFyWorkbook } from "./tdsExport";
import { formatDisplayDateTime, formatDisplayMonth } from "../../utils/dateFormat";

const currentFy = () => {
  const date = new Date();
  return date.getMonth() >= 3 ? date.getFullYear() : date.getFullYear() - 1;
};

const fyLabel = (year) => `${year}-${String(year + 1).slice(-2)}`;
const employeeId = (employee) => employee.id ?? employee.employee_id;
const employeeCode = (employee) => employee.emp_code || employee.employee_code || "";
const employeeName = (employee) =>
  employee.employee_name || employee.display_name ||
  [employee.first_name, employee.last_name].filter(Boolean).join(" ") || "—";
const errorMessage = (error, fallback) =>
  error?.response?.data?.error || error?.response?.data?.message || error?.message || fallback;

const currency = (value) => {
  if (value === null || value === undefined || value === "") return "—";
  const [whole, fraction = ""] = String(value).replace(/^-/, "").split(".");
  return `${String(value).startsWith("-") ? "-" : ""}₹${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${(fraction + "00").slice(0, 2)}`;
};

const download = ({ blob, filename }) => {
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

const EmployeeFySummary = () => {
  const [fy, setFy] = useState(currentFy);
  const [search, setSearch] = useState("");
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [selected, setSelected] = useState(null);
  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState("");
  const [summaryRetry, setSummaryRetry] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [editingApplicability, setEditingApplicability] = useState(false);
  const [applicable, setApplicable] = useState("");
  const [reason, setReason] = useState("");
  const [savingApplicability, setSavingApplicability] = useState(false);

  useEffect(() => {
    let active = true;
    const loadEmployees = async () => {
      try {
        const all = [];
        const seen = new Set();
        const limit = 100;
        let page = 1;
        while (active) {
          const response = await getEmployees(page, limit);
          if (!Array.isArray(response?.employees)) throw new Error("Invalid employee list response.");
          const batch = response.employees;
          batch.forEach((employee) => {
            const id = employeeId(employee);
            if (id == null || seen.has(String(id))) throw new Error("The employee list contains missing or duplicate IDs.");
            seen.add(String(id));
          });
          all.push(...batch);
          if (batch.length < limit) break;
          page += 1;
        }
        if (active) setEmployees(all);
      } catch (error) {
        if (active) setListError(errorMessage(error, "Failed to load employees."));
      } finally {
        if (active) setLoading(false);
      }
    };
    loadEmployees();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!selected) return undefined;
    let active = true;
    setSummaryLoading(true);
    setSummaryError("");
    setSummary(null);
    getTdsEmployeeSummary(employeeId(selected), fy)
      .then((response) => {
        if (active) {
          if (!response?.data) throw new Error("Invalid employee summary response.");
          setSummary(response.data);
        }
      })
      .catch((error) => { if (active) setSummaryError(errorMessage(error, "Failed to load employee TDS summary.")); })
      .finally(() => { if (active) setSummaryLoading(false); });
    return () => { active = false; };
  }, [selected, fy, summaryRetry]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return employees.filter((employee) =>
      [employeeName(employee), employeeCode(employee), employee.entity_name || employee.entity || ""]
        .some((value) => String(value).toLowerCase().includes(query))
    );
  }, [employees, search]);

  const exportSummary = async (employee) => {
    const code = employee && employeeCode(employee);
    if (employee && !code) {
      toast.error("This employee has no employee code; an individual export cannot be identified.");
      return;
    }
    setExporting(true);
    try {
      const result = await exportTdsFySummary(fy, employee ? { search: code } : {});
      if (employee) {
        const bytes = filterEmployeeFyWorkbook(await result.blob.arrayBuffer(), code);
        const safeCode = code.replace(/[\\/:*?"<>|]/g, "_");
        download({
          blob: new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
          filename: `TDS-FY-${fy}-${safeCode}.xlsx`,
        });
      } else {
        download(result);
      }
      toast.success("Download started.");
    } catch (error) {
      toast.error(errorMessage(error, "Failed to export FY summary."));
    } finally {
      setExporting(false);
    }
  };

  const openDetails = (employee) => {
    setSelected(employee);
    setEditingApplicability(false);
    const value = employee.tds_applicable;
    setApplicable(value === true || value === 1 || value === "1" ? "yes" :
      value === false || value === 0 || value === "0" ? "no" : "");
    setReason("");
  };

  const saveApplicability = async () => {
    if (!applicable || !reason.trim()) {
      toast.error("Select applicability and enter a reason.");
      return;
    }
    setSavingApplicability(true);
    try {
      await updateTdsApplicability(employeeId(selected), applicable === "yes", reason.trim());
      const updated = { ...selected, tds_applicable: applicable === "yes" };
      setEmployees((current) => current.map((employee) =>
        employeeId(employee) === employeeId(selected) ? updated : employee
      ));
      setSelected(updated);
      setEditingApplicability(false);
      setReason("");
      toast.success("TDS applicability updated.");
    } catch (error) {
      toast.error(errorMessage(error, "Failed to update TDS applicability."));
    } finally {
      setSavingApplicability(false);
    }
  };

  return (
    <>
      <div className="row g-2 align-items-end mb-3">
        <div className="col-12 col-md-5">
          <label className="form-label text-body mb-1" htmlFor="tds-fy-search">Employee</label>
          <input id="tds-fy-search" className="form-control" placeholder="Search employee code, name or entity" value={search} onChange={(event) => setSearch(event.target.value)} />
        </div>
        <div className="col-12 col-md-3">
          <label className="form-label text-body mb-1" htmlFor="tds-fy-year">Financial year</label>
          <select id="tds-fy-year" className="form-select" value={fy} onChange={(event) => setFy(Number(event.target.value))}>
            {[fy - 2, fy - 1, fy, fy + 1].map((year) => <option key={year} value={year}>{fyLabel(year)}</option>)}
          </select>
        </div>
        <div className="col-auto ms-md-auto">
          <button type="button" className="btn btn-outline-secondary" disabled={exporting} onClick={() => exportSummary(null)}>Export FY Excel</button>
        </div>
      </div>

      {loading ? <div className="text-center py-5"><CircularProgress size={28} /></div> : listError ? (
        <div className="alert alert-danger" role="alert">{listError}</div>
      ) : (
        <div className="table-responsive">
          <table className="table table-bordered table-hover align-middle">
            <thead className="table-light"><tr><th>Employee name</th><th>Employee code</th><th>Entity</th><th>Actions</th></tr></thead>
            <tbody>
              {filtered.map((employee) => (
                <tr key={employeeId(employee)}>
                  <td>{employeeName(employee)}</td><td>{employeeCode(employee) || "—"}</td><td>{employee.entity_name || employee.entity || "—"}</td>
                  <td><button type="button" className="btn btn-sm btn-outline-primary" onClick={() => openDetails(employee)}>View Details</button></td>
                </tr>
              ))}
              {!filtered.length && <tr><td colSpan="4" className="text-center text-muted py-4">No employees found.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <div className="modal d-block" tabIndex="-1" style={{ background: "rgba(0,0,0,0.5)", zIndex: 11001 }}>
          <div className="modal-dialog modal-xl modal-dialog-centered modal-dialog-scrollable" role="dialog" aria-modal="true" aria-label="Employee FY TDS details">
            <div className="modal-content text-dark">
              <div className="modal-header bg-light">
                <h5 className="modal-title fw-semibold">{employeeName(selected)} - FY {fyLabel(fy)}</h5>
                <button type="button" className="btn-close" aria-label="Close" disabled={savingApplicability} onClick={() => setSelected(null)} />
              </div>
              <div className="modal-body">
                {summaryLoading ? <div className="text-center py-4"><CircularProgress size={28} /></div> : summaryError ? (
                  <div className="alert alert-danger" role="alert">
                    <div>{summaryError}</div>
                    <button type="button" className="btn btn-sm btn-outline-danger mt-2" onClick={() => setSummaryRetry((retry) => retry + 1)}>Retry</button>
                  </div>
                ) : summary && (
                  <>
                    <p><strong>Employee code:</strong> {employeeCode(selected) || "—"} &nbsp; <strong>Entity:</strong> {selected.entity_name || selected.entity || "—"}</p>
                    <div className="row g-3 mb-4">
                      <div className="col-md-3"><div className="border rounded p-3"><small className="text-muted">Locked monthly total</small><div className="fw-semibold fs-5">{currency(summary.locked_monthly_total)}</div></div></div>
                      <div className="col-md-3"><div className="border rounded p-3"><small className="text-muted">Finance confirmed</small><div className="fw-semibold fs-5">{currency(summary.finance_confirmed_total)}</div></div></div>
                      <div className="col-md-3"><div className="border rounded p-3"><small className="text-muted">Variance</small><div className="fw-semibold fs-5">{currency(summary.variance_amount)}</div></div></div>
                      <div className="col-md-3"><div className="border rounded p-3"><small className="text-muted">Positive / zero months</small><div className="fw-semibold fs-5">{summary.positive_deduction_month_count ?? "—"} / {summary.zero_deduction_month_count ?? "—"}</div></div></div>
                    </div>
                    <h6 className="fw-semibold">Monthly TDS history</h6>
                    <div className="table-responsive mb-4">
                      <table className="table table-bordered table-sm">
                        <thead className="table-light"><tr><th>Period</th><th>Payslip status</th><th>TDS status</th><th>TDS amount</th><th>Source</th><th>Locked at</th><th>Locked by</th></tr></thead>
                        <tbody>
                          {(summary.months || []).map((month) => (
                            <tr key={month.payroll_period}>
                              <td>{formatDisplayMonth(month.payroll_period)}</td>
                              <td>
                                <span className={`badge ${month.payslip_locked === true ? "bg-warning text-dark" : "bg-success"}`}>
                                  {month.payslip_locked === true ? "Locked" : "Unlocked"}
                                </span>
                              </td>
                              <td>
                                {month.item_lock_status === "LOCKED"
                                  ? <span className="badge bg-success">Locked</span>
                                  : month.item_lock_status === "OPEN"
                                    ? <span className="badge bg-secondary">Open</span>
                                    : month.item_lock_status == null
                                      ? <span className="text-muted">Not rostered</span>
                                      : <span className="badge bg-light text-dark">Unknown</span>}
                              </td>
                              <td>{month.tds_amount === null || month.tds_amount === undefined ? "Missing" : currency(month.tds_amount)}</td>
                              <td>{month.source || "—"}</td>
                              <td>{month.item_lock_status === "LOCKED" ? formatDisplayDateTime(month.item_locked_at) : "—"}</td>
                              <td>{month.item_lock_status === "LOCKED" ? month.item_locked_by || "—" : "—"}</td>
                            </tr>
                          ))}
                          {!summary.months?.length && <tr><td colSpan="7" className="text-center text-muted">No monthly TDS history.</td></tr>}
                        </tbody>
                      </table>
                    </div>
                    <h6 className="fw-semibold">Reconciliation versions</h6>
                    <div className="table-responsive">
                      <table className="table table-bordered table-sm">
                        <thead className="table-light"><tr><th>Version</th><th>Through</th><th>Status</th><th>Confirmed</th><th>Variance</th></tr></thead>
                        <tbody>
                          {(summary.reconciliation_requests || []).map((request) => <tr key={request.id}><td>{request.version_no}</td><td>{formatDisplayMonth(request.through_period)}</td><td>{request.status_name || request.status_code}</td><td>{currency(request.finance_confirmed_total)}</td><td>{currency(request.variance_amount)}</td></tr>)}
                          {!summary.reconciliation_requests?.length && <tr><td colSpan="5" className="text-center text-muted">No reconciliation versions.</td></tr>}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
                {editingApplicability && (
                  <div className="border rounded p-3 mt-3">
                    <p>The change takes effect in the current payroll month unless locked, then the next month. Existing TDS history is retained.</p>
                    <label className="form-label text-body" htmlFor="tds-detail-applicable">TDS applicable</label>
                    <select id="tds-detail-applicable" className="form-select mb-3" value={applicable} onChange={(event) => setApplicable(event.target.value)}>
                      <option value="">Select</option><option value="yes">Yes</option><option value="no">No</option>
                    </select>
                    <label className="form-label text-body" htmlFor="tds-detail-reason">Reason (required)</label>
                    <textarea id="tds-detail-reason" className="form-control" value={reason} onChange={(event) => setReason(event.target.value)} />
                    <button type="button" className="btn btn-primary mt-2" disabled={savingApplicability} onClick={saveApplicability}>Save applicability</button>
                  </div>
                )}
              </div>
              <div className="modal-footer bg-light">
                <button type="button" className="btn btn-outline-primary" disabled={savingApplicability} onClick={() => setEditingApplicability((value) => !value)}>Change TDS applicability</button>
                <button type="button" className="btn btn-outline-secondary" disabled={exporting} onClick={() => exportSummary(selected)}>Export Excel</button>
                <button type="button" className="btn btn-secondary" disabled={savingApplicability} onClick={() => setSelected(null)}>Close</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default EmployeeFySummary;
