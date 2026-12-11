import { useCallback, useEffect, useState } from "react";
import { Autocomplete, Box, CircularProgress, Tab, Tabs, TextField } from "@mui/material";
import "bootstrap/dist/css/bootstrap.min.css";
import { toast } from "react-hot-toast";
import Header from "../../components/Header";
import { getEntityCombo } from "../../services/admin/entityService";
import { searchActiveEmployees } from "../../services/hr/employeeService";
import EmployeeFySummary from "./EmployeeFySummary";
import {
  downloadTdsTemplate,
  exportTdsMonth,
  getTdsMonth,
  importTdsWorkbook,
  listTdsReconciliations,
  lockTdsMonth,
  refreshTdsMonth,
  reviewTdsReconciliation,
  saveTdsAmount,
  submitTdsReconciliation,
  unlockTdsMonth,
} from "../../services/hr/tdsService";

const decimalPattern = /^\d+(?:\.\d{1,2})?$/;
const reconciliationStatuses = ["PENDING", "APPROVED", "REJECTED", "SUPERSEDED"];

const getError = (error, fallback) =>
  error?.response?.status === 500
    ? "The server encountered an unexpected error."
    : error?.response?.data?.error ||
      error?.response?.data?.message ||
      fallback;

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

const currency = (value) => {
  if (value === null || value === undefined || value === "") return "—";
  const [whole, fraction = ""] = String(value).replace(/^-/, "").split(".");
  const formattedWhole = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${String(value).startsWith("-") ? "-" : ""}₹${formattedWhole}.${(fraction + "00").slice(0, 2)}`;
};

const fyLabel = (year) => `${year}-${String(Number(year) + 1).slice(-2)}`;

const getCurrentFy = () => {
  const now = new Date();
  return now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
};

const periodOptions = (fy) =>
  Array.from({ length: 12 }, (_, index) =>
    `${index < 9 ? fy : fy + 1}-${String(index < 9 ? index + 4 : index - 8).padStart(2, "0")}-01`
  );

const periodLabel = (period) => {
  const [year, month] = period.split("-");
  return `${new Date(2000, Number(month) - 1, 1).toLocaleString("en-IN", { month: "long" })} ${year}`;
};

const employeeInputStyle = {
  "& .MuiInputBase-root": { color: "#212529", backgroundColor: "#fff" },
  "& .MuiOutlinedInput-notchedOutline": { borderColor: "#adb5bd" },
  "& .MuiSvgIcon-root": { color: "#495057" },
  "& input::placeholder": { color: "#495057", opacity: 1 },
};

const Modal = ({ title, onClose, children, size = "" }) => (
  <div className="modal d-block" tabIndex="-1" style={{ background: "rgba(0,0,0,0.5)", zIndex: 11001 }}>
    <div className={`modal-dialog modal-dialog-centered modal-dialog-scrollable ${size}`} role="dialog" aria-modal="true" aria-label={title}>
      <div className="modal-content text-dark">
        <div className="modal-header bg-light">
          <h5 className="modal-title fw-semibold">{title}</h5>
          <button type="button" className="btn-close" onClick={onClose} />
        </div>
        {children}
      </div>
    </div>
  </div>
);

const employeeName = (employee) =>
  employee?.employee_name ||
  employee?.display_name ||
  [employee?.first_name, employee?.last_name].filter(Boolean).join(" ") ||
  "Unnamed employee";

const employeeLabel = (employee) =>
  `${employeeName(employee)} (${employee?.emp_code || employee?.employee_code || "No code"})`;

const TdsDeductions = () => {
  const [tab, setTab] = useState(0);
  const [fy, setFy] = useState(getCurrentFy());
  const [period, setPeriod] = useState(`${getCurrentFy()}-04-01`);
  const [entities, setEntities] = useState([]);
  const [entityId, setEntityId] = useState("");
  const [search, setSearch] = useState("");
  const [itemStatus, setItemStatus] = useState("");

  useEffect(() => {
    getEntityCombo().then((response) => {
      const list = response?.data?.entities || response?.data?.data || response?.data || [];
      setEntities(Array.isArray(list) ? list : []);
    }).catch((error) => toast.error(getError(error, "Failed to load entities.")));
  }, []);

  useEffect(() => {
    const first = periodOptions(fy)[0];
    setPeriod(first);
  }, [fy]);

  const tabs = [
    "Monthly TDS Workspace",
    "Employee FY Summary",
    "Reconciliation",
  ];

  return (
    <Box m="20px">
      <Header title="TDS Deductions" subtitle="Monthly Finance and HR reconciliation" />
      <div className="container-fluid mt-4 p-3 bg-white rounded shadow-sm text-dark">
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
          {tabs.map((label) => (
            <Tab key={label} label={<span style={{ fontSize: "1rem" }}>{label}</span>} />
          ))}
        </Tabs>
        {tab === 0 && (
          <MonthlyWorkspace
            fy={fy}
            setFy={setFy}
            period={period}
            setPeriod={setPeriod}
            entities={entities}
            entityId={entityId}
            setEntityId={setEntityId}
            search={search}
            setSearch={setSearch}
            itemStatus={itemStatus}
            setItemStatus={setItemStatus}
          />
        )}
        {tab === 1 && <EmployeeFySummary />}
        {tab === 2 && <ReconciliationWorkspace entities={entities} fy={fy} setFy={setFy} />}
      </div>
    </Box>
  );
};

const MonthlyWorkspace = ({
  fy,
  setFy,
  period,
  setPeriod,
  entities,
  entityId,
  setEntityId,
  search,
  setSearch,
  itemStatus,
  setItemStatus,
}) => {
  const [month, setMonth] = useState(null);
  const [loading, setLoading] = useState(false);
  const [amountDrafts, setAmountDrafts] = useState({});
  const [reasons, setReasons] = useState({});
  const [confirmModal, setConfirmModal] = useState("");
  const [unlockReason, setUnlockReason] = useState("");
  const [importFile, setImportFile] = useState(null);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState(null);

  useEffect(() => {
    setImportFile(null);
    setImportError(null);
  }, [period]);

  const loadMonth = useCallback(async () => {
    setLoading(true);
    try {
      const response = await getTdsMonth({
        payroll_period: period,
        ...(entityId ? { entity_id: entityId } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
        ...(itemStatus ? { status: itemStatus } : {}),
      });
      const data = response?.data || null;
      setMonth(data);
      const drafts = {};
      (data?.items || []).forEach((item) => {
        drafts[item.employee_id] =
          item.tds_amount === null || item.tds_amount === undefined
            ? ""
            : String(item.tds_amount);
      });
      setAmountDrafts(drafts);
    } catch (error) {
      toast.error(getError(error, "Failed to load TDS month"));
      setMonth(null);
    } finally {
      setLoading(false);
    }
  }, [period, entityId, search, itemStatus]);

  useEffect(() => {
    if (period) loadMonth();
  }, [loadMonth]);

  const items = month?.items || [];
  const locked = month?.status === "LOCKED";
  const missingCount = items.filter((item) => item.item_status === "MISSING" || item.tds_amount === null).length;

  const handleSave = async (item) => {
    const amount = amountDrafts[item.employee_id];
    if (amount === "" || !decimalPattern.test(amount)) {
      toast.error("Enter a non-negative amount with at most two decimal places.");
      return;
    }
    if (item.tds_amount !== null && item.tds_amount !== undefined && amount !== String(item.tds_amount)) {
      if (!reasons[item.employee_id]?.trim()) {
        toast.error("A reason is required when changing an entered amount.");
        return;
      }
    }
    try {
      await saveTdsAmount({
        payroll_period: period,
        employee_id: item.employee_id,
        tds_amount: amount,
        ...(reasons[item.employee_id]?.trim()
          ? { reason: reasons[item.employee_id].trim() }
          : {}),
      });
      toast.success("TDS amount saved.");
      await loadMonth();
    } catch (error) {
      toast.error(getError(error, "Failed to save TDS amount."));
    }
  };

  const handleRefresh = async () => {
    try {
      const response = await refreshTdsMonth(period);
      toast.success(response?.message || "TDS month roster refreshed.");
      await loadMonth();
    } catch (error) {
      toast.error(getError(error, "Failed to refresh TDS month."));
    }
  };

  const handleImport = async () => {
    if (!importFile) {
      toast.error("Select an Excel workbook.");
      return;
    }
    if (!importFile.name.toLowerCase().endsWith(".xlsx") || importFile.size > 10 * 1024 * 1024) {
      setImportError({ error: "Select an .xlsx file no larger than 10 MB." });
      return;
    }
    setImporting(true);
    setImportError(null);
    try {
      const response = await importTdsWorkbook(period, importFile);
      toast.success(response?.message || "TDS workbook imported.");
      setImportFile(null);
      setConfirmModal("");
      await loadMonth();
    } catch (error) {
      const data = error?.response?.data;
      setImportError({
        error: getError(error, "Failed to import TDS workbook."),
        rowErrors: Array.isArray(data?.row_errors) ? data.row_errors : [],
        conflict: error?.response?.status === 409,
      });
    } finally {
      setImporting(false);
    }
  };

  const handleLock = async () => {
    const confirmEmpty = confirmModal === "empty-lock";
    try {
      await lockTdsMonth(period, confirmEmpty);
      toast.success("TDS month locked.");
      setConfirmModal("");
      await loadMonth();
    } catch (error) {
      toast.error(getError(error, "Failed to lock TDS month."));
    }
  };

  const handleUnlock = async () => {
    if (!unlockReason.trim()) {
      toast.error("A reason is required to unlock a TDS month.");
      return;
    }
    if (!window.confirm("Unlock this locked month? Edits require validation and relocking; generated payslips are not updated silently.")) return;
    try {
      await unlockTdsMonth(period, unlockReason.trim());
      toast.success("TDS month unlocked.");
      setConfirmModal("");
      setUnlockReason("");
      await loadMonth();
    } catch (error) {
      toast.error(getError(error, "Failed to unlock TDS month."));
    }
  };

  const downloadFile = async (operation) => {
    try {
      const result = await operation();
      triggerDownload(result);
      toast.success("Download started.");
    } catch (error) {
      toast.error(getError(error, "Download failed."));
    }
  };

  return (
    <>
      <form className="row g-2 align-items-end mb-3" onSubmit={(event) => { event.preventDefault(); loadMonth(); }}>
        <div className="col-12 col-md-3">
          <label className="form-label mb-1 text-body" htmlFor="tds-month-fy">Financial year</label>
          <select id="tds-month-fy" className="form-select" value={fy} onChange={(event) => setFy(Number(event.target.value))}>
            {[fy - 2, fy - 1, fy, fy + 1].map((year) => (
              <option key={year} value={year}>{fyLabel(year)}</option>
            ))}
          </select>
        </div>
        <div className="col-12 col-md-3">
          <label className="form-label mb-1 text-body" htmlFor="tds-month-period">Payroll period</label>
          <select id="tds-month-period" className="form-select" value={period} onChange={(event) => setPeriod(event.target.value)}>
            {periodOptions(fy).map((value) => <option key={value} value={value}>{periodLabel(value)}</option>)}
          </select>
        </div>
        <div className="col-12 col-md-2">
          <label className="form-label mb-1 text-body" htmlFor="tds-month-entity">Entity</label>
          <select id="tds-month-entity" className="form-select" value={entityId} onChange={(event) => setEntityId(event.target.value)}>
            <option value="">All entities</option>
            {entities.map((entity) => (
              <option key={entity.id} value={entity.id}>{entity.entity_name || entity.name}</option>
            ))}
          </select>
        </div>
        <div className="col-12 col-md-2">
          <label className="form-label mb-1 text-body" htmlFor="tds-month-search">Employee</label>
          <input id="tds-month-search" className="form-control" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Code or name" />
        </div>
        <div className="col-12 col-md-2">
          <label className="form-label mb-1 text-body" htmlFor="tds-month-status">Item status</label>
          <select id="tds-month-status" className="form-select" value={itemStatus} onChange={(event) => setItemStatus(event.target.value)}>
            <option value="">All</option>
            <option value="MISSING">Missing</option>
            <option value="ENTERED">Entered</option>
          </select>
        </div>
      </form>

      <div className="d-flex flex-wrap gap-2 mb-3">
        <button type="button" className="btn btn-outline-primary" onClick={handleRefresh} disabled={locked || loading}>Refresh roster</button>
        <button type="button" className="btn btn-outline-secondary" onClick={() => downloadFile(() => downloadTdsTemplate(period))} disabled={!month || locked}>Download template</button>
        <button type="button" className="btn btn-outline-secondary" onClick={() => downloadFile(() => exportTdsMonth({ payroll_period: period, entity_id: entityId, search, status: itemStatus }))}>Export month</button>
        <button type="button" className="btn btn-primary" onClick={() => { setImportError(null); setConfirmModal("import"); }} disabled={!month || locked || loading}>Import</button>
        {!locked ? (
          <button type="button" className="btn btn-success" onClick={() => setConfirmModal(items.length ? "lock" : "empty-lock")} disabled={loading}>Lock month</button>
        ) : (
          <button type="button" className="btn btn-warning" onClick={() => setConfirmModal("unlock")}>Unlock month</button>
        )}
      </div>

      {loading ? (
        <div className="text-center py-5"><CircularProgress size={28} /></div>
      ) : !month ? (
        <div className="alert alert-info">Create or refresh the month roster before entering TDS amounts.</div>
      ) : (
        <>
          <div className="d-flex flex-wrap gap-3 mb-3">
            <span className={`badge ${locked ? "bg-secondary" : "bg-success"} fs-6`}>{month.status}</span>
            <span><strong>Employees:</strong> {month.employee_count ?? items.length}</span>
            <span><strong>Missing:</strong> {month.missing_count ?? missingCount}</span>
            <span><strong>Entered total:</strong> {currency(month.entered_total)}</span>
          </div>
          {locked && (
            <div className="alert alert-warning">
              This month is locked. Amount editing is disabled. Correcting it requires an audited unlock and relocking.
            </div>
          )}
          <div className="table-responsive">
            <table className="table table-bordered table-hover align-middle">
              <thead className="table-light">
                <tr>
                  <th>Employee</th><th>Entity</th><th>Status</th><th>TDS amount</th><th>Reason / save</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.item_id || item.employee_id}>
                    <td>{item.employee_name}<br /><small>{item.emp_code}</small></td>
                    <td>{item.entity_name || "—"}</td>
                    <td>
                      {item.tds_amount === null
                        ? <span className="badge bg-danger">MISSING</span>
                        : <span className="badge bg-success">ENTERED</span>}
                    </td>
                    <td style={{ minWidth: "180px" }}>
                      <div className="input-group input-group-sm">
                        <span className="input-group-text">₹</span>
                        <input
                          className="form-control"
                          inputMode="decimal"
                          value={amountDrafts[item.employee_id] ?? ""}
                          disabled={locked}
                          onChange={(event) => setAmountDrafts((drafts) => ({ ...drafts, [item.employee_id]: event.target.value }))}
                        />
                      </div>
                    </td>
                    <td style={{ minWidth: "240px" }}>
                      <div className="d-flex gap-2">
                        {item.tds_amount !== null && (
                          <input
                            className="form-control form-control-sm"
                            placeholder="Change reason"
                            value={reasons[item.employee_id] || ""}
                            disabled={locked}
                            onChange={(event) => setReasons((current) => ({ ...current, [item.employee_id]: event.target.value }))}
                          />
                        )}
                        <button type="button" className="btn btn-sm btn-primary" disabled={locked} onClick={() => handleSave(item)}>Save</button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!items.length && (
                  <tr><td colSpan="5" className="text-center py-4 text-muted">No employee rows for this month.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {confirmModal === "lock" || confirmModal === "empty-lock" ? (
        <Modal title={confirmModal === "empty-lock" ? "Confirm empty month lock" : "Confirm TDS month lock"} onClose={() => setConfirmModal("")}>
          <div className="modal-body">
            <p>Locking is irreversible until an audited unlock is completed.</p>
            <div><strong>Employee count:</strong> {month?.employee_count ?? items.length}</div>
            <div><strong>Missing count:</strong> {month?.missing_count ?? missingCount}</div>
            <div><strong>Entered total:</strong> {currency(month?.entered_total)}</div>
            {confirmModal === "empty-lock" && (
              <div className="alert alert-warning mt-3 mb-0">This month has an empty roster. Explicit confirmation is required.</div>
            )}
          </div>
          <div className="modal-footer bg-light">
            <button className="btn btn-secondary" type="button" onClick={() => setConfirmModal("")}>Cancel</button>
            <button className="btn btn-success" type="button" onClick={handleLock}>Confirm lock</button>
          </div>
        </Modal>
      ) : null}

      {confirmModal === "import" && (
        <Modal title="Import TDS workbook" onClose={() => { if (!importing) setConfirmModal(""); }}>
          <div className="modal-body">
            <p>Payroll period: {periodLabel(period)}. Upload the completed template with the entire roster.</p>
            <label className="form-label text-body" htmlFor="tds-import-file">Excel workbook (.xlsx, maximum 10 MB)</label>
            <input id="tds-import-file" className="form-control" type="file" accept=".xlsx" disabled={importing} onChange={(event) => { setImportFile(event.target.files?.[0] || null); setImportError(null); }} />
            {importFile && <div className="form-text">Selected: {importFile.name}</div>}
            {importError && (
              <div className="alert alert-danger mt-3" role="alert">
                <div>{importError.error}</div>
                {importError.conflict && <div>Refresh the roster and download a new template before retrying.</div>}
                {importError.rowErrors?.length > 0 && (
                  <ul className="mb-0 mt-2">{importError.rowErrors.map((row, index) => <li key={`${row.row}-${index}`}>Row {row.row}{row.employee_code ? ` (${row.employee_code})` : ""}: {row.error}</li>)}</ul>
                )}
              </div>
            )}
          </div>
          <div className="modal-footer bg-light">
            <button type="button" className="btn btn-secondary" disabled={importing} onClick={() => setConfirmModal("")}>Cancel</button>
            <button type="button" className="btn btn-primary" disabled={importing || !importFile} onClick={handleImport}>{importing ? "Importing..." : "Import"}</button>
          </div>
        </Modal>
      )}

      {confirmModal === "unlock" && (
        <Modal title="Unlock locked TDS month" onClose={() => setConfirmModal("")}>
          <div className="modal-body">
            <div className="alert alert-warning">
              Edits require validation and relocking. This action does not silently update generated payslips.
            </div>
            <label className="form-label text-body" htmlFor="tds-unlock-reason">Unlock reason (required)</label>
            <textarea id="tds-unlock-reason" className="form-control" value={unlockReason} onChange={(event) => setUnlockReason(event.target.value)} />
          </div>
          <div className="modal-footer bg-light">
            <button className="btn btn-secondary" type="button" onClick={() => setConfirmModal("")}>Cancel</button>
            <button className="btn btn-warning" type="button" onClick={handleUnlock}>Unlock month</button>
          </div>
        </Modal>
      )}
    </>
  );
};

const ReconciliationWorkspace = ({ fy, setFy }) => {
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(false);
  const [submitModal, setSubmitModal] = useState(false);
  const [submitEmployee, setSubmitEmployee] = useState(null);
  const [employeeSearch, setEmployeeSearch] = useState("");
  const [employeeOptions, setEmployeeOptions] = useState([]);
  const [employeeError, setEmployeeError] = useState("");
  const [throughPeriod, setThroughPeriod] = useState(periodOptions(fy)[0]);
  const [confirmedTotal, setConfirmedTotal] = useState("");
  const [varianceReason, setVarianceReason] = useState("");
  const [reviewModal, setReviewModal] = useState(null);
  const [reviewAction, setReviewAction] = useState("");
  const [reviewNote, setReviewNote] = useState("");

  useEffect(() => {
    setThroughPeriod(periodOptions(fy)[0]);
  }, [fy]);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    try {
      const response = await listTdsReconciliations({
        fy_start_year: fy,
        ...(status ? { status } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
      });
      setRequests(response?.data || []);
    } catch (error) {
      toast.error(getError(error, "Failed to load reconciliation requests."));
      setRequests([]);
    } finally {
      setLoading(false);
    }
  }, [fy, status, search]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  useEffect(() => {
    const searchTerm = employeeSearch.trim();
    if (searchTerm.length < 2) {
      setEmployeeOptions([]);
      setEmployeeError("");
      return;
    }
    let active = true;
    setEmployeeOptions([]);
    const timeout = window.setTimeout(async () => {
      try {
        const response = await searchActiveEmployees(searchTerm);
        if (active) {
          setEmployeeOptions(response?.employees || []);
          setEmployeeError("");
        }
      } catch (error) {
        if (active) {
          setEmployeeOptions([]);
          setEmployeeError(getError(error, "Unable to search employees."));
        }
      }
    }, 300);
    return () => { active = false; window.clearTimeout(timeout); };
  }, [employeeSearch]);

  const submit = async () => {
    if (!submitEmployee) {
      toast.error("Select an employee.");
      return;
    }
    if (!decimalPattern.test(confirmedTotal)) {
      toast.error("Confirmed total must be a non-negative decimal with at most two places.");
      return;
    }
    try {
      await submitTdsReconciliation({
        employee_id: submitEmployee.id || submitEmployee.employee_id,
        through_period: throughPeriod,
        finance_confirmed_total: confirmedTotal,
        variance_reason: varianceReason,
      });
      toast.success("TDS reconciliation submitted.");
      setSubmitModal(false);
      setConfirmedTotal("");
      setVarianceReason("");
      await loadRequests();
    } catch (error) {
      toast.error(getError(error, "Failed to submit reconciliation."));
    }
  };

  const review = async () => {
    if (reviewAction === "REJECT" && !reviewNote.trim()) {
      toast.error("A review note is required when rejecting.");
      return;
    }
    try {
      await reviewTdsReconciliation(reviewAction, reviewModal.id, reviewNote.trim());
      toast.success(`Reconciliation ${reviewAction === "APPROVE" ? "approved" : "rejected"}.`);
      setReviewModal(null);
      setReviewNote("");
      await loadRequests();
    } catch (error) {
      toast.error(getError(error, "Failed to review reconciliation."));
    }
  };

  return (
    <>
      <form className="row g-2 align-items-end mb-3" onSubmit={(event) => { event.preventDefault(); loadRequests(); }}>
        <div className="col-12 col-md-3">
          <label className="form-label mb-1 text-body" htmlFor="tds-reconciliation-fy">Financial year</label>
          <select id="tds-reconciliation-fy" className="form-select" value={fy} onChange={(event) => setFy(Number(event.target.value))}>
            {[fy - 2, fy - 1, fy, fy + 1].map((year) => (
              <option key={year} value={year}>{fyLabel(year)}</option>
            ))}
          </select>
        </div>
        <div className="col-12 col-md-3">
          <label className="form-label mb-1 text-body" htmlFor="tds-reconciliation-status">Status</label>
          <select id="tds-reconciliation-status" className="form-select" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">All statuses</option>
            {reconciliationStatuses.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </div>
        <div className="col-12 col-md-4">
          <label className="form-label mb-1 text-body" htmlFor="tds-reconciliation-search">Employee</label>
          <input id="tds-reconciliation-search" className="form-control" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Code or name" />
        </div>
        <div className="col-auto">
          <button type="button" className="btn btn-primary" onClick={() => setSubmitModal(true)}>Submit reconciliation</button>
        </div>
      </form>

      {loading ? (
        <div className="text-center py-5"><CircularProgress size={28} /></div>
      ) : (
        <div className="table-responsive">
          <table className="table table-bordered table-hover align-middle">
            <thead className="table-light"><tr><th>Employee</th><th>Version</th><th>Through</th><th>Locked snapshot</th><th>Confirmed</th><th>Variance</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              {requests.map((request) => (
                <tr key={request.id}>
                  <td>{request.employee_name || request.emp_code || request.employee_id}</td>
                  <td>{request.version_no}</td><td>{request.through_period}</td>
                  <td>{currency(request.locked_monthly_total_snapshot)}</td>
                  <td>{currency(request.finance_confirmed_total)}</td>
                  <td>{currency(request.variance_amount)}</td>
                  <td><span className={`badge ${request.status_code === "P" || request.status_name === "Pending" ? "bg-warning text-dark" : request.status_code === "A" || request.status_name === "Approved" ? "bg-success" : request.status_code === "R" || request.status_name === "Rejected" ? "bg-danger" : "bg-secondary"}`}>{request.status_name || request.status_code}</span></td>
                  <td>
                    {(request.status_code === "P" || request.status_name === "Pending") && (
                      <div className="d-flex gap-2">
                        <button type="button" className="btn btn-sm btn-success" onClick={() => { setReviewModal(request); setReviewAction("APPROVE"); }}>Approve</button>
                        <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => { setReviewModal(request); setReviewAction("REJECT"); }}>Reject</button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {!requests.length && <tr><td colSpan="8" className="text-center py-4 text-muted">No reconciliation requests.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {submitModal && (
        <Modal title="Submit TDS reconciliation" onClose={() => setSubmitModal(false)} size="modal-lg">
          <div className="modal-body">
            <label className="form-label text-body" htmlFor="tds-submit-employee">Employee</label>
            <Autocomplete
              id="tds-submit-employee"
              options={employeeOptions}
              getOptionLabel={employeeLabel}
              value={submitEmployee}
              onChange={(_, value) => setSubmitEmployee(value)}
              inputValue={employeeSearch}
              onInputChange={(_, value) => setEmployeeSearch(value)}
              isOptionEqualToValue={(option, value) => String(option.id || option.employee_id) === String(value.id || value.employee_id)}
              componentsProps={{ popper: { sx: { zIndex: 11002 } }, paper: { sx: { backgroundColor: "#fff", color: "#212529" } } }}
              noOptionsText={employeeError || (employeeSearch.trim().length < 2 ? "Enter at least 2 characters to search" : "No employees found")}
              renderOption={(props, option) => {
                const { key, ...optionProps } = props;
                return <li key={key} {...optionProps}>{employeeLabel(option)}</li>;
              }}
              renderInput={(params) => <TextField {...params} placeholder="Search employee code or name" size="small" sx={employeeInputStyle} />}
            />
            {employeeError && <div className="text-danger mt-1" role="alert">{employeeError}</div>}
            <div className="row g-3 mt-1">
              <div className="col-md-6">
                <label className="form-label text-body" htmlFor="tds-through-period">Through payroll period</label>
                <select id="tds-through-period" className="form-select" value={throughPeriod} onChange={(event) => setThroughPeriod(event.target.value)}>
                  {periodOptions(fy).map((value) => <option key={value} value={value}>{periodLabel(value)}</option>)}
                </select>
              </div>
              <div className="col-md-6">
                <label className="form-label text-body" htmlFor="tds-confirmed-total">Finance confirmed total</label>
                <input id="tds-confirmed-total" className="form-control" inputMode="decimal" value={confirmedTotal} onChange={(event) => setConfirmedTotal(event.target.value)} />
              </div>
              <div className="col-12">
                <label className="form-label text-body" htmlFor="tds-variance-reason">Variance reason (required for a non-zero variance)</label>
                <textarea id="tds-variance-reason" className="form-control" value={varianceReason} onChange={(event) => setVarianceReason(event.target.value)} />
              </div>
            </div>
          </div>
          <div className="modal-footer bg-light">
            <button className="btn btn-secondary" type="button" onClick={() => setSubmitModal(false)}>Cancel</button>
            <button className="btn btn-primary" type="button" onClick={submit}>Submit</button>
          </div>
        </Modal>
      )}

      {reviewModal && (
        <Modal title={`${reviewAction === "APPROVE" ? "Approve" : "Reject"} reconciliation`} onClose={() => setReviewModal(null)}>
          <div className="modal-body">
            {reviewAction === "REJECT" && <div className="alert alert-warning">A review note is required for rejection.</div>}
            <label className="form-label text-body" htmlFor="tds-review-note">Review note</label>
            <textarea id="tds-review-note" className="form-control" value={reviewNote} onChange={(event) => setReviewNote(event.target.value)} />
          </div>
          <div className="modal-footer bg-light">
            <button className="btn btn-secondary" type="button" onClick={() => setReviewModal(null)}>Cancel</button>
            <button className={`btn ${reviewAction === "APPROVE" ? "btn-success" : "btn-danger"}`} type="button" onClick={review}>
              {reviewAction === "APPROVE" ? "Approve" : "Reject"}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
};

export default TdsDeductions;
