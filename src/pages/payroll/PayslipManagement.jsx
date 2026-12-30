import { lazy, Suspense, useContext, useMemo, useRef, useState } from "react";
import { Box, Tab, Tabs } from "@mui/material";
import { useSearchParams } from "react-router-dom";
import "bootstrap/dist/css/bootstrap.min.css";
import { toast } from "react-hot-toast";
import Header from "../../components/Header";
import { formatDisplayDateTime, formatDisplayMonth } from "../../utils/dateFormat";
import {
  downloadPayslipPdf,
  getPayslipDetails,
  listPayslips,
  lockPayslips,
  refreshPayslips,
  unlockPayslips,
} from "../../services/hr/payslipService";
import { AppContext } from "../../context/AppContext";

const PayrollAnalytics = lazy(() => import("./PayrollAnalytics"));

const currentMonth = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};

const getErrorMessage = (error, fallback) =>
  error?.response?.data?.error ||
  error?.response?.data?.message ||
  error?.message ||
  fallback;

const formatPeriod = (period) => {
  if (!period || !/^\d{4}-\d{2}-\d{2}$/.test(period)) return period || "—";
  const [year, month] = period.split("-");
  return `${new Date(Number(year), Number(month) - 1, 1).toLocaleString("en-IN", {
    month: "long",
  })} ${year}`;
};

const statusClass = (status) =>
  status === "LOCKED" ? "badge bg-secondary" : "badge bg-success";

const resultLabel = (record) =>
  record.employee_name ||
  record.employee_code ||
  `Payslip #${record.payslip_id}`;

const countValue = (data, key) => {
  const value = Number(data?.[key]);
  return Number.isFinite(value) ? value : "—";
};

const detailValue = (value, key = "") => {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.length ? value.map((item) => detailValue(item, key)).join(", ") : "—";
  if (typeof value === "object") return JSON.stringify(value);
  if (/(^|_)(payroll|source)_period$|_from_period$|_to_period$|^through_period$/.test(key)) {
    return formatDisplayMonth(value);
  }
  if (/(^|_)(date|time|at)$|_date$|_at$/.test(key) || /effective_(from|to)$/.test(key)) {
    return formatDisplayDateTime(value);
  }
  return String(value);
};

const detailLabel = (key) =>
  String(key)
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

const identifierAcronyms = new Set(["ESI", "HRA", "PAN", "PF", "TDS", "UAN"]);

const displayIdentifier = (value) => {
  if (typeof value !== "string" || !value.trim()) return detailValue(value);
  return value
    .replace(/_/g, " ")
    .split(/\s+/)
    .map((word) => {
      const upperWord = word.toUpperCase();
      return identifierAcronyms.has(upperWord)
        ? upperWord
        : `${word.charAt(0).toUpperCase()}${word.slice(1).toLowerCase()}`;
    })
    .join(" ");
};

const getRecordEntries = (record, excludedKeys = []) => {
  if (!record || typeof record !== "object" || Array.isArray(record)) return [];
  const excluded = new Set(excludedKeys.filter(Boolean).map((key) => key.toLowerCase()));
  return Object.entries(record).filter(
    ([key, value]) => value !== undefined && !excluded.has(key.toLowerCase())
  );
};

const RecordFields = ({ title, record, excludedKeys = [] }) => {
  const fields = getRecordEntries(record, excludedKeys);
  return (
    <section className="mb-4">
      <h6 className="border-bottom pb-2">{title}</h6>
      {fields.length ? (
        <div className="row g-2">
          {fields.map(([key, value]) => (
            <div className="col-12 col-sm-6 col-lg-4" key={key}>
              <div className="border rounded p-2 h-100 bg-light">
                <div className="text-muted small">{detailLabel(key)}</div>
                <div className="fw-semibold text-break">{detailValue(value, key)}</div>
              </div>
            </div>
          ))}
        </div>
      ) : <div className="text-muted">No record returned.</div>}
    </section>
  );
};

