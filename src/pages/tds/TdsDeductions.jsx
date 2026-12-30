import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { Autocomplete, Box, CircularProgress, Tab, Tabs, TextField } from "@mui/material";
import "bootstrap/dist/css/bootstrap.min.css";
import { toast } from "react-hot-toast";
import Header from "../../components/Header";
import { getEntityCombo } from "../../services/admin/entityService";
import { searchActiveEmployees } from "../../services/hr/employeeService";
import EmployeeFySummary from "./EmployeeFySummary";
import { formatDisplayDateTime, formatDisplayMonth } from "../../utils/dateFormat";
import {
  downloadTdsTemplate,
  changeTdsItemLocks,
  exportTdsMonth,
  getTdsMonth,
  getTdsItemHistory,
  importTdsWorkbook,
  listTdsReconciliations,
  lockTdsMonth,
  refreshTdsMonth,
  reviewTdsReconciliation,
  saveTdsAmount,
  submitTdsReconciliation,
  unlockTdsMonth,
} from "../../services/hr/tdsService";
import { AppContext } from "../../context/AppContext";

const decimalPattern = /^\d+(?:\.\d{1,2})?$/;
const reconciliationStatuses = ["PENDING", "APPROVED", "REJECTED", "SUPERSEDED"];

const getError = (error, fallback) =>
  error?.response?.data?.error ||
  error?.response?.data?.message ||
  (error?.response?.status === 500
    ? "The server encountered an unexpected error."
    : fallback);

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

const formatDate = formatDisplayDateTime;

const payslipLockMessage = "Unlock the employee’s payslip for this month before changing TDS.";
const isPayslipLocked = (item) => item?.payslip_locked === true;