const versionNumber = (version) =>
  version.version_no ?? version.version_number ?? version.version;

const snapshotLinesKey = (version) =>
  ["snapshot_lines", "lines", "snapshot_line_items", "payslip_lines", "line_items"].find(
    (key) => Array.isArray(version?.[key])
  ) ||
  Object.keys(version || {}).find(
    (key) => /line/i.test(key) && Array.isArray(version[key])
  );

const snapshotLines = (version) => {
  const key = snapshotLinesKey(version);
  return key ? version[key] : [];
};

const sortVersionsNewestFirst = (versions) =>
  [...versions].sort((first, second) => {
    const firstNumber = Number(versionNumber(first));
    const secondNumber = Number(versionNumber(second));
    if (Number.isFinite(firstNumber) && Number.isFinite(secondNumber) && firstNumber !== secondNumber) {
      return secondNumber - firstNumber;
    }
    const firstDate = Date.parse(first.locked_at || first.lock_time || first.created_at || "");
    const secondDate = Date.parse(second.locked_at || second.lock_time || second.created_at || "");
    if (Number.isFinite(firstDate) && Number.isFinite(secondDate)) return secondDate - firstDate;
    return 0;
  });

const PayslipDetailsModal = ({
  target,
  details,
  loading,
  error,
  onClose,
  onRetry,
  onDownload,
  downloadingId,
}) => {
  if (!target) return null;

  const employee = details?.employee;
  const salary = details?.salary || {};
  const components = Array.isArray(salary.components) ? salary.components : [];
  const diagnostics = Array.isArray(details?.diagnostics) ? details.diagnostics : [];
  const blockers = Array.isArray(details?.blockers) ? details.blockers : [];
  const versions = sortVersionsNewestFirst(
    Array.isArray(details?.versions) ? details.versions : []
  );

  return (
    <div className="modal d-block" tabIndex="-1" style={{ background: "rgba(0,0,0,0.5)", zIndex: 11001 }}>
      <div
        className="modal-dialog modal-xl modal-dialog-centered modal-dialog-scrollable"
        role="dialog"
        aria-modal="true"
        aria-label={`Payslip details for ${target.employee_name || target.employee_code || target.payslip_id}`}
      >
        <div className="modal-content text-dark" style={{ maxHeight: "calc(100vh - 2rem)" }}>
          <div className="modal-header bg-light">
            <h2 className="modal-title fs-5 fw-semibold">
              Payslip Details — {target.employee_code || "—"} {target.employee_name || ""}
            </h2>
            <button type="button" className="btn-close" aria-label="Close" onClick={onClose} />
          </div>
          {loading ? (
            <div className="modal-body text-center py-5" role="status">
              <div className="spinner-border text-primary" aria-label="Loading payslip details" />
              <div className="mt-2">Loading payslip details…</div>
            </div>
          ) : error ? (
            <div className="modal-body">
              <div className="alert alert-danger" role="alert">{error}</div>
              <button type="button" className="btn btn-outline-primary" onClick={onRetry}>
                Retry
              </button>
            </div>
          ) : details ? (
            <div className="modal-body">
              <RecordFields
                title="Employee"
                record={employee}
                excludedKeys={[
                  "id",
                  "employee_id",
                  "emp_id",
                  "status_id",
                  "emp_status_id",
                  "employee_status_id",
                ]}
              />

              <h5 className="border-bottom pb-2">Salary</h5>
              <RecordFields
                title="Salary record"
                record={salary.record}
                excludedKeys={["id", "salary_id"]}
              />
              <RecordFields
                title="Salary components record"
                record={salary.components_record}
                excludedKeys={["id", "salary_components_id", "salary_component_id"]}
              />
              <section className="mb-4">
                <h6 className="border-bottom pb-2">Salary components</h6>
                <div className="table-responsive">
                  <table className="table table-sm table-bordered align-middle">
                    <thead className="table-light">
                      <tr>
                        <th>Component</th>
                        <th>Status</th>
                        <th>Category</th>
                      </tr>
                    </thead>
                    <tbody>
                      {components.length ? components.map((component, index) => (
                        <tr key={component.component_id || component.id || index}>
                          <td>{displayIdentifier(
                            component.component_name ||
                            component.name ||
                            component.component_code ||
                            component.code ||
                            component.component
                          )}</td>
                          <td>{detailValue(component.status)}</td>
                          <td>{displayIdentifier(component.category)}</td>
                        </tr>
                      )) : (
                        <tr><td colSpan="3" className="text-center text-muted">No salary components returned.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="mb-4">
                <h5 className="border-bottom pb-2">Readiness diagnostics</h5>
                <div className="table-responsive">
                  <table className="table table-sm table-bordered align-middle">
                    <thead className="table-light">
                      <tr>
                        <th>Component</th>
                        <th>Status</th>
                        <th>Message</th>
                      </tr>
                    </thead>
                    <tbody>
                      {diagnostics.length ? diagnostics.map((diagnostic, index) => (
                        <tr key={`${diagnostic.source}-${diagnostic.component}-${index}`}>
                          <td>{displayIdentifier(diagnostic.component)}</td>
                          <td>{detailValue(diagnostic.status)}</td>
                          <td>{detailValue(diagnostic.message)}</td>
                        </tr>
                      )) : (
                        <tr><td colSpan="3" className="text-center text-muted">No diagnostics returned.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="mb-4">
                <h5 className="border-bottom pb-2">Blockers</h5>
                {blockers.length ? (
                  <ul className="mb-0">
                    {blockers.map((blocker, index) => (
                      <li key={`${blocker.source}-${blocker.code}-${index}`}>
                        <strong>{displayIdentifier(blocker.source)}</strong>: {detailValue(blocker.message)}
                      </li>
                    ))}
                  </ul>
                ) : <div className="text-muted">No blockers returned.</div>}
              </section>

              <section>
                <h5 className="border-bottom pb-2">Saved snapshot versions</h5>
                <div className="alert alert-info py-2">
                  Version values below are saved snapshot data, distinct from current salary and source records.
                </div>
                {versions.length ? versions.map((version, index) => {
                  const lines = snapshotLines(version);
                  const versionId = version.snapshot_id || version.id || index;
                  return (
                    <section className="border rounded p-3 mb-3" key={versionId}>
                      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                        <h6 className="mb-0 fw-semibold">
                          Version {detailValue(versionNumber(version))}
                        </h6>
                        {version.snapshot_id && (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-primary"
                            disabled={downloadingId !== null}
                            onClick={() => onDownload({
                              payslip_id: target.payslip_id,
                              snapshot_id: version.snapshot_id,
                            })}
                          >
                            {downloadingId === version.snapshot_id ? "PDF…" : "Download PDF"}
                          </button>
                        )}
                      </div>
                      <RecordFields
                        title="Saved snapshot values"
                        record={version}
                        excludedKeys={[
                          "id",
                          "snapshot_id",
                          "employee_id",
                          "salary_id",
                          "salary_components_id",
                          "salary_component_id",
                          "attendance_approval_id",
                          "employee_details",
                          "lines",
                          "snapshot_lines",
                          "snapshot_line_items",
                          "payslip_lines",
                          "line_items",
                          snapshotLinesKey(version),
                        ]}
                      />
                      <h6>Snapshot lines</h6>
                      {lines.length ? (
                        <div className="table-responsive">
                          <table className="table table-sm table-bordered align-middle">
                            <thead className="table-light">
                              <tr>
                                <th>Type</th>
                                <th>Source</th>
                                <th>Name</th>
                                <th>Monthly amount</th>
                                <th>Calculation basis</th>
                                <th>Calculated amount</th>
                              </tr>
                            </thead>
                            <tbody>
                              {lines.map((line, lineIndex) => (
                                <tr key={line.id || line.line_id || lineIndex}>
                                  <td>{displayIdentifier(line.line_type)}</td>
                                  <td>{displayIdentifier(line.source_type)}</td>
                                  <td>{detailValue(line.line_name)}</td>
                                  <td>{detailValue(line.monthly_amount)}</td>
                                  <td>{displayIdentifier(line.calculation_basis)}</td>
                                  <td>{detailValue(line.calculated_amount ?? line.amount)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : <div className="text-muted mb-3">No snapshot lines returned.</div>}
                    </section>
                  );
                }) : <div className="text-muted">No saved snapshot versions returned.</div>}
              </section>
            </div>
          ) : (
            <div className="modal-body text-muted">No payslip detail data returned.</div>
          )}
          <div className="modal-footer bg-light">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Close</button>
          </div>
        </div>
      </div>
    </div>
  );
};

const PayslipManagement = () => {
  const { can } = useContext(AppContext);
  const [searchParams, setSearchParams] = useSearchParams();
  const [month, setMonth] = useState(currentMonth);
  const [loadedMonth, setLoadedMonth] = useState("");
  const [roster, setRoster] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [downloadingId, setDownloadingId] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [operationError, setOperationError] = useState("");
  const [operationResult, setOperationResult] = useState(null);
  const [unlockOpen, setUnlockOpen] = useState(false);
  const [unlockIds, setUnlockIds] = useState([]);
  const [unlockReason, setUnlockReason] = useState("");
  const [detailsTarget, setDetailsTarget] = useState(null);
  const [details, setDetails] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState("");
  const detailsRequest = useRef(0);

  const payrollPeriod = `${month}-01`;
  const rows = useMemo(
    () => (Array.isArray(roster?.data) ? roster.data : []),
    [roster]
  );
  const isStale = Boolean(roster && (loadedMonth !== month || loadError));
  const selectedRows = useMemo(
    () => rows.filter((row) => selectedIds.includes(String(row.payslip_id))),
    [rows, selectedIds]
  );
  const selectedOpenIds = selectedRows
    .filter((row) => row.status === "OPEN")
    .map((row) => row.payslip_id);
  const selectedLocked = selectedRows.filter((row) => row.status === "LOCKED");
  const hasOpenRows = rows.some((row) => row.status === "OPEN");
  const blockedCount = (operationResult?.results || []).filter(
    (result) => result.result === "BLOCKED"
  ).length;

  const loadRoster = async () => {
    setLoading(true);
    setLoadError("");
    try {
      const response = await listPayslips(payrollPeriod);
      if (
        !response ||
        !Array.isArray(response.data) ||
        !Number.isFinite(Number(response.total))
      ) {
        throw new Error("The server returned an incomplete payslip roster.");
      }
      setRoster(response);
      setLoadedMonth(month);
      setSelectedIds([]);
      return true;
    } catch (error) {
      const message = getErrorMessage(error, "Unable to load payslips. Check your connection and try again.");
      setLoadError(message);
      toast.error(message);
      return false;
    } finally {
      setLoading(false);
    }
  };

  const loadDetails = async (target) => {
    const requestId = ++detailsRequest.current;
    setDetailsTarget(target);
    setDetails(null);
    setDetailsError("");
    setDetailsLoading(true);
    try {
      const response = await getPayslipDetails(target.payslip_id);
      if (requestId !== detailsRequest.current) return;
      if (!response?.data || typeof response.data !== "object") {
        throw new Error("Payslip details were not returned by the server.");
      }
      setDetails(response.data);
    } catch (error) {
      if (requestId !== detailsRequest.current) return;
      setDetailsError(getErrorMessage(error, "Unable to load payslip details. Check your connection and try again."));
    } finally {
      if (requestId === detailsRequest.current) setDetailsLoading(false);
    }
  };

  const closeDetails = () => {
    detailsRequest.current += 1;
    setDetailsTarget(null);
    setDetails(null);
    setDetailsError("");
    setDetailsLoading(false);
  };

  const runOperation = async (operation, successMessage, countFields, requireResults = false) => {
    setSubmitting(true);
    setOperationError("");
    let requestSucceeded = false;
    try {
      const response = await operation();
      requestSucceeded = true;
      const data = response?.data;
      if (
        !data ||
        typeof data !== "object" ||
        Array.isArray(data) ||
        countFields.some((field) => !Number.isFinite(Number(data[field]))) ||
        (requireResults && !Array.isArray(data.results))
      ) {
        throw new Error("The server returned an incomplete payslip operation response.");
      }
      setOperationResult(data);
      toast.success(successMessage(response, data));
      await loadRoster();
      return true;
    } catch (error) {
      const message = getErrorMessage(error, "Payslip request failed. Check your connection and try again.");
      setOperationError(message);
      toast.error(message);
      if (requestSucceeded) await loadRoster();
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const handleRefresh = async () => {
    if (
      !window.confirm(
        `Create or refresh payslips for ${formatPeriod(payrollPeriod)}? This adds missing eligible rows and does not replace existing payslips.`
      )
    ) {
      return;
    }
    await runOperation(
      () => refreshPayslips(payrollPeriod),
      (response, data) =>
        `${response?.message || "Payslip roster refreshed."} Created: ${countValue(data, "created_count")}; already existing: ${countValue(data, "existing_count")}.`,
      ["created_count", "existing_count"]
    );
  };

  const handleLock = (ids) =>
    runOperation(
      () => lockPayslips(payrollPeriod, ids),
      (_, data) =>
        `Lock processing complete. Locked: ${countValue(data, "locked_count")}; blocked: ${countValue(data, "blocked_count")}; unchanged: ${countValue(data, "unchanged_count")}.`,
      ["locked_count", "blocked_count", "unchanged_count"],
      true
    );

  const handleUnlock = async (event) => {
    event.preventDefault();
    if (!unlockReason.trim()) {
      toast.error("A reason is required to unlock payslips.");
      return;
    }
    if (unlockReason.trim().length > 1000) {
      toast.error("The unlock reason must be at most 1000 characters.");
      return;
    }
    const ids = unlockIds
      .map((id) => rows.find((row) => String(row.payslip_id) === String(id))?.payslip_id)
      .filter((id) => id !== undefined);
    if (!ids.length) {
      toast.error("Select at least one locked payslip.");
      return;
    }

    const succeeded = await runOperation(
      () => unlockPayslips(ids, unlockReason.trim()),
      (_, data) =>
        `Unlock processing complete. Unlocked: ${countValue(data, "unlocked_count")}; unchanged: ${countValue(data, "unchanged_count")}.`,
      ["unlocked_count", "unchanged_count"],
      true
    );
    if (!succeeded) return;
    window.dispatchEvent(new CustomEvent("payslips-unlocked", {
      detail: { payroll_period: payrollPeriod },
    }));
    setUnlockOpen(false);
    setUnlockReason("");
    setUnlockIds([]);
  };

  const openUnlock = (ids) => {
    setUnlockIds(ids.map(String));
    setUnlockReason("");
    setUnlockOpen(true);
  };

  const toggleSelected = (id) => {
    setSelectedIds((current) =>
      current.includes(String(id))
        ? current.filter((value) => value !== String(id))
        : [...current, String(id)]
    );
  };

  const toggleAll = () => {
    const visibleIds = rows.map((row) => String(row.payslip_id));
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
    setSelectedIds(allSelected ? [] : visibleIds);
  };

  const handlePdf = async (row) => {
    setDownloadingId(row.payslip_id);
    setOperationError("");
    try {
      const { blob, filename } = await downloadPayslipPdf(
        row.payslip_id,
        row.snapshot_id
      );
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
    } catch (error) {
      const message = getErrorMessage(error, "Unable to download the payslip. Check your connection and try again.");
      setOperationError(message);
      toast.error(message);
    } finally {
      setDownloadingId(null);
    }
  };

  const allSelected = rows.length > 0 && rows.every(
    (row) => selectedIds.includes(String(row.payslip_id))
  );
  const actionsDisabled =
    loading || submitting || downloadingId !== null || isStale || unlockOpen;
  const analyticsActive = searchParams.get("view") === "analytics";

  return (
    <Box m="20px">
      <Header
        title={analyticsActive ? "Payroll Analytics" : "Payslip Management"}
        subtitle={analyticsActive
          ? "Analyze locked payroll snapshots, costs, and employee history"
          : "Create, review, and manage monthly payslips"}
      />
      <div className="container-fluid bg-white rounded shadow-sm text-dark mt-4 p-3">
        <Tabs
          value={analyticsActive ? 1 : 0}
          onChange={(_, value) => {
            const next = new URLSearchParams(searchParams);
            if (value === 1) next.set("view", "analytics");
            else next.delete("view");
            setSearchParams(next);
          }}
          variant="scrollable"
          scrollButtons="auto"
          allowScrollButtonsMobile
          aria-label="Payslip sections"
          sx={{
            "& .MuiTab-root": {
              color: "#495057",
              fontWeight: 600,
              textTransform: "none",
              minWidth: 0,
              px: 2,
            },
            "& .MuiTab-root.Mui-selected": { color: "#212529" },
            "& .MuiTabs-indicator": { backgroundColor: "#0d6efd" },
            "& .MuiTabs-scrollButtons": {
              color: "#495057",
              "&.Mui-disabled": { opacity: 0.3 },
            },
          }}
        >
          <Tab label={<span style={{ fontSize: "1rem" }}>Payslip Management</span>} />
          <Tab label={<span style={{ fontSize: "1rem" }}>Payroll Analytics</span>} />
        </Tabs>
        <div
          className="my-4"
          aria-hidden="true"
          style={{ borderTop: "1px solid #cbd5e1" }}
        />
      {!analyticsActive && <section className="text-dark">
        <div className="row g-2 align-items-end mb-3">
          <div className="col-12 col-sm-5 col-md-3">
            <label className="form-label mb-1" htmlFor="payslip-month">Payroll month</label>
            <input
              id="payslip-month"
              className="form-control"
              type="month"
              value={month}
              disabled={loading || submitting || unlockOpen}
              onChange={(event) => {
                setMonth(event.target.value);
                setOperationResult(null);
                setOperationError("");
                setLoadError("");
              }}
            />
          </div>
          <div className="col-12 col-sm-auto">
            <button
              type="button"
              className="btn btn-primary"
              disabled={!month || loading || submitting || unlockOpen}
              onClick={loadRoster}
            >
              {loading ? "Loading…" : "Load"}
            </button>
          </div>
          {can("payslip.prepare") && <div className="col-12 col-sm-auto">
            <button
              type="button"
              className="btn btn-outline-primary"
              disabled={!month || loading || submitting || unlockOpen}
              onClick={handleRefresh}
            >
              {submitting ? "Processing…" : "Create / Refresh Payslips"}
            </button>
          </div>}
        </div>

        {isStale && (
          <div className="alert alert-warning py-2" role="status">
            Showing stale payslip data{loadedMonth !== month ? ` from ${formatPeriod(`${loadedMonth}-01`)}` : ""}. Load the selected month to refresh the roster before taking action.
          </div>
        )}
        {loadError && <div className="alert alert-danger py-2" role="alert">{loadError}</div>}
        {operationError && <div className="alert alert-danger py-2" role="alert">{operationError}</div>}

        {operationResult && (
          <div className={`alert ${blockedCount ? "alert-warning" : "alert-success"} py-2`} role="status">
            <strong>Latest operation:</strong>{" "}
            {operationResult.payroll_period
              ? `Payroll period ${formatPeriod(operationResult.payroll_period)}. `
              : ""}
            {operationResult.locked_count !== undefined && (
              <>Locked {countValue(operationResult, "locked_count")}; blocked {countValue(operationResult, "blocked_count")}; unchanged {countValue(operationResult, "unchanged_count")}.</>
            )}
            {operationResult.unlocked_count !== undefined && (
              <>Unlocked {countValue(operationResult, "unlocked_count")}; unchanged {countValue(operationResult, "unchanged_count")}.</>
            )}
            {operationResult.created_count !== undefined && (
              <>Created {countValue(operationResult, "created_count")}; already existing {countValue(operationResult, "existing_count")}.</>
            )}
            {Array.isArray(operationResult.results) && operationResult.results.length > 0 && (
              <ul className="mb-0 mt-2">
                {operationResult.results.map((result) => (
                  <li key={`${result.payslip_id}-${result.result}`}>
                    <strong>{resultLabel(result)}:</strong> {result.result}
                    {Array.isArray(result.blockers) && result.blockers.length > 0 && (
                      <ul className="mb-1">
                        {result.blockers.map((blocker, index) => (
                          <li key={`${blocker.source}-${blocker.code}-${index}`}>
                            <strong>{displayIdentifier(blocker.source)}</strong>: {blocker.message}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {can("payslip.lock") && <div className="d-flex flex-wrap gap-2 align-items-center mb-3">
          <button
            type="button"
            className="btn btn-success"
            disabled={actionsDisabled || selectedOpenIds.length === 0}
            onClick={() => handleLock(selectedOpenIds)}
          >
            Lock selected{selectedOpenIds.length ? ` (${selectedOpenIds.length})` : ""}
          </button>
          <button
            type="button"
            className="btn btn-outline-secondary"
            disabled={actionsDisabled || selectedLocked.length === 0}
            onClick={() => openUnlock(selectedLocked.map((row) => row.payslip_id))}
          >
            Unlock selected{selectedLocked.length ? ` (${selectedLocked.length})` : ""}
          </button>
          <button
            type="button"
            className="btn btn-outline-success"
            disabled={actionsDisabled || !hasOpenRows}
            onClick={() => handleLock(undefined)}
          >
            Lock all open
          </button>
          {roster && (
            <span className="ms-sm-auto text-muted" aria-live="polite">
              {roster.total ?? rows.length} payslip{(roster.total ?? rows.length) === 1 ? "" : "s"}
            </span>
          )}
        </div>}

        {loading && (
          <div className="text-center text-muted py-4" role="status">
            <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
            Loading payslips…
          </div>
        )}
        {!loading && !roster && !loadError && (
          <div className="text-center text-muted py-5">
            Choose a payroll month and select Load to view payslips.
          </div>
        )}
        {!loading && !roster && loadError && (
          <div className="text-center text-muted py-4">Payslip roster is unavailable.</div>
        )}
        {!loading && roster && rows.length === 0 && (
          <div className="text-center text-muted py-5">
            No payslips found for {formatPeriod(`${loadedMonth}-01`)}. Create or refresh payslips to add missing eligible rows.
          </div>
        )}
        {!loading && roster && rows.length > 0 && (
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th scope="col" style={{ width: "44px" }}>
                    <input
                      type="checkbox"
                      className="form-check-input"
                      aria-label="Select all payslips"
                      checked={allSelected}
                      disabled={actionsDisabled}
                      onChange={toggleAll}
                    />
                  </th>
                  <th scope="col">Employee</th>
                  <th scope="col">Payroll month</th>
                  <th scope="col">Status</th>
                  <th scope="col">Readiness</th>
                  <th scope="col">Blockers</th>
                  <th scope="col">Snapshot version</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const isSelected = selectedIds.includes(String(row.payslip_id));
                  return (
                    <tr key={row.payslip_id}>
                      <td>
                        <input
                          type="checkbox"
                          className="form-check-input"
                          aria-label={`Select ${row.employee_code} ${row.employee_name}`}
                          checked={isSelected}
                          disabled={actionsDisabled}
                          onChange={() => toggleSelected(row.payslip_id)}
                        />
                      </td>
                      <td>
                        <div className="fw-semibold">{row.employee_code || "—"}</div>
                        <div>{row.employee_name || "—"}</div>
                      </td>
                      <td>{formatPeriod(row.payroll_period)}</td>
                      <td><span className={statusClass(row.status)}>{row.status}</span></td>
                      <td>
                        <span className={`badge ${row.readiness === "READY" ? "bg-success" : row.readiness === "LOCKED" ? "bg-secondary" : "bg-warning text-dark"}`}>
                          {row.status === "OPEN" && row.readiness === "PENDING" ? "Pending" : row.readiness}
                        </span>
                      </td>
                      <td>
                        {row.blockers?.length ? (
                          <ul className="mb-0 ps-3">
                            {row.blockers.map((blocker, index) => (
                              <li key={`${row.payslip_id}-${blocker.source}-${blocker.code}-${index}`}>
                                <strong>{displayIdentifier(blocker.source)}</strong>: {blocker.message}
                              </li>
                            ))}
                          </ul>
                        ) : <span className="text-muted">None</span>}
                      </td>
                      <td>{row.snapshot_version ?? "—"}</td>
                      <td>
                        <div className="d-flex flex-wrap gap-1">
                          {can("payslip.lock") && <button
                            type="button"
                            className="btn btn-sm btn-outline-primary"
                            disabled={actionsDisabled}
                            onClick={() => loadDetails(row)}
                          >
                            View Details
                          </button>}
                          {row.status === "LOCKED" ? (
                            <>
                              {can("payslip.lock") && <button
                                type="button"
                                className="btn btn-sm btn-outline-primary"
                                disabled={actionsDisabled || downloadingId === row.payslip_id}
                                onClick={() => handlePdf(row)}
                              >
                                {downloadingId === row.payslip_id ? "PDF…" : "PDF"}
                              </button>}
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-secondary"
                                disabled={actionsDisabled}
                                onClick={() => openUnlock([row.payslip_id])}
                              >
                                Unlock
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-success"
                              disabled={actionsDisabled}
                              onClick={() => handleLock([row.payslip_id])}
                            >
                              Lock
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>}

      {analyticsActive && (
        <Suspense fallback={<div className="container-fluid py-5 text-center text-muted">Loading payroll analytics…</div>}>
          <PayrollAnalytics
            onViewDetails={loadDetails}
            onDownload={handlePdf}
            downloadingId={downloadingId}
          />
        </Suspense>
      )}
      </div>

      {unlockOpen && (
        <div className="modal d-block" tabIndex="-1" style={{ background: "rgba(0,0,0,0.5)", zIndex: 11001 }}>
          <div className="modal-dialog modal-dialog-centered" role="dialog" aria-modal="true" aria-label="Unlock payslips">
            <form className="modal-content text-dark" onSubmit={handleUnlock}>
              <div className="modal-header bg-light">
                <h2 className="modal-title fs-5 fw-semibold">Unlock payslips</h2>
                <button type="button" className="btn-close" aria-label="Close" disabled={submitting} onClick={() => setUnlockOpen(false)} />
              </div>
              <div className="modal-body">
                <p>Unlock {unlockIds.length} selected payslip{unlockIds.length === 1 ? "" : "s"} for correction.</p>
                <label className="form-label" htmlFor="payslip-unlock-reason">Reason (required)</label>
                <textarea
                  id="payslip-unlock-reason"
                  className="form-control"
                  rows="4"
                  maxLength={1000}
                  required
                  value={unlockReason}
                  disabled={submitting}
                  onChange={(event) => setUnlockReason(event.target.value)}
                />
                <div className="form-text text-end">{unlockReason.length}/1000</div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-outline-secondary" disabled={submitting} onClick={() => setUnlockOpen(false)}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={submitting || !unlockReason.trim() || unlockReason.length > 1000}
                >
                  {submitting ? "Unlocking…" : "Unlock"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <PayslipDetailsModal
        target={detailsTarget}
        details={details}
        loading={detailsLoading}
        error={detailsError}
        onClose={closeDetails}
        onRetry={() => detailsTarget && loadDetails(detailsTarget)}
        onDownload={handlePdf}
        downloadingId={downloadingId}
      />
    </Box>
  );
};

export default PayslipManagement;