const formatTimestamp = formatDisplayDateTime;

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
  const { can } = useContext(AppContext);
  const [month, setMonth] = useState(null);
  const [allMonthItems, setAllMonthItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [amountDrafts, setAmountDrafts] = useState({});
  const [reasons, setReasons] = useState({});
  const [confirmModal, setConfirmModal] = useState("");
  const [unlockReason, setUnlockReason] = useState("");
  const [importFile, setImportFile] = useState(null);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState(null);
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState([]);
  const [itemLockTargets, setItemLockTargets] = useState([]);
  const [itemLockAction, setItemLockAction] = useState("");
  const [itemUnlockReason, setItemUnlockReason] = useState("");
  const [itemLockError, setItemLockError] = useState("");
  const [itemLockBusy, setItemLockBusy] = useState(false);
  const [itemLockResult, setItemLockResult] = useState(null);
  const [historyTarget, setHistoryTarget] = useState(null);
  const [historyData, setHistoryData] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const historyRequestId = useRef(0);

  useEffect(() => {
    setImportFile(null);
    setImportError(null);
  }, [period]);

  const loadMonth = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        payroll_period: period,
        ...(entityId ? { entity_id: entityId } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
        ...(itemStatus ? { status: itemStatus } : {}),
      };
      const hasFilters = Boolean(entityId || search.trim() || itemStatus);
      const [response, allResponse] = await Promise.all([
        getTdsMonth(params),
        hasFilters ? getTdsMonth({ payroll_period: period }) : Promise.resolve(null),
      ]);
      const data = response?.data || null;
      setMonth(data);
      setAllMonthItems(allResponse?.data?.items || data?.items || []);
      setSelectedEmployeeIds([]);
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
      setAllMonthItems([]);
    } finally {
      setLoading(false);
    }
  }, [period, entityId, search, itemStatus]);

  useEffect(() => {
    if (period) loadMonth();
  }, [loadMonth, period]);

  useEffect(() => {
    const refreshAfterPayslipUnlock = (event) => {
      const unlockedPeriod = event?.detail?.payroll_period;
      if (period && (!unlockedPeriod || unlockedPeriod === period)) loadMonth();
    };
    window.addEventListener("payslips-unlocked", refreshAfterPayslipUnlock);
    return () => window.removeEventListener("payslips-unlocked", refreshAfterPayslipUnlock);
  }, [loadMonth, period]);

  const items = month?.items || [];
  const isAmountEntered = (item) => item.tds_amount !== null && item.tds_amount !== undefined;
  const hasValidEmployeeId = (item) => Number.isInteger(Number(item.employee_id)) && Number(item.employee_id) > 0;
  const lockedCount = allMonthItems.filter((item) => item.item_lock_status === "LOCKED").length;
  const unlockedPayslipLockedCount = allMonthItems.filter((item) =>
    item.item_lock_status === "LOCKED" && !isPayslipLocked(item)
  ).length;
  const missingCount = allMonthItems.filter((item) => item.item_status === "MISSING" || !isAmountEntered(item)).length;
  const employeeCount = allMonthItems.length;
  const selectedItems = items.filter((item) => selectedEmployeeIds.includes(Number(item.employee_id)));
  const canLockSelected = Boolean(
    selectedItems.length &&
    selectedItems.length === selectedEmployeeIds.length &&
    selectedItems.some((item) =>
      !isPayslipLocked(item) &&
      item.item_lock_status === "OPEN" &&
      isAmountEntered(item)
    )
  );
  const canUnlockSelected = Boolean(
    selectedItems.length &&
    selectedItems.length === selectedEmployeeIds.length &&
    selectedItems.some((item) => !isPayslipLocked(item) && item.item_lock_status === "LOCKED")
  );

  const showOperationResult = ({
    action,
    response,
    targetItems,
    title = "Employee TDS lock results",
    successCount,
    successLabel,
    results,
  }) => {
    const labelById = new Map(targetItems.map((item) => [
      Number(item.employee_id),
      `${item.employee_name || "Employee"}${item.emp_code ? ` (${item.emp_code})` : ""}`,
    ]));
    const skippedCount = Number(response?.skipped_count) || 0;
    setItemLockResult({
      action,
      title,
      message: response?.message || "",
      successCount,
      successLabel,
      skippedCount,
      results: (results || response?.results || []).map((result) => ({
        ...result,
        employeeLabel: labelById.get(Number(result.employee_id)) || `Employee ${result.employee_id}`,
      })),
    });
    setConfirmModal("item-result");
    if (Number(successCount) > 0) {
      toast.success(`${successLabel}: ${successCount}; ${skippedCount} skipped.`);
    } else if (successCount !== undefined) {
      toast.error(`No records were changed; ${skippedCount} skipped.`);
    } else {
      toast.success(response?.message || "TDS operation completed.");
    }
  };

  const showItemLockResult = (action, response, targetItems) => {
    const isUnlock = action.includes("unlock");
    const successCount = Number(isUnlock ? response?.unlocked_count : response?.locked_count) || 0;
    showOperationResult({
      action,
      response,
      targetItems,
      successCount,
      successLabel: isUnlock ? "Unlocked" : "Locked",
    });
  };

  const applyReturnedMonth = (data) => {
    if (!Array.isArray(data?.items)) return;
    setMonth(data);
    setAllMonthItems(data.items);
    const drafts = {};
    data.items.forEach((item) => {
      drafts[item.employee_id] =
        item.tds_amount === null || item.tds_amount === undefined
          ? ""
          : String(item.tds_amount);
    });
    setAmountDrafts(drafts);
  };

  const openItemLockModal = (action, targets) => {
    setItemLockAction(action);
    setItemLockTargets(targets.map((item) => ({
      employee_id: Number(item.employee_id),
      employee_name: item.employee_name,
      emp_code: item.emp_code,
    })));
    setItemUnlockReason("");
    setItemLockError("");
    setItemLockResult(null);
    setConfirmModal(action === "lock" || action === "lock_selected" ? "item-lock" : "item-unlock");
  };

  const toggleEmployeeSelection = (employeeId, checked) => {
    const id = Number(employeeId);
    if (!Number.isInteger(id) || id <= 0) return;
    if (checked) {
      if (selectedEmployeeIds.includes(id)) return;
      if (selectedEmployeeIds.length >= 500) {
        toast.error("Select no more than 500 employees at once.");
        return;
      }
      setSelectedEmployeeIds([...selectedEmployeeIds, id]);
      return;
    }
    setSelectedEmployeeIds(selectedEmployeeIds.filter((selectedId) => selectedId !== id));
  };

  const setAllVisibleSelected = (checked) => {
    if (checked && items.length > 500) {
      toast.error("Select employees individually; no more than 500 can be selected at once.");
      return;
    }
    if (checked && items.some((item) => !hasValidEmployeeId(item))) {
      toast.error("One or more employees have an invalid employee ID and cannot be selected.");
      return;
    }
    setSelectedEmployeeIds(checked ? items.map((item) => Number(item.employee_id)) : []);
  };

  const handleItemLock = async () => {
    const isUnlock = itemLockAction === "unlock" || itemLockAction === "unlock_selected";
    const employeeIds = itemLockTargets.map((item) => item.employee_id);
    if (
      !employeeIds.length ||
      employeeIds.length > 500 ||
      employeeIds.some((id) => !Number.isInteger(id) || id <= 0) ||
      new Set(employeeIds).size !== employeeIds.length
    ) {
      setItemLockError("Select between 1 and 500 employees.");
      return;
    }
    if (isUnlock && (!itemUnlockReason.trim() || itemUnlockReason.trim().length > 1000)) {
      setItemLockError(!itemUnlockReason.trim()
        ? "A reason is required to unlock TDS employee records."
        : "Reason must not exceed 1000 characters.");
      return;
    }
    setItemLockBusy(true);
    setItemLockError("");
    try {
      const payload = {
        action: itemLockAction,
        payroll_period: period,
        ...(itemLockAction.endsWith("_selected")
          ? { employee_ids: employeeIds }
          : { employee_id: employeeIds[0] }),
        ...(isUnlock ? { reason: itemUnlockReason.trim() } : {}),
      };
      const response = await changeTdsItemLocks(payload);
      showItemLockResult(itemLockAction, response, itemLockTargets);
      setSelectedEmployeeIds([]);
      await loadMonth();
    } catch (error) {
      setItemLockError(getError(error, "Failed to update employee TDS lock status."));
    } finally {
      setItemLockBusy(false);
    }
  };

  const loadItemHistory = async (target) => {
    if (!target) return;
    const requestId = ++historyRequestId.current;
    setHistoryLoading(true);
    setHistoryError("");
    try {
      const response = await getTdsItemHistory(period, target.employee_id);
      if (requestId !== historyRequestId.current) return;
      if (!Array.isArray(response?.data?.history)) {
        throw new Error("The TDS history response was invalid.");
      }
      setHistoryData(response.data);
    } catch (error) {
      if (requestId !== historyRequestId.current) return;
      setHistoryData(null);
      setHistoryError(getError(error, "Failed to load TDS record history."));
    } finally {
      if (requestId === historyRequestId.current) setHistoryLoading(false);
    }
  };

  const openItemHistory = (item) => {
    const target = {
      employee_id: Number(item.employee_id),
      employee_name: item.employee_name,
      emp_code: item.emp_code,
    };
    setHistoryTarget(target);
    setHistoryData(null);
    loadItemHistory(target);
  };

  const closeItemHistory = () => {
    historyRequestId.current += 1;
    setHistoryTarget(null);
    setHistoryData(null);
    setHistoryError("");
    setHistoryLoading(false);
  };

  const handleSave = async (item) => {
    if (isPayslipLocked(item)) {
      toast.error(payslipLockMessage);
      return;
    }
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
      applyReturnedMonth(response?.data);
      const skipped = Array.isArray(response?.skipped)
        ? response.skipped.map((result) => ({ ...result, status: "skipped" }))
        : [];
      if (skipped.length) {
        showOperationResult({
          action: "refresh",
          response,
          targetItems: allMonthItems,
          title: "TDS roster refresh results",
          results: skipped,
        });
      } else {
        toast.success(response?.message || "TDS month roster refreshed.");
      }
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
      applyReturnedMonth(response?.data);
      const skipped = Array.isArray(response?.skipped)
        ? response.skipped.map((result) => ({ ...result, status: "skipped" }))
        : [];
      showOperationResult({
        action: "import",
        response,
        targetItems: allMonthItems,
        title: "TDS workbook import results",
        successCount: Number(response?.imported_count) || 0,
        successLabel: "Imported",
        results: skipped,
      });
      setImportFile(null);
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
    setItemLockBusy(true);
    setItemLockError("");
    try {
      const response = await lockTdsMonth(period);
      applyReturnedMonth(response?.data);
      showItemLockResult("lock_all", response, allMonthItems);
      setSelectedEmployeeIds([]);
      await loadMonth();
    } catch (error) {
      setItemLockError(getError(error, "Failed to lock employee TDS records."));
    } finally {
      setItemLockBusy(false);
    }
  };

  const handleUnlock = async () => {
    if (!unlockReason.trim()) {
      setItemLockError("A reason is required to unlock TDS employee records.");
      return;
    }
    if (unlockReason.trim().length > 1000) {
      setItemLockError("Reason must not exceed 1000 characters.");
      return;
    }
    setItemLockBusy(true);
    setItemLockError("");
    try {
      const response = await unlockTdsMonth(period, unlockReason.trim());
      applyReturnedMonth(response?.data);
      showItemLockResult("unlock_all", response, allMonthItems);
      setSelectedEmployeeIds([]);
      setUnlockReason("");
      await loadMonth();
    } catch (error) {
      setItemLockError(getError(error, "Failed to unlock employee TDS records."));
    } finally {
      setItemLockBusy(false);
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

      {can("tds.manage") && <div className="d-flex flex-wrap gap-2 mb-3">
        <button
          type="button"
          className="btn btn-success"
          disabled={!canLockSelected || loading || itemLockBusy}
          onClick={() => openItemLockModal("lock_selected", selectedItems)}
        >
          Lock selected employees ({selectedEmployeeIds.length})
        </button>
        <button
          type="button"
          className="btn btn-outline-warning"
          disabled={!canUnlockSelected || loading || itemLockBusy}
          onClick={() => openItemLockModal("unlock_selected", selectedItems)}
        >
          Unlock selected employees ({selectedEmployeeIds.length})
        </button>
        <button type="button" className="btn btn-outline-primary" onClick={handleRefresh} disabled={!month || loading || itemLockBusy}>Refresh roster</button>
        <button type="button" className="btn btn-outline-secondary" onClick={() => downloadFile(() => downloadTdsTemplate(period))} disabled={!month || loading}>Download template</button>
        <button type="button" className="btn btn-outline-secondary" onClick={() => downloadFile(() => exportTdsMonth({ payroll_period: period, entity_id: entityId, search, status: itemStatus }))}>Export month</button>
        <button type="button" className="btn btn-primary" onClick={() => { setImportError(null); setConfirmModal("import"); }} disabled={!month || loading}>Import</button>
        <button type="button" className="btn btn-success" onClick={() => { setItemLockError(""); setConfirmModal("lock"); }} disabled={!month || loading || itemLockBusy}>Lock Month</button>
        <button
          type="button"
          className="btn btn-warning"
          onClick={() => { setItemLockError(""); setConfirmModal("unlock"); }}
          disabled={!month || unlockedPayslipLockedCount === 0 || loading || itemLockBusy}
          title={lockedCount > 0 && unlockedPayslipLockedCount === 0 ? payslipLockMessage : ""}
        >
          Unlock Month
        </button>
      </div>}

      {loading ? (
        <div className="text-center py-5"><CircularProgress size={28} /></div>
      ) : !month ? (
        <div className="alert alert-info">Create or refresh the month roster before entering TDS amounts.</div>
      ) : (
        <>
          <div className="d-flex flex-wrap gap-3 mb-3">
            <span><strong>Employee records locked:</strong> {lockedCount} of {employeeCount}</span>
            <span><strong>Employees:</strong> {employeeCount}</span>
            <span><strong>Missing:</strong> {missingCount}</span>
            <span><strong>Entered total:</strong> {currency(month.entered_total)}</span>
          </div>
          <div className="table-responsive">
            <table className="table table-bordered table-hover align-middle">
              <thead className="table-light">
                <tr>
                  <th>
                    <input
                      type="checkbox"
                      aria-label="Select all employees"
                      checked={items.length > 0 && items.length <= 500 && selectedEmployeeIds.length === items.length}
                      disabled={items.length === 0 || loading || items.length > 500 || items.some((item) => !hasValidEmployeeId(item))}
                      onChange={(event) => setAllVisibleSelected(event.target.checked)}
                    />
                  </th>
                  <th>Employee</th><th>Entity</th><th>Item status</th><th>TDS amount</th><th>Reason / save</th><th>Payslip lock</th><th>TDS lock</th><th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.item_id || item.employee_id}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Select employee ${item.employee_name || item.employee_id}`}
                        checked={selectedEmployeeIds.includes(Number(item.employee_id))}
                        disabled={loading || !hasValidEmployeeId(item)}
                        onChange={(event) => toggleEmployeeSelection(item.employee_id, event.target.checked)}
                      />
                    </td>
                    <td>{item.employee_name}<br /><small>{item.emp_code}</small></td>
                    <td>{item.entity_name || "—"}</td>
                    <td>
                      {item.item_status === "MISSING" || !isAmountEntered(item)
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
                          disabled={!can("tds.manage") || item.item_lock_status === "LOCKED" || isPayslipLocked(item)}
                          title={isPayslipLocked(item) ? payslipLockMessage : ""}
                          onChange={(event) => setAmountDrafts((drafts) => ({ ...drafts, [item.employee_id]: event.target.value }))}
                        />
                      </div>
                    </td>
                    <td style={{ minWidth: "240px" }}>
                      <div className="d-flex gap-2">
                        {isAmountEntered(item) && (
                          <input
                            className="form-control form-control-sm"
                            placeholder="Change reason"
                            value={reasons[item.employee_id] || ""}
                            disabled={!can("tds.manage") || item.item_lock_status === "LOCKED" || isPayslipLocked(item)}
                            onChange={(event) => setReasons((current) => ({ ...current, [item.employee_id]: event.target.value }))}
                          />
                        )}
                        {can("tds.manage") && <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          disabled={item.item_lock_status === "LOCKED" || isPayslipLocked(item)}
                          title={isPayslipLocked(item) ? payslipLockMessage : ""}
                          onClick={() => handleSave(item)}
                        >
                          Save
                        </button>}
                      </div>
                    </td>
                    <td>
                      <span className={`badge ${isPayslipLocked(item) ? "bg-warning text-dark" : "bg-success"}`}>
                        {isPayslipLocked(item) ? "Locked" : "Unlocked"}
                      </span>
                      {isPayslipLocked(item) && <small className="d-block text-warning-emphasis mt-1">{payslipLockMessage}</small>}
                    </td>
                    <td>
                      <span className={`badge ${item.item_lock_status === "LOCKED" ? "bg-warning text-dark" : item.item_lock_status === "OPEN" ? "bg-success" : "bg-secondary"}`}>
                        {item.item_lock_status || "UNKNOWN"}
                      </span>
                      {item.item_lock_status === "OPEN" && <small className="d-block text-muted">Not payroll-ready</small>}
                      {item.item_lock_status === "LOCKED" && (item.item_locked_by || item.item_locked_at) && (
                        <small className="d-block text-muted">
                          {item.item_locked_by ? `By ${item.item_locked_by}` : ""}
                          {item.item_locked_by && item.item_locked_at ? " · " : ""}
                          {item.item_locked_at ? formatDate(item.item_locked_at) : ""}
                        </small>
                      )}
                    </td>
                    <td>
                      <div className="d-flex flex-wrap gap-1">
                        {can("tds.manage") && (item.item_lock_status === "LOCKED" ? (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-warning"
                            disabled={loading || itemLockBusy || isPayslipLocked(item)}
                            title={isPayslipLocked(item) ? payslipLockMessage : "Unlock this employee's TDS record"}
                            onClick={() => openItemLockModal("unlock", [item])}
                          >
                            Unlock
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-success"
                            disabled={loading || itemLockBusy || isPayslipLocked(item) || item.item_lock_status !== "OPEN" || !isAmountEntered(item)}
                            title={isPayslipLocked(item) ? payslipLockMessage : !isAmountEntered(item) ? "Enter a TDS amount before locking this employee." : "Lock this employee's TDS record"}
                            onClick={() => openItemLockModal("lock", [item])}
                          >
                            Lock
                          </button>
                        ))}
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-secondary"
                          aria-label={`History for ${item.employee_name || item.employee_id}`}
                          disabled={loading}
                          onClick={() => openItemHistory(item)}
                        >
                          History
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!items.length && (
                  <tr><td colSpan="9" className="text-center py-4 text-muted">No employee rows for this month.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {historyTarget && (
        <Modal
          title={`TDS record history - ${historyTarget.employee_name || `Employee ${historyTarget.employee_id}`}`}
          onClose={closeItemHistory}
          size="modal-xl"
        >
          <div className="modal-body">
            <p className="mb-3">
              <strong>Employee:</strong> {historyTarget.employee_name || "—"}
              {historyTarget.emp_code ? ` (${historyTarget.emp_code})` : ""}
              {" · "}
              <strong>Period:</strong> {periodLabel(period)}
            </p>
            {historyError && (
              <div className="alert alert-danger d-flex justify-content-between align-items-center gap-2" role="alert">
                <span>{historyError}</span>
                <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => loadItemHistory(historyTarget)}>
                  Retry
                </button>
              </div>
            )}
            {historyLoading ? (
              <div className="text-center py-4"><CircularProgress size={28} /></div>
            ) : historyData && !historyError ? (
              historyData.history.length ? (
                <div className="table-responsive">
                  <table className="table table-sm table-bordered align-middle mb-0">
                    <thead className="table-light">
                      <tr><th>When</th><th>Action</th><th>Change</th><th>By</th><th>Reason</th><th>Source</th></tr>
                    </thead>
                    <tbody>
                      {historyData.history.map((event) => {
                        const actionLabel = event.action === "ROSTERED"
                          ? "Added to roster"
                          : event.action === "AMOUNT_CHANGED"
                            ? "Amount changed"
                            : event.action === "LOCK"
                              ? "Locked"
                              : event.action === "UNLOCK"
                                ? "Unlocked"
                                : event.action;
                        const change = event.event_type === "AMOUNT_CHANGE"
                          ? `${event.old_amount === null ? "Missing" : currency(event.old_amount)} → ${event.new_amount === null ? "Missing" : currency(event.new_amount)}`
                          : event.event_type === "LOCK_CHANGE"
                            ? `${event.old_status || "—"} → ${event.new_status || "—"}`
                            : "Employee record created";
                        return (
                          <tr key={`${event.event_type}-${event.audit_id}-${event.occurred_at}`}>
                            <td>{formatTimestamp(event.occurred_at)}</td>
                            <td>{actionLabel}</td>
                            <td>{change}</td>
                            <td>{event.actor_name || (event.actor_id ? `User ${event.actor_id}` : "—")}</td>
                            <td>{event.reason || "—"}</td>
                            <td>{event.source || "—"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="alert alert-info mb-0">No audit history is recorded for this employee-month record.</div>
              )
            ) : null}
          </div>
          <div className="modal-footer bg-light">
            <button type="button" className="btn btn-secondary" onClick={closeItemHistory}>Close</button>
          </div>
        </Modal>
      )}

      {confirmModal === "lock" && (
        <Modal title="Lock all employee TDS records" onClose={() => { if (!itemLockBusy) setConfirmModal(""); }}>
          <div className="modal-body">
            {itemLockError && <div className="alert alert-danger" role="alert">{itemLockError}</div>}
            <p>Lock every eligible employee record for {periodLabel(period)}. Records already locked or missing a TDS amount will be skipped and listed in the results.</p>
            <div><strong>Employee records:</strong> {employeeCount}</div>
            <div><strong>Currently locked:</strong> {lockedCount}</div>
            <div className="form-text mt-2">This action does not lock the payroll month header.</div>
          </div>
          <div className="modal-footer bg-light">
            <button className="btn btn-secondary" type="button" disabled={itemLockBusy} onClick={() => setConfirmModal("")}>Cancel</button>
            <button className="btn btn-success" type="button" disabled={itemLockBusy} onClick={handleLock}>{itemLockBusy ? "Locking..." : "Lock All"}</button>
          </div>
        </Modal>
      )}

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
        <Modal title="Unlock all locked employee records" onClose={() => { if (!itemLockBusy) setConfirmModal(""); }}>
          <div className="modal-body">
            {itemLockError && <div className="alert alert-danger" role="alert">{itemLockError}</div>}
            <p>Unlock all individually locked employee records for {periodLabel(period)}. Records already open will be skipped.</p>
            <label className="form-label text-body" htmlFor="tds-unlock-reason">Reason (required)</label>
            <textarea
              id="tds-unlock-reason"
              className="form-control"
              value={unlockReason}
              maxLength={1000}
              onChange={(event) => { setUnlockReason(event.target.value); setItemLockError(""); }}
            />
            <div className="form-text">{unlockReason.length}/1000 characters</div>
          </div>
          <div className="modal-footer bg-light">
            <button className="btn btn-secondary" type="button" disabled={itemLockBusy} onClick={() => setConfirmModal("")}>Cancel</button>
            <button className="btn btn-warning" type="button" disabled={itemLockBusy || !unlockReason.trim()} onClick={handleUnlock}>{itemLockBusy ? "Unlocking..." : "Unlock All"}</button>
          </div>
        </Modal>
      )}

      {(confirmModal === "item-lock" || confirmModal === "item-unlock") && (
        <Modal
          title={confirmModal === "item-lock" ? "Confirm employee TDS lock" : "Unlock employee TDS records"}
          onClose={() => { if (!itemLockBusy) setConfirmModal(""); }}
        >
          <div className="modal-body">
            {itemLockError && <div className="alert alert-danger" role="alert">{itemLockError}</div>}
            <p>
              {confirmModal === "item-lock" ? "Lock" : "Unlock"}{" "}
              {itemLockTargets.length === 1
                ? itemLockTargets[0].employee_name || `employee ${itemLockTargets[0].employee_id}`
                : `${itemLockTargets.length} selected employees`}
              {" "}for {periodLabel(period)}?
            </p>
            {confirmModal === "item-unlock" && (
              <>
                <label className="form-label text-body" htmlFor="tds-item-unlock-reason">Reason (required)</label>
                <textarea
                  id="tds-item-unlock-reason"
                  className="form-control"
                  value={itemUnlockReason}
                  maxLength={1000}
                  onChange={(event) => { setItemUnlockReason(event.target.value); setItemLockError(""); }}
                />
                <div className="form-text">{itemUnlockReason.length}/1000 characters</div>
              </>
            )}
          </div>
          <div className="modal-footer bg-light">
            <button type="button" className="btn btn-secondary" disabled={itemLockBusy} onClick={() => setConfirmModal("")}>Cancel</button>
            <button
              type="button"
              className={`btn ${confirmModal === "item-lock" ? "btn-success" : "btn-warning"}`}
              disabled={itemLockBusy || (confirmModal === "item-unlock" && !itemUnlockReason.trim())}
              onClick={handleItemLock}
            >
              {itemLockBusy ? "Saving..." : confirmModal === "item-lock" ? "Confirm lock" : "Confirm unlock"}
            </button>
          </div>
        </Modal>
      )}

      {confirmModal === "item-result" && itemLockResult && (
        <Modal title={itemLockResult.title} onClose={() => setConfirmModal("")} size="modal-lg">
          <div className="modal-body">
            {itemLockResult.message && <p>{itemLockResult.message}</p>}
            <div className="d-flex flex-wrap gap-3 mb-3">
              {itemLockResult.successLabel && <span><strong>{itemLockResult.successLabel}:</strong> {itemLockResult.successCount ?? 0}</span>}
              <span><strong>Skipped:</strong> {itemLockResult.skippedCount}</span>
            </div>
            <div className="table-responsive">
              <table className="table table-sm table-bordered align-middle mb-0">
                <thead className="table-light"><tr><th>Employee</th><th>Result</th><th>Details</th></tr></thead>
                <tbody>
                  {itemLockResult.results.map((result, index) => (
                    <tr key={`${result.employee_id}-${index}`}>
                      <td>{result.employeeLabel}</td>
                      <td><span className={`badge ${result.status === "skipped" ? "bg-warning text-dark" : "bg-success"}`}>{result.status}</span></td>
                      <td>{result.reason || "—"}</td>
                    </tr>
                  ))}
                  {!itemLockResult.results.length && (
                    <tr><td colSpan="3" className="text-center text-muted">No per-employee results were returned.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          <div className="modal-footer bg-light">
            <button type="button" className="btn btn-secondary" onClick={() => setConfirmModal("")}>Close</button>
          </div>
        </Modal>
      )}
    </>
  );
};

const ReconciliationWorkspace = ({ fy, setFy }) => {
  const { can } = useContext(AppContext);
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
          {can("tds.manage") && <button type="button" className="btn btn-primary" onClick={() => setSubmitModal(true)}>Submit reconciliation</button>}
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
                  <td>{request.version_no}</td><td>{formatDisplayMonth(request.through_period)}</td>
                  <td>{currency(request.locked_monthly_total_snapshot)}</td>
                  <td>{currency(request.finance_confirmed_total)}</td>
                  <td>{currency(request.variance_amount)}</td>
                  <td><span className={`badge ${request.status_code === "P" || request.status_name === "Pending" ? "bg-warning text-dark" : request.status_code === "A" || request.status_name === "Approved" ? "bg-success" : request.status_code === "R" || request.status_name === "Rejected" ? "bg-danger" : "bg-secondary"}`}>{request.status_name || request.status_code}</span></td>
                  <td>
                    {can("tds.approve") && (request.status_code === "P" || request.status_name === "Pending") && (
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
