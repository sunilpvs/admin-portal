import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import {
  Box,
  Tab,
  Tabs,
} from "@mui/material";
import "bootstrap/dist/css/bootstrap.min.css";
import { toast } from "react-hot-toast";
import Header from "../../components/Header";
import { formatDisplayDate } from "../../utils/dateFormat";
import { AppContext } from "../../context/AppContext";
import { getOfficeLocationCombo } from "../../services/admin/officeLocationService";
import { getEntityCombo } from "../../services/admin/entityService";
import {
  deleteWeekOffRule,
  downloadAttendanceReport,
  approveAllAttendanceMonths,
  approveSelectedAttendanceMonths,
  getAttendanceApprovals,
  getAttendanceGrid,
  getAttendanceSettings,
  getEmployeeMonthDetail,
  getWeekOffRules,
  processAttendanceApproval,
  reopenAttendanceMonth,
  reopenAllAttendanceMonths,
  reopenSelectedAttendanceMonths,
  saveWeekOffRule,
  setAttendanceDay,
  setAttendanceRange,
  updateAttendanceSetting,
} from "../../services/hr/attendanceService";
import {
  formatApprovalAvailability,
  getAttendancePayslipBlockMessage,
  getAttendanceErrorMessage,
  getApprovalStatusCode,
  getApprovalStatusLabel,
  getRangeSkippedDates,
  getWeekOffDay,
  getWeekOffOccurrences,
  getWeekdayLabel,
  isAttendanceActionLocked,
  isPayslipLocked,
  isValidApprovalDay,
  isValidApprovalTime,
  normalizeWeekOffRules,
  summarizeAttendanceAction,
} from "./attendanceUtils";

const STATUS_MAP = {
  P: { label: "Present", className: "bg-success text-white" },
  HD: { label: "Half day", className: "bg-warning text-dark" },
  A: { label: "Absent", className: "bg-danger text-white" },
  PH: { label: "Public holiday", className: "bg-purple text-white" },
  WO: { label: "Week off", className: "bg-warning-subtle text-dark" },
  L: { label: "Leave", className: "bg-primary text-white" },
  NA: { label: "Outside employment", className: "bg-secondary text-white" },
  NONE: { label: "Not marked", className: "bg-light text-dark border" },
};

const getApprovalStatusBadgeClass = (code) => {
  if (code === "A") return "bg-success";
  if (code === "R") return "bg-danger";
  if (code === "P") return "bg-warning text-dark";
  return "bg-secondary";
};

const getErrorMessage = getAttendanceErrorMessage;

const now = new Date();
const formatMonthInput = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
};

const parseMonth = (value) => {
  const [year, month] = String(value).split("-").map(Number);
  return { year: year || now.getFullYear(), month: month || now.getMonth() + 1 };
};

const getDaysInMonth = (year, month) => new Date(year, month, 0).getDate();

const toAttendanceDate = (value) => {
  const match = String(value || "").match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!match) return "";
  return `${match[1]}-${String(match[2]).padStart(2, "0")}-${String(match[3]).padStart(2, "0")}`;
};

const formatAttendanceDisplayDate = (value) => {
  const date = toAttendanceDate(value);
  if (!date) return "—";
  return formatDisplayDate(date);
};

const getStatusLabel = (code, leaveCode) => {
  const normalized = code && code !== "" ? String(code).toUpperCase() : "NONE";
  if (!STATUS_MAP[normalized] && normalized !== "NONE") return `${normalized} leave`;
  if (normalized === "L" && leaveCode) return leaveCode;
  return (STATUS_MAP[normalized] || STATUS_MAP.NONE).label;
};

const TriggerDownload = (blob, filename) => {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
};

const StatusBadge = ({ code, leaveCode }) => {
  const normalized = code && code !== "" ? String(code).toUpperCase() : "NONE";
  const isLeaveCode = !STATUS_MAP[normalized] && normalized !== "NONE";
  const config = isLeaveCode ? STATUS_MAP.L : STATUS_MAP[normalized] || STATUS_MAP.NONE;
  const label = getStatusLabel(normalized, leaveCode);
  return (
    <span
      className={`badge ${config.className}`}
      title={`${normalized}: ${label}`}
      style={{
        minWidth: "42px",
        ...(normalized === "PH" ? { backgroundColor: "#6f42c1" } : {}),
      }}
    >
      {normalized === "NONE" ? "—" : normalized}
    </span>
  );
};

const PayrollStatusCell = ({ record, year, month }) => {
  const locked = isAttendanceActionLocked(record);
  const message = getAttendancePayslipBlockMessage(
    record?.managerApproval || record,
    `${year}-${String(month).padStart(2, "0")}-01`
  );
  return (
    <>
      <span className={`badge ${locked ? "bg-warning text-dark" : "bg-success"}`}>
        {locked ? "Locked" : "Unlocked"}
      </span>
      {message && <div className="small text-warning-emphasis mt-1">{message}</div>}
    </>
  );
};

const Attendance = () => {
  const { can, canAny } = useContext(AppContext);
  const [tab, setTab] = useState(0);
  const [monthValue, setMonthValue] = useState(formatMonthInput(now));
  const [officeLocations, setOfficeLocations] = useState([]);
  const [entities, setEntities] = useState([]);
  const [officeLocationId, setOfficeLocationId] = useState("");
  const [attendanceMode, setAttendanceMode] = useState("");
  const [entityId, setEntityId] = useState("");
  const [search, setSearch] = useState("");

  const { year, month } = parseMonth(monthValue);

  useEffect(() => {
    Promise.allSettled([getOfficeLocationCombo(), getEntityCombo()])
      .then(([officeResult, entityResult]) => {
        if (officeResult.status === "fulfilled") {
          const data = officeResult.value?.data?.data || officeResult.value?.data || [];
          setOfficeLocations(Array.isArray(data) ? data : []);
        }
        if (entityResult.status === "fulfilled") {
          const data = entityResult.value?.data?.data || entityResult.value?.data || [];
          setEntities(Array.isArray(data) ? data : []);
        }
      });
  }, []);

  const tabItems = [
    canAny(["attendance.read.all", "attendance.approve.assigned"]) && {
      key: "manage",
      label: can("attendance.read.all") ? "HR Attendance Management" : "Assigned Attendance"
    },
    can("attendance.prepare") && { key: "prepare", label: "Save Attendance" },
    can("attendance.approve.assigned") && { key: "reports", label: "Reports" },
    can("attendance.settings.manage") && { key: "settings", label: "Settings" },
    canAny(["attendance.approve.all", "attendance.approve.assigned"]) && { key: "approvals", label: "Approvals" },
  ].filter(Boolean);
  const activeTab = tabItems[tab]?.key;

  useEffect(() => {
    if (tab >= tabItems.length) setTab(0);
  }, [tab, tabItems.length]);

  return (
    <Box m="20px">
      <Header title="Attendance" subtitle="Attendance Administration" />
      <div className="container-fluid mt-4 p-3 bg-white rounded shadow-sm">
        <Tabs
          value={tab}
          onChange={(_, value) => setTab(value)}
          variant="scrollable"
          scrollButtons="auto"
          aria-label="Attendance sections"
          sx={{
            borderBottom: 1,
            borderColor: "divider",
            mb: 3,
            "& .MuiTab-root": {
              color: "#495057",
              fontWeight: 600,
              textTransform: "none",
            },
            "& .MuiTab-root.Mui-selected": { color: "#212529" },
            "& .MuiTabs-indicator": { backgroundColor: "#0d6efd" },
            "& .MuiTabs-scrollButtons": {
              color: "#495057",
              "&.Mui-disabled": { opacity: 0.3 },
            },
          }}
        >
          {tabItems.map((item) => (
            <Tab key={item.label} label={<span style={{ fontSize: "1rem" }}>{item.label}</span>} />
          ))}
        </Tabs>

        {activeTab === "manage" && (
          <HRManagement
            monthValue={monthValue}
            setMonthValue={setMonthValue}
            officeLocations={officeLocations}
            entities={entities}
            officeLocationId={officeLocationId}
            setOfficeLocationId={setOfficeLocationId}
            attendanceMode={attendanceMode}
            setAttendanceMode={setAttendanceMode}
            entityId={entityId}
            setEntityId={setEntityId}
            search={search}
            setSearch={setSearch}
            year={year}
            month={month}
          />
        )}

        {(activeTab === "prepare" || activeTab === "reports") && (
          <AttendanceReports
            monthValue={monthValue}
            setMonthValue={setMonthValue}
            officeLocations={officeLocations}
            entities={entities}
            year={year}
            month={month}
          />
        )}

        {activeTab === "settings" && <AttendanceSettings />}

        {activeTab === "approvals" && <ManagerApprovals />}
      </div>
    </Box>
  );
};

const MonthFilters = ({ monthValue, setMonthValue }) => (
  <div>
    <label className="form-label text-body mb-1" htmlFor="attendance-month-filter">
      Attendance month
    </label>
    <input
      id="attendance-month-filter"
      type="month"
      className="form-control"
      value={monthValue}
      onChange={(event) => setMonthValue(event.target.value)}
    />
  </div>
);

const HRManagement = ({
  monthValue,
  setMonthValue,
  officeLocations,
  entities,
  officeLocationId,
  setOfficeLocationId,
  attendanceMode,
  setAttendanceMode,
  entityId,
  setEntityId,
  search,
  setSearch,
  year,
  month,
}) => {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);

  const fetchGrid = useCallback(async () => {
    setLoading(true);
    try {
      const response = await getAttendanceGrid({
        year,
        month,
        ...(officeLocationId ? { office_location_id: officeLocationId } : {}),
        ...(attendanceMode ? { attendance_mode: attendanceMode } : {}),
        ...(entityId ? { entity_id: entityId } : {}),
      });
      const nextRows = Array.isArray(response?.data) ? response.data : [];
      setRows(nextRows);
      setSelected((current) =>
        current
          ? nextRows.find(
              (row) => Number(row.employee_id) === Number(current.employee_id)
            ) || current
          : current
      );
    } catch (error) {
      console.error("Failed to load attendance grid:", error);
      toast.error(getErrorMessage(error, "Failed to load attendance grid."));
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [year, month, officeLocationId, attendanceMode, entityId]);

  useEffect(() => {
    fetchGrid();
  }, [fetchGrid]);

  useEffect(() => {
    const refresh = () => fetchGrid();
    window.addEventListener("attendance-payslip-lock-changed", refresh);
    window.addEventListener("payslips-unlocked", refresh);
    return () => {
      window.removeEventListener("attendance-payslip-lock-changed", refresh);
      window.removeEventListener("payslips-unlocked", refresh);
    };
  }, [fetchGrid]);

  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter((row) =>
      `${row.name || ""} ${row.old_employee_code || row.old_emp_code || ""} ${
        row.emp_code || row.employee_code || row.new_employee_code || ""
      }`
        .toLowerCase()
        .includes(term)
    );
  }, [rows, search]);

  const openDetail = (row) => {
    setSelected(row);
    setDetailOpen(true);
  };

  const monthEnd = getDaysInMonth(year, month);
  const isCurrentMonth =
    year === now.getFullYear() && month === now.getMonth() + 1;
  const lastDayToShow = isCurrentMonth ? Math.min(now.getDate(), monthEnd) : monthEnd;
  const dayHeaders = Array.from(
    { length: Math.min(5, lastDayToShow) },
    (_, index) => lastDayToShow - Math.min(5, lastDayToShow) + index + 1
  );

  return (
    <>
      <div className="row g-2 align-items-end mb-3">
          <div className="col-12 col-sm-6 col-xl-2">
            <MonthFilters monthValue={monthValue} setMonthValue={setMonthValue} />
          </div>
          <div className="col-12 col-sm-6 col-xl-2">
            <label className="form-label text-body mb-1" htmlFor="attendance-office-filter">
              Office location
            </label>
            <select
              id="attendance-office-filter"
              className="form-select"
              value={officeLocationId}
              onChange={(event) => setOfficeLocationId(event.target.value)}
            >
              <option value="">All locations</option>
              {officeLocations.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.office_location || item.location_name || item.name}
                </option>
              ))}
            </select>
          </div>
          <div className="col-12 col-sm-6 col-xl-2">
            <label className="form-label text-body mb-1" htmlFor="attendance-mode-filter">
              Attendance mode
            </label>
            <select
              id="attendance-mode-filter"
              className="form-select"
              value={attendanceMode}
              onChange={(event) => setAttendanceMode(event.target.value)}
            >
              <option value="">All modes</option>
              <option value="SELF">SELF</option>
              <option value="HR">HR</option>
            </select>
          </div>
          <div className="col-12 col-sm-6 col-xl-2">
            <label className="form-label text-body mb-1" htmlFor="attendance-entity-filter">
              Entity
            </label>
            <select
              id="attendance-entity-filter"
              className="form-select"
              value={entityId}
              onChange={(event) => setEntityId(event.target.value)}
            >
              <option value="">All entities</option>
              {entities.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.entity_name || item.name}
                </option>
              ))}
            </select>
          </div>
        <div className="col-12 col-xl-4">
          <label className="form-label text-body mb-1" htmlFor="attendance-grid-search">
            Search employee
          </label>
          <input
            id="attendance-grid-search"
            type="search"
            className="form-control"
            placeholder="Name or employee code"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      </div>
      <div className="small text-body-secondary mb-2">
        Showing the most recent five days in the selected month.
      </div>

      {loading ? (
        <div className="text-center py-5 text-body-secondary">
          <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
          Loading monthly attendance...
        </div>
      ) : (
        <div className="table-responsive border rounded" style={{ maxHeight: "520px" }}>
          <table className="table table-sm table-bordered table-hover align-middle text-center mb-0">
            <thead className="table-dark" style={{ position: "sticky", top: 0, zIndex: 2 }}>
              <tr>
                <th scope="col" className="text-start" style={{ minWidth: "120px" }}>Employee Name</th>
                <th scope="col" style={{ minWidth: "85px" }}>Old Employee Code</th>
                <th scope="col" style={{ minWidth: "90px" }}>Employee Code</th>
                <th scope="col" style={{ minWidth: "90px" }}>Entity</th>
                <th scope="col" style={{ minWidth: "80px" }}>Attendance Mode</th>
                <th scope="col" style={{ minWidth: "150px" }}>Payroll</th>
                {dayHeaders.map((day) => {
                  const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                  return (
                    <th scope="col" key={date} style={{ minWidth: "95px" }}>
                      <span className="d-block text-nowrap">{formatAttendanceDisplayDate(date)}</span>
                      <span className="small fw-normal">
                        {new Intl.DateTimeFormat("en", { weekday: "short" }).format(
                          new Date(year, month - 1, day)
                        )}
                      </span>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={6 + dayHeaders.length} className="text-body-secondary py-4">
                    No attendance records found for this month.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => (
                  <tr key={row.employee_id}>
                    <td
                      className="text-start fw-semibold"
                    >
                      <button
                        type="button"
                        className="btn btn-link p-0 text-start"
                        onClick={() => openDetail(row)}
                      >
                        {row.name}
                      </button>
                    </td>
                    <td>{row.old_employee_code || row.old_emp_code || "—"}</td>
                    <td>{row.emp_code || row.employee_code || row.new_employee_code || "—"}</td>
                    <td>{row.entity_name || row.entity || row.entity_id || "—"}</td>
                    <td>
                      <span className="badge bg-light text-dark border">
                        {String(row.attendance_mode || "—").toUpperCase()}
                      </span>
                    </td>
                    <td className="text-start">
                      <PayrollStatusCell record={row} year={year} month={month} />
                    </td>
                    {dayHeaders.map((day) => {
                      const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                      const code = row.days?.[date];
                      return (
                        <td
                          key={date}
                          title={getStatusLabel(code, row.days?.[`${date}_leave_code`])}
                        >
                          <StatusBadge code={code} leaveCode={row.days?.[`${date}_leave_code`]} />
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {detailOpen && selected && (
        <EmployeeMonthDialog
          employee={selected}
          year={year}
          month={month}
          close={() => setDetailOpen(false)}
          onChanged={fetchGrid}
          readOnly={isPayslipLocked(selected)}
        />
      )}
    </>
  );
};

const EmployeeMonthDialog = ({
  employee,
  year,
  month,
  close,
  onChanged = async () => {},
  readOnly = false,
  managerApproval = null,
  onManagerApprovalAction,
}) => {
  const { can } = useContext(AppContext);
  const permissionReadOnly = readOnly || !(
    can("attendance.prepare")
    || can("attendance.edit.assigned")
  );
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [detailError, setDetailError] = useState("");
  const [saving, setSaving] = useState(false);
  const [approvalSaving, setApprovalSaving] = useState(false);
  const [approvalComments, setApprovalComments] = useState("");
  const [rangeOpen, setRangeOpen] = useState(false);
  const [reopenOpen, setReopenOpen] = useState(false);
  const [reopenComments, setReopenComments] = useState("");
  const [wholeMonth, setWholeMonth] = useState(false);
  const [rangeResult, setRangeResult] = useState(null);
  const [range, setRange] = useState({
    fromDate: "",
    toDate: "",
    status: "P",
    remarks: "",
  });
  const rangeError =
    range.fromDate && range.toDate && range.fromDate > range.toDate
      ? "From date cannot be after to date."
      : "";

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setDetail(null);
    setDetailError("");
    try {
      const response = await getEmployeeMonthDetail(employee.employee_id, year, month);
      setDetail(response);
    } catch (error) {
      console.error("Failed to load employee month detail:", error);
      const message = getErrorMessage(error, "Failed to load employee attendance.");
      setDetailError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [employee.employee_id, year, month]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const setDayStatus = async (date, status, remarks = "") => {
    if (permissionReadOnly) return;
    if (isPayslipLocked(detail) || isPayslipLocked(employee)) {
      toast.error("Unlock the employee payslip before changing attendance.");
      return;
    }
    const attendanceDate = toAttendanceDate(date);
    if (!attendanceDate) {
      toast.error("Unable to determine the attendance date. Please refresh the employee details.");
      return;
    }
    if (!window.confirm(`Set attendance for ${attendanceDate} to ${status}?`)) return;
    setSaving(true);
    try {
      await setAttendanceDay({
        employee_id: employee.employee_id,
        date: attendanceDate,
        status,
        remarks,
      });
      toast.success(`Attendance updated for ${formatDisplayDate(attendanceDate)}.`);
      await Promise.all([loadDetail(), onChanged()]);
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to update attendance."));
    } finally {
      setSaving(false);
    }
  };

  const submitRange = async () => {
    if (permissionReadOnly) return;
    if (isPayslipLocked(detail) || isPayslipLocked(employee)) {
      toast.error("Unlock the employee payslip before changing attendance.");
      return;
    }
    if (!range.fromDate || !range.toDate) {
      toast.error("From date and to date are required.");
      return;
    }
    if (rangeError) {
      toast.error(rangeError);
      return;
    }
    const diff =
      (new Date(range.toDate) - new Date(range.fromDate)) / (1000 * 60 * 60 * 24);
    if (diff + 1 > 62) {
      toast.error("Date range cannot exceed 62 days.");
      return;
    }
    const rangePeriod = wholeMonth
      ? `the whole month of ${monthValueName(month)} ${year}`
      : "the selected date range";
    if (!window.confirm(`Set ${range.status} for ${rangePeriod}?`)) return;

    setSaving(true);
    setRangeResult(null);
    try {
      const response = await setAttendanceRange({
        employee_id: employee.employee_id,
        from_date: toAttendanceDate(range.fromDate),
        to_date: toAttendanceDate(range.toDate),
        status: range.status,
        remarks: range.remarks,
      });
      setRangeResult(response);
      const skippedDates = getRangeSkippedDates(response);
      toast.success(
        skippedDates.length
          ? `${(response?.applied_dates || []).length} attendance date(s) applied; ${skippedDates.length} skipped.`
          : response?.message || "Attendance range processed."
      );
      await Promise.all([loadDetail(), onChanged()]);
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to update attendance range."));
    } finally {
      setSaving(false);
    }
  };

  const reopenMonth = async () => {
    if (!can("attendance.approve.all")) return;
    if (isPayslipLocked(detail) || isPayslipLocked(employee)) {
      toast.error("Unlock the employee payslip before changing attendance.");
      return;
    }
    setSaving(true);
    try {
      await reopenAttendanceMonth({
        employee_id: employee.employee_id,
        year,
        month,
        comments: reopenComments,
      });
      toast.success("Approved attendance month reopened.");
      setReopenOpen(false);
      setReopenComments("");
      await Promise.all([loadDetail(), onChanged()]);
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to reopen attendance month."));
    } finally {
      setSaving(false);
    }
  };

  const days = detail?.days;
  const dayList = (Array.isArray(days)
    ? days.map((day) => ({
        key: day.date,
        date: toAttendanceDate(day.date),
        dayData: day,
      }))
    : days && typeof days === "object"
    ? Object.entries(days).map(([key, day]) => ({
        key,
        date: toAttendanceDate(day?.date || key),
        dayData: day,
      }))
    : []
  )
    .filter((item) => item.date)
    .sort((a, b) => a.date.localeCompare(b.date));
  const employeeDetail = detail?.employee || employee;
  const summaryEntries = detail?.summary ? Object.entries(detail.summary) : [];
  const approvalStatusCode =
    getApprovalStatusCode(detail) || getApprovalStatusCode(employee);
  const approvalStatusLabel =
    getApprovalStatusLabel(detail) || getApprovalStatusLabel(employee) || "Not Started";
  const managerApprovalStatus = getApprovalStatusCode(managerApproval);
  const managerApprovalAvailability =
    formatApprovalAvailability(managerApproval?.approvable_at) ||
    formatAttendanceDisplayDate(managerApproval?.approvable_from);
  const payslipLocked = isPayslipLocked(detail) || isPayslipLocked(employee);
  const rangeSkippedDates = getRangeSkippedDates(rangeResult);
  const payslipBlockMessage = getAttendancePayslipBlockMessage(
    isPayslipLocked(detail) ? detail : employee,
    `${year}-${String(month).padStart(2, "0")}-01`
  );

  const handleManagerApprovalAction = async (action) => {
    if (action === "reject" && !approvalComments.trim()) {
      toast.error("Rejection comments are required.");
      return;
    }
    if (!onManagerApprovalAction || approvalSaving) return;
    if (payslipLocked || isPayslipLocked(managerApproval)) {
      toast.error("Unlock the employee payslip before changing attendance.");
      return;
    }
    setApprovalSaving(true);
    try {
      const succeeded = await onManagerApprovalAction(
        managerApproval,
        action,
        approvalComments.trim()
      );
      if (succeeded) close();
    } finally {
      setApprovalSaving(false);
    }
  };

  return createPortal(
    <div
      className="modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="attendance-employee-modal-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) close();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !saving) close();
      }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 10001,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflowY: "auto",
        padding: "1rem",
        background: "rgba(0, 0, 0, 0.5)",
      }}
    >
      <div className="modal-dialog modal-dialog-centered modal-xl w-100 m-0" style={{ maxWidth: "1140px" }}>
        <div className="modal-content shadow border-0" style={{ maxHeight: "calc(100vh - 2rem)" }}>
          <div className="modal-header bg-light d-flex justify-content-between align-items-start">
            <div className="flex-grow-1 pe-3">
              <h5 className="modal-title fw-semibold" id="attendance-employee-modal-title">
                {employeeDetail.name || employee.name} — Attendance
              </h5>
              <div className="small text-muted mt-1 d-flex flex-wrap gap-2">
                <span>Employee code: <strong>{employeeDetail.emp_code || employeeDetail.employee_code || employee.emp_code || "—"}</strong></span>
                <span>Old employee code: <strong>{employeeDetail.old_employee_code || employeeDetail.old_emp_code || employee.old_employee_code || employee.old_emp_code || "—"}</strong></span>
                <span>Mode: <strong>{String(employeeDetail.attendance_mode || employee.attendance_mode || "—").toUpperCase()}</strong></span>
                <span>Approval: <strong>{approvalStatusLabel}</strong></span>
                {employeeDetail.office_location && <span>Office: <strong>{employeeDetail.office_location}</strong></span>}
              </div>
              {managerApproval?.can_approve === false && (
                <div className="alert alert-warning py-2 mt-2 mb-0">
                  {isPayslipLocked(managerApproval) || payslipLocked
                    ? "Attendance is locked because the employee payslip is locked."
                    : `Approval window opens on ${managerApprovalAvailability || "the scheduled date"}.`}
                </div>
              )}
              {payslipLocked && !managerApproval && (
                <div className="alert alert-warning py-2 mt-2 mb-0">
                  {payslipBlockMessage}
                </div>
              )}
            </div>
            <div className="d-flex align-items-center gap-2 ms-auto flex-shrink-0">
              {can("attendance.approve.all") && approvalStatusCode === "A" && (
                <button
                  type="button"
                  className="btn btn-outline-danger btn-sm"
                  onClick={() => setReopenOpen(true)}
                  disabled={saving || payslipLocked}
                >
                  Reopen month
                </button>
              )}
              {permissionReadOnly && !managerApproval && (
                <span className="badge bg-secondary">Read only</span>
              )}
              <button
                type="button"
                className="btn-close"
                aria-label="Close"
                onClick={close}
                disabled={saving}
              />
            </div>
          </div>

          <div className="modal-body p-3 p-lg-4" style={{ overflowY: "auto" }}>
            <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
              <div>
                <h6 className="mb-1 fw-semibold">Monthly attendance</h6>
                <div className="small text-muted">{monthValueName(month)} {year}</div>
              </div>
              {!permissionReadOnly && (
                <button
                  type="button"
                  className="btn btn-outline-primary btn-sm"
                  onClick={() => setRangeOpen(true)}
                  disabled={saving || loading || payslipLocked}
                >
                  Set date range
                </button>
              )}
            </div>

            {loading ? (
              <div className="text-center py-5 text-muted">
                <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
                Loading employee attendance...
              </div>
            ) : detailError ? (
              <div className="alert alert-danger d-flex justify-content-between align-items-center gap-3">
                <span>{detailError}</span>
                <button type="button" className="btn btn-outline-danger btn-sm" onClick={loadDetail}>
                  Retry
                </button>
              </div>
            ) : !detail ? (
              <div className="alert alert-light border mb-0">
                No attendance details are available for this employee.
              </div>
            ) : (
              <>
                {summaryEntries.length > 0 && (
                  <div className="row row-cols-2 row-cols-sm-3 row-cols-lg-5 g-2 mb-4">
                    {summaryEntries.map(([key, value]) => (
                      <div className="col" key={key}>
                        <div className="border rounded bg-light px-3 py-2 h-100">
                          <div className="small text-muted text-capitalize">
                            {key.replaceAll("_", " ")}
                          </div>
                          <div className="fs-5 fw-semibold text-dark">{value}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {managerApproval && managerApprovalStatus === "P" && (
                  <div className="mb-3">
                    <label className="form-label" htmlFor="manager-approval-comments">
                      Approval / rejection comments
                    </label>
                    <textarea
                      id="manager-approval-comments"
                      className="form-control"
                      rows={3}
                      value={approvalComments}
                      onChange={(event) => setApprovalComments(event.target.value)}
                      disabled={approvalSaving}
                    />
                    <div className="form-text">Comments are required when rejecting.</div>
                  </div>
                )}

                  <div
                    className="d-flex flex-wrap align-items-center gap-3 mb-3"
                    aria-label="Attendance status legend"
                  >
                    <span className="small fw-semibold text-muted">Legend:</span>
                    <span className="d-inline-flex align-items-center gap-2 small">
                      <StatusBadge code="P" /> Present
                    </span>
                    <span className="d-inline-flex align-items-center gap-2 small">
                      <StatusBadge code="WO" /> Week off
                    </span>
                    <span className="d-inline-flex align-items-center gap-2 small">
                      <StatusBadge code="A" /> Absent
                    </span>
                  </div>

                <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
                  <h6 className="mb-0 fw-semibold">Daily attendance</h6>
                  <span className="small text-muted">{dayList.length} days</span>
                </div>
                <div className="table-responsive border rounded">
                  <table className="table table-sm table-bordered table-hover align-middle text-center mb-0">
                    <thead className="table-dark">
                      <tr>
                        <th scope="col">Date</th>
                        <th scope="col">Status</th>
                        <th scope="col">Source / Remarks</th>
                        {!readOnly && <th scope="col">Availability</th>}
                        {!readOnly && <th scope="col">Actions</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {dayList.length === 0 ? (
                        <tr>
                          <td colSpan={readOnly ? 3 : 5} className="text-muted py-4">
                            No attendance records are available for this month.
                          </td>
                        </tr>
                      ) : (
                        dayList.map(({ date, dayData: rawDay }) => {
                          const dayData = rawDay && typeof rawDay === "object"
                            ? rawDay
                            : { status: rawDay };
                          const code = dayData.status || dayData.attendance_status || dayData.code || "";
                          const canMark =
                            dayData.hr_can_mark === true ||
                            dayData.hr_can_mark === 1 ||
                            dayData.hr_can_mark === "1" ||
                            dayData.can_mark === true ||
                            dayData.can_mark === 1 ||
                            dayData.can_mark === "1";
                          const canEditDay = canMark && !payslipLocked && !permissionReadOnly;
                          const blockReason = dayData.block_reason || dayData.lock_reason;
                          const source = dayData.source
                            ? String(dayData.source).replaceAll("_", " ").toLowerCase()
                            : "";
                          return (
                            <tr key={date}>
                              <td className="text-nowrap fw-medium">
                                {formatAttendanceDisplayDate(date)}
                              </td>
                              <td><StatusBadge code={code} leaveCode={dayData.label} /></td>
                              <td className="text-start">
                                <div className="text-capitalize">{source || "—"}</div>
                                {dayData.remarks && (
                                  <div className="small text-muted">{dayData.remarks}</div>
                                )}
                              </td>
                              {!readOnly && (
                                <td className="text-start">
                                  {canEditDay ? (
                                    <span
                                      className="badge bg-success-subtle text-success border border-success-subtle px-2 py-1"
                                      style={{ fontSize: "0.8rem" }}
                                    >
                                      <CheckCircleOutlineIcon sx={{ fontSize: "0.95rem", mr: 0.5 }} />
                                      Editable
                                    </span>
                                  ) : (
                                    <span className="small text-muted">
                                      {payslipLocked
                                        ? "Payslip locked"
                                        : blockReason || (dayData.locked ? "Locked" : "Not editable")}
                                    </span>
                                  )}
                                </td>
                              )}
                              {!readOnly && (
                                <td>
                                  {canEditDay ? (
                                    <div className="d-flex justify-content-center gap-1">
                                      {["P", "HD", "A"].map((status) => (
                                        <button
                                          type="button"
                                          key={status}
                                          className="btn btn-sm btn-outline-secondary"
                                          onClick={() => setDayStatus(date, status, dayData.remarks || "")}
                                          disabled={saving}
                                        >
                                          {status}
                                        </button>
                                      ))}
                                    </div>
                                  ) : (
                                    <span className="text-muted">—</span>
                                  )}
                                </td>
                              )}
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>

          <div className="modal-footer bg-light">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={close}
              disabled={saving || approvalSaving}
            >
              Close
            </button>
            {managerApproval && managerApprovalStatus === "P" && (
              <>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => handleManagerApprovalAction("reject")}
                  disabled={
                    saving ||
                    loading ||
                    approvalSaving ||
                    managerApproval?.can_approve === false ||
                    payslipLocked ||
                    isPayslipLocked(managerApproval)
                  }
                >
                  Reject
                </button>
                <button
                  type="button"
                  className="btn btn-success"
                  onClick={() => handleManagerApprovalAction("approve")}
                  disabled={
                    saving ||
                    loading ||
                    approvalSaving ||
                    managerApproval?.can_approve === false ||
                    payslipLocked ||
                    isPayslipLocked(managerApproval)
                  }
                >
                  {approvalSaving ? "Processing..." : "Approve"}
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {reopenOpen && (
        <div
          className="modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="attendance-reopen-modal-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) setReopenOpen(false);
          }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 10002,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "1rem",
            background: "rgba(0, 0, 0, 0.5)",
          }}
        >
          <div className="modal-dialog modal-dialog-centered w-100 m-0" style={{ maxWidth: "560px" }}>
            <div className="modal-content shadow border-0">
              <div className="modal-header bg-light">
                <h5 className="modal-title" id="attendance-reopen-modal-title">
                  Reopen attendance month
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  aria-label="Close"
                  disabled={saving}
                  onClick={() => setReopenOpen(false)}
                />
              </div>
              <div className="modal-body">
                <p className="mb-3">
                  Reopen {monthValueName(month)} {year} for{" "}
                  <strong>{employeeDetail.name || employee.name}</strong>?
                </p>
                <label className="form-label" htmlFor="attendance-reopen-comments">
                  Comments (optional)
                </label>
                <textarea
                  id="attendance-reopen-comments"
                  className="form-control"
                  rows={3}
                  value={reopenComments}
                  onChange={(event) => setReopenComments(event.target.value)}
                  disabled={saving}
                />
              </div>
              <div className="modal-footer bg-light">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setReopenOpen(false)}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-warning"
                  onClick={reopenMonth}
                  disabled={saving || payslipLocked}
                >
                  {saving ? "Reopening..." : "Reopen month"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {rangeOpen && (
        <div
          className="modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="attendance-range-modal-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) setRangeOpen(false);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape" && !saving) {
              event.stopPropagation();
              setRangeOpen(false);
            }
          }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 10002,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            overflowY: "auto",
            padding: "1rem",
            background: "rgba(0, 0, 0, 0.5)",
          }}
        >
          <div className="modal-dialog modal-dialog-centered w-100 m-0" style={{ maxWidth: "640px" }}>
            <div className="modal-content shadow border-0">
              <div className="modal-header bg-light d-flex justify-content-between align-items-center">
                <h5 className="modal-title fw-semibold" id="attendance-range-modal-title">
                  Set attendance date range
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  aria-label="Close"
                  onClick={() => setRangeOpen(false)}
                  disabled={saving}
                />
              </div>
              <div className="modal-body">
                <div className="row g-3">
                  <div className="col-md-6">
                    <label className="form-label" htmlFor="attendance-range-from">From date</label>
                    <input
                      id="attendance-range-from"
                      type="date"
                      className={`form-control${rangeError ? " is-invalid" : ""}`}
                      value={range.fromDate}
                      onChange={(event) => {
                        setWholeMonth(false);
                        setRange((current) => ({ ...current, fromDate: event.target.value }));
                      }}
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label" htmlFor="attendance-range-to">To date</label>
                    <input
                      id="attendance-range-to"
                      type="date"
                      className={`form-control${rangeError ? " is-invalid" : ""}`}
                      value={range.toDate}
                      onChange={(event) => {
                        setWholeMonth(false);
                        setRange((current) => ({ ...current, toDate: event.target.value }));
                      }}
                    />
                  </div>
                  <div className="col-12">
                    <div className="form-check">
                      <input
                        id="attendance-range-whole-month"
                        type="checkbox"
                        className="form-check-input"
                        checked={wholeMonth}
                        onChange={(event) => {
                          const checked = event.target.checked;
                          setWholeMonth(checked);
                          if (checked) {
                            const monthStart = `${year}-${String(month).padStart(2, "0")}-01`;
                            const monthEnd = `${year}-${String(month).padStart(2, "0")}-${String(
                              getDaysInMonth(year, month)
                            ).padStart(2, "0")}`;
                            setRange((current) => ({
                              ...current,
                              fromDate: monthStart,
                              toDate: monthEnd,
                            }));
                          } else {
                            setRange((current) => ({
                              ...current,
                              fromDate: "",
                              toDate: "",
                            }));
                          }
                        }}
                      />
                      <label className="form-check-label" htmlFor="attendance-range-whole-month">
                        Whole Month ({monthValueName(month)} {year})
                      </label>
                    </div>
                    {rangeError && (
                      <div className="alert alert-danger py-2 mt-2 mb-0" role="alert">
                        {rangeError}
                      </div>
                    )}
                  </div>
                  <div className="col-md-6">
                    <label className="form-label" htmlFor="range-status">Status</label>
                    <select
                      id="range-status"
                      className="form-select"
                      value={range.status}
                      onChange={(event) =>
                        setRange((current) => ({ ...current, status: event.target.value }))
                      }
                    >
                      <option value="P">Present</option>
                      <option value="HD">Half day</option>
                      <option value="A">Absent</option>
                    </select>
                  </div>
                  <div className="col-12">
                    <label className="form-label" htmlFor="attendance-range-remarks">Remarks</label>
                    <textarea
                      id="attendance-range-remarks"
                      className="form-control"
                      rows={3}
                      value={range.remarks}
                      onChange={(event) =>
                        setRange((current) => ({ ...current, remarks: event.target.value }))
                      }
                    />
                  </div>
                </div>

                {rangeResult && (
                  <div className="mt-3">
                    <div className="alert alert-success py-2">
                      Applied: {(rangeResult.applied_dates || []).length}
                    </div>
                    {rangeSkippedDates.length > 0 && (
                        <div className="table-responsive">
                          <table className="table table-sm table-bordered mb-0">
                            <thead className="table-light">
                              <tr><th>Date</th><th>Reason</th></tr>
                            </thead>
                            <tbody>
                              {rangeSkippedDates.map((item, index) => (
                                <tr key={`${item.date || item}-${index}`}>
                                  <td>{formatDisplayDate(item.date)}</td>
                                  <td>{item.reason || item}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                  </div>
                )}
              </div>
              <div className="modal-footer bg-light">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setRangeOpen(false)}
                  disabled={saving}
                >
                  Close
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={submitRange}
                  disabled={saving || Boolean(rangeError) || payslipLocked}
                >
                  {saving ? "Saving..." : "Apply range"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
};

const monthValueName = (month) => {
  const monthNumber = Number(month);
  if (!Number.isInteger(monthNumber) || monthNumber < 1 || monthNumber > 12) {
    return "Unknown month";
  }
  return new Intl.DateTimeFormat("en", { month: "long" }).format(
    new Date(2020, monthNumber - 1, 1)
  );
};

const AttendanceReports = ({
  monthValue,
  setMonthValue,
  officeLocations,
  entities,
  year,
  month,
}) => {
  const [officeLocationId, setOfficeLocationId] = useState("");
  const [attendanceMode, setAttendanceMode] = useState("");
  const [entityId, setEntityId] = useState("");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState(null);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const response = await getAttendanceGrid({
        year,
        month,
        ...(officeLocationId ? { office_location_id: officeLocationId } : {}),
        ...(attendanceMode ? { attendance_mode: attendanceMode } : {}),
        ...(entityId ? { entity_id: entityId } : {}),
      });
      setRows(Array.isArray(response?.data) ? response.data : []);
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to load attendance report."));
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [year, month, officeLocationId, attendanceMode, entityId]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const exportReport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const result = await downloadAttendanceReport({
        year,
        month,
        ...(officeLocationId ? { office_location_id: officeLocationId } : {}),
        ...(attendanceMode ? { attendance_mode: attendanceMode } : {}),
        ...(entityId ? { entity_id: entityId } : {}),
      });
      TriggerDownload(result.blob, result.filename);
      toast.success("Attendance report downloaded.");
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to download attendance report."));
    } finally {
      setExporting(false);
    }
  };

  const dayCount = getDaysInMonth(year, month);
  const dayHeaders = Array.from({ length: dayCount }, (_, index) => index + 1);

  return (
    <>
      <div className="d-flex align-items-end justify-content-between flex-wrap gap-3 mb-3">
        <div className="d-flex align-items-end flex-wrap gap-2">
          <MonthFilters monthValue={monthValue} setMonthValue={setMonthValue} />
          <div>
            <label className="form-label text-body mb-1" htmlFor="report-office">Office location</label>
            <select id="report-office" className="form-select" value={officeLocationId} onChange={(event) => setOfficeLocationId(event.target.value)}>
              <option value="">All locations</option>
              {officeLocations.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.office_location || item.location_name || item.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="form-label text-body mb-1" htmlFor="report-mode">Attendance mode</label>
            <select id="report-mode" className="form-select" value={attendanceMode} onChange={(event) => setAttendanceMode(event.target.value)}>
              <option value="">All modes</option>
              <option value="SELF">SELF</option>
              <option value="HR">HR</option>
            </select>
          </div>
          <div>
            <label className="form-label text-body mb-1" htmlFor="report-entity">Entity</label>
            <select id="report-entity" className="form-select" value={entityId} onChange={(event) => setEntityId(event.target.value)}>
              <option value="">All entities</option>
              {entities.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.entity_name || item.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <button type="button" className="btn btn-success" onClick={exportReport} disabled={exporting || loading}>
          {exporting ? "Downloading..." : "Export Excel"}
        </button>
      </div>

      <div className="alert alert-light border py-2">
        Reporting month: <strong>{monthValueName(month)} {year}</strong>
      </div>

      {loading ? (
        <div className="text-center py-5 text-body-secondary">Loading monthly report...</div>
      ) : (
        <div
          className="table-responsive border rounded"
          style={{
            maxHeight: "520px",
            width: "100%",
            maxWidth: "100%",
            minWidth: 0,
            overflowX: "auto",
            overflowY: "auto",
          }}
        >
          <table
            className="table table-sm table-bordered table-hover align-middle text-center mb-0"
            style={{ width: "max-content", minWidth: "100%" }}
          >
            <thead className="table-dark" style={{ position: "sticky", top: 0, zIndex: 2 }}>
              <tr>
                <th style={{ position: "sticky", left: 0, zIndex: 3, minWidth: "170px" }}>Employee</th>
                {dayHeaders.map((day) => (
                  <th key={day} style={{ minWidth: "48px" }}>{day}</th>
                ))}
                <th>P</th><th>HD</th><th>A</th><th>L</th><th>Paid</th><th>LOP</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr><td colSpan={dayCount + 7} className="text-body-secondary py-4">No report data for this month.</td></tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.employee_id}>
                    <td className="text-start bg-white" style={{ position: "sticky", left: 0, zIndex: 1 }}>
                      <button
                        type="button"
                        className="btn btn-link p-0 text-start"
                        onClick={() => setSelectedEmployee(row)}
                      >
                        {row.name}
                      </button>
                      <div className="small text-body-secondary">{row.emp_code}</div>
                    </td>
                    {dayHeaders.map((day) => {
                      const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                      return (
                        <td key={date}>
                          <StatusBadge code={row.days?.[date]} />
                        </td>
                      );
                    })}
                    <td>{row.summary?.present ?? 0}</td>
                    <td>{row.summary?.half_day ?? 0}</td>
                    <td>{row.summary?.absent ?? 0}</td>
                    <td>{row.summary?.leave ?? 0}</td>
                    <td>{row.summary?.paid_days ?? 0}</td>
                    <td>{row.summary?.lop_days ?? 0}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
      {selectedEmployee && (
        <EmployeeMonthDialog
          employee={selectedEmployee}
          year={year}
          month={month}
          close={() => setSelectedEmployee(null)}
          readOnly
        />
      )}
    </>
  );
};

const AttendanceSettings = () => {
  const [settings, setSettings] = useState({
    APPROVAL_DAY_OF_MONTH: "LAST_DAY",
    APPROVAL_TIME: "16:00",
  });
  const [rules, setRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState("");
  const [ruleDialog, setRuleDialog] = useState(false);
  const [editingRule, setEditingRule] = useState(null);
  const [rule, setRule] = useState({
    weekday: "1",
    weekOccurrences: "ALL",
  });

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const [settingsResponse, rulesResponse] = await Promise.all([
        getAttendanceSettings(),
        getWeekOffRules(),
      ]);
      const settingData = settingsResponse?.data || settingsResponse?.settings || settingsResponse || {};
      const settingsMap = Array.isArray(settingData)
        ? settingData.reduce((acc, item) => {
            acc[item.setting_key] = item.setting_value;
            return acc;
          }, {})
        : settingData;
      setSettings({
        ...settingsMap,
        APPROVAL_DAY_OF_MONTH:
          settingsMap.APPROVAL_DAY_OF_MONTH ?? "LAST_DAY",
        APPROVAL_TIME: settingsMap.APPROVAL_TIME ?? "16:00",
      });
      setRules(normalizeWeekOffRules(rulesResponse));
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to load attendance settings."));
      setSettings({
        APPROVAL_DAY_OF_MONTH: "LAST_DAY",
        APPROVAL_TIME: "16:00",
      });
      setRules([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const saveSetting = async (key) => {
    const value = String(settings[key] ?? "").trim();
    if (key === "APPROVAL_DAY_OF_MONTH") {
      if (!isValidApprovalDay(value)) {
        toast.error("Choose a day from 1 to 28 or the last day of the attendance month.");
        return;
      }
    }
    if (key === "APPROVAL_TIME" && !isValidApprovalTime(value)) {
      toast.error("Approval time must be in 24-hour HH:MM format.");
      return;
    }
    if (key === "BACKDATE_DAYS" && (!/^\d+$/.test(value))) {
      toast.error("Backdate days must be a whole number.");
      return;
    }
    setSavingKey(key);
    try {
      await updateAttendanceSetting({ setting_key: key, setting_value: value });
      toast.success("Attendance setting saved.");
      await loadSettings();
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to save attendance setting."));
    } finally {
      setSavingKey("");
    }
  };

  const openRuleDialog = (item = null) => {
    setEditingRule(item);
    setRule({
      weekday: String(getWeekOffDay(item) || "1"),
      weekOccurrences: getWeekOffOccurrences(item),
    });
    setRuleDialog(true);
  };

  const submitRule = async () => {
    if (!rule.weekday) {
      toast.error("Select a weekday.");
      return;
    }
    setSavingKey("rule");
    try {
      await saveWeekOffRule(
        {
          weekday: Number(rule.weekday),
          weeks: rule.weekOccurrences,
          week_occurrences: rule.weekOccurrences,
        },
        editingRule?.id
      );
      toast.success(editingRule ? "Week-off rule updated." : "Week-off rule added.");
      setRuleDialog(false);
      await loadSettings();
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to save week-off rule."));
    } finally {
      setSavingKey("");
    }
  };

  const removeRule = async (id) => {
    if (!window.confirm("Delete this week-off rule?")) return;
    setSavingKey(`delete-${id}`);
    try {
      await deleteWeekOffRule(id);
      toast.success("Week-off rule deleted.");
      await loadSettings();
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to delete week-off rule."));
    } finally {
      setSavingKey("");
    }
  };

  if (loading) {
    return <div className="text-center py-5 text-body-secondary">Loading attendance settings...</div>;
  }

  return (
    <>
      <div className="row g-3">
        {[
          { key: "BACKDATE_DAYS", label: "Backdate days", type: "number" },
          { key: "APPROVAL_DAY_OF_MONTH", label: "Approval day of month", type: "select" },
          { key: "APPROVAL_TIME", label: "Approval time (IST)", type: "time" },
        ].map((item) => (
          <div className="col-12 col-xl-6" key={item.key}>
            <div className="border rounded p-3 h-100">
              <label className="form-label text-body fw-semibold" htmlFor={`setting-${item.key}`}>
                {item.label}
              </label>
              <div className="d-flex gap-2">
                {item.key === "APPROVAL_DAY_OF_MONTH" ? (
                  <select
                    id={`setting-${item.key}`}
                    className="form-select"
                    value={settings[item.key] ?? "LAST_DAY"}
                    onChange={(event) =>
                      setSettings((current) => ({ ...current, [item.key]: event.target.value }))
                    }
                  >
                    {Array.from({ length: 28 }, (_, index) => String(index + 1)).map((day) => (
                      <option key={day} value={day}>{day}</option>
                    ))}
                    <option value="LAST_DAY">Last day of the attendance month</option>
                  </select>
                ) : (
                  <input
                    id={`setting-${item.key}`}
                    type={item.type}
                    min={item.key === "BACKDATE_DAYS" ? 0 : undefined}
                    step={item.key === "APPROVAL_TIME" ? 60 : undefined}
                    className="form-control"
                    value={settings[item.key] ?? ""}
                    onChange={(event) =>
                      setSettings((current) => ({ ...current, [item.key]: event.target.value }))
                    }
                  />
                )}
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => saveSetting(item.key)}
                  disabled={savingKey === item.key}
                >
                  {savingKey === item.key ? "Saving..." : "Save"}
                </button>
              </div>
              {/* {item.key === "APPROVAL_DAY_OF_MONTH" && (
                <div className="form-text mt-2">
                  LAST_DAY means the actual final calendar date of the attendance month. For
                  example, October 2026 attendance with LAST_DAY and 16:00 becomes approvable on
                  October 31 at 4:00 PM IST. The cutoff is not shifted for weekends or holidays.
                </div>
              )} */}
            </div>
          </div>
        ))}
      </div>

      <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mt-4 mb-3">
        <div>
          <h5 className="text-body fw-bold mb-1">Week-off rules</h5>
          <p className="text-body-secondary mb-0">
            Weekdays use ISO values 1 (Monday) through 7 (Sunday).
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => openRuleDialog()}>
          + Add Rule
        </button>
      </div>

      <div className="table-responsive border rounded">
        <table className="table table-bordered table-hover align-middle mb-0">
          <thead className="table-light">
            <tr><th>Weekday</th><th>Occurrences</th><th className="text-center">Actions</th></tr>
          </thead>
          <tbody>
            {rules.length === 0 ? (
              <tr><td colSpan="3" className="text-body-secondary text-center py-4">No week-off rules configured.</td></tr>
            ) : (
              rules.map((item) => (
                <tr key={item.id}>
                  <td>{getWeekdayLabel(item)}</td>
                  <td>{getWeekOffOccurrences(item)}</td>
                  <td className="text-center">
                    <button type="button" className="btn btn-sm btn-outline-primary me-2" onClick={() => openRuleDialog(item)}>Edit</button>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-danger"
                      onClick={() => removeRule(item.id)}
                      disabled={savingKey === `delete-${item.id}`}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {ruleDialog &&
        createPortal(
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="week-off-rule-modal-title"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && !savingKey) setRuleDialog(false);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape" && !savingKey) {
                event.stopPropagation();
                setRuleDialog(false);
              }
            }}
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 10001,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              overflowY: "auto",
              padding: "1rem",
              background: "rgba(0, 0, 0, 0.5)",
            }}
          >
            <div className="modal-dialog modal-dialog-centered w-100 m-0" style={{ maxWidth: "640px" }}>
              <div className="modal-content shadow border-0">
                <div className="modal-header bg-light d-flex justify-content-between align-items-center">
                  <h5 className="modal-title fw-semibold" id="week-off-rule-modal-title">
                    {editingRule ? "Edit week-off rule" : "Add week-off rule"}
                  </h5>
                  <button
                    type="button"
                    className="btn-close"
                    aria-label="Close"
                    onClick={() => setRuleDialog(false)}
                    disabled={Boolean(savingKey)}
                  />
                </div>
                <div className="modal-body p-3 p-lg-4">
                  <div className="row g-3">
                    <div className="col-12">
                      <label className="form-label" htmlFor="week-off-weekday">Weekday</label>
                      <select
                        id="week-off-weekday"
                        className="form-select"
                        value={rule.weekday}
                        onChange={(event) =>
                          setRule((current) => ({ ...current, weekday: event.target.value }))
                        }
                      >
                        {["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((name, index) => (
                          <option key={name} value={String(index + 1)}>{index + 1} - {name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="col-12">
                      <label className="form-label" htmlFor="week-off-occurrences">Occurrences</label>
                      <input
                        id="week-off-occurrences"
                        className="form-control"
                        placeholder="ALL or 1,3"
                        value={rule.weekOccurrences}
                        onChange={(event) =>
                          setRule((current) => ({
                            ...current,
                            weekOccurrences: event.target.value.toUpperCase(),
                          }))
                        }
                      />
                      <div className="form-text">
                        Use ALL or comma-separated week occurrences, for example 1,3.
                      </div>
                    </div>
                  </div>
                </div>
                <div className="modal-footer bg-light">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setRuleDialog(false)}
                    disabled={Boolean(savingKey)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={submitRule}
                    disabled={Boolean(savingKey)}
                  >
                    {savingKey === "rule" ? "Saving..." : "Save rule"}
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

const HRMonthlyApprovalControls = ({
  year,
  month,
  viewMode,
  setViewMode,
  statusFilter,
  setStatusFilter,
  managerRows,
  toolbarControls,
  managerApproveAllControl,
  onManagerApprovalAction,
  onManagerRefresh,
  refreshKey,
}) => {
  const { can } = useContext(AppContext);
  const canReadAllAttendance = can("attendance.read.all");
  const [rows, setRows] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [gridError, setGridError] = useState("");
  const [pendingAction, setPendingAction] = useState(null);
  const [comments, setComments] = useState("");
  const [lastResult, setLastResult] = useState(null);
  const [reviewEmployee, setReviewEmployee] = useState(null);

  const loadGrid = useCallback(async () => {
    if (!canReadAllAttendance) {
      setRows([]);
      setSelectedIds([]);
      setGridError("");
      return;
    }
    setLoading(true);
    setGridError("");
    try {
      const response = await getAttendanceGrid({ year, month });
      const data = Array.isArray(response?.data)
        ? response.data
        : Array.isArray(response?.rows)
        ? response.rows
        : [];
      setRows(data);
      setSelectedIds([]);
    } catch (error) {
      const message = getErrorMessage(error, "Failed to load monthly attendance approvals.");
      setGridError(message);
      toast.error(message);
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [year, month, canReadAllAttendance]);

  useEffect(() => {
    loadGrid();
  }, [loadGrid, refreshKey]);

  useEffect(() => {
    const refresh = () => loadGrid();
    window.addEventListener("attendance-payslip-lock-changed", refresh);
    window.addEventListener("payslips-unlocked", refresh);
    return () => {
      window.removeEventListener("attendance-payslip-lock-changed", refresh);
      window.removeEventListener("payslips-unlocked", refresh);
    };
  }, [loadGrid]);

  useEffect(() => {
    setSelectedIds([]);
  }, [viewMode, statusFilter]);

  const approvalMonthRows = [...rows, ...managerRows];
  const fallbackApprovableAt =
    approvalMonthRows.find((row) => row.approvable_at)?.approvable_at;
  const fallbackApprovableFrom =
    approvalMonthRows.find((row) => row.approvable_from)?.approvable_from;
  const fallbackCanApprove =
    approvalMonthRows.find((row) => typeof row.can_approve === "boolean")?.can_approve;

  const displayedRows = useMemo(() => {
    if (viewMode === "manager") {
      return managerRows.map((row) => ({
        ...row,
        approval_status_code: getApprovalStatusCode(row) || null,
        approval_status: getApprovalStatusLabel(row) || "Not Started",
        managerApproval: row,
      }));
    }

    const managerRowsByEmployee = new Map(
      managerRows.map((row) => [Number(row.employee_id), row])
    );
    const gridEmployeeIds = new Set();
    const combined = rows.map((row) => {
      const employeeId = Number(row.employee_id);
      gridEmployeeIds.add(employeeId);
      const managerApproval = managerRowsByEmployee.get(employeeId);
      const statusRecord = getApprovalStatusCode(row) ? row : managerApproval || row;
      const statusCode = getApprovalStatusCode(statusRecord);
      return {
        ...row,
        approval_status_id:
          row.approval_status_id ?? managerApproval?.status_id ?? null,
        approval_status_code: statusCode || null,
        approval_status:
          getApprovalStatusLabel(statusRecord) || "Not Started",
        approvable_at:
          row.approvable_at ||
          managerApproval?.approvable_at ||
          fallbackApprovableAt,
        approvable_from:
          row.approvable_from ||
          managerApproval?.approvable_from ||
          fallbackApprovableFrom,
        can_approve:
          row.can_approve ??
          managerApproval?.can_approve ??
          fallbackCanApprove,
        payslip_locked:
          row.payslip_locked ?? managerApproval?.payslip_locked ?? false,
        managerApproval,
      };
    });

    managerRows.forEach((managerApproval) => {
      const employeeId = Number(managerApproval.employee_id);
      if (gridEmployeeIds.has(employeeId)) return;
      combined.push({
        ...managerApproval,
        approval_status_id: managerApproval.status_id ?? null,
        approval_status_code: getApprovalStatusCode(managerApproval) || null,
        approval_status:
          getApprovalStatusLabel(managerApproval) || "Not Started",
        managerApproval,
      });
    });
    return combined;
  }, [
    rows,
    managerRows,
    viewMode,
    fallbackApprovableAt,
    fallbackApprovableFrom,
    fallbackCanApprove,
  ]);

  const approvalRows = displayedRows.filter((row) =>
    ["P", "A"].includes(getApprovalStatusCode(row))
  );
  const tableRows = viewMode === "hr"
    ? displayedRows.filter((row) => {
        const statusCode = getApprovalStatusCode(row);
        if (statusFilter === "ALL") return true;
        if (statusFilter === "N") return !statusCode;
        return statusCode === statusFilter;
      })
    : displayedRows;
  const pendingRows = approvalRows.filter((row) => getApprovalStatusCode(row) === "P");
  const approvedRows = approvalRows.filter((row) => getApprovalStatusCode(row) === "A");
  const selectedRows = tableRows.filter((row) =>
    selectedIds.includes(Number(row.employee_id))
  );
  const selectedPendingRows = selectedRows.filter((row) => getApprovalStatusCode(row) === "P");
  const selectedApprovedRows = selectedRows.filter((row) => getApprovalStatusCode(row) === "A");
  const canApproveSelected =
    selectedRows.length > 0 &&
    selectedPendingRows.length === selectedRows.length &&
    selectedPendingRows.every(
      (row) => row.can_approve !== false && !isAttendanceActionLocked(row)
    );
  const canReopenSelected =
    selectedRows.length > 0 &&
    selectedApprovedRows.length === selectedRows.length &&
    selectedApprovedRows.every((row) => !isAttendanceActionLocked(row));
  const canApproveAll =
    pendingRows.some(
      (row) => row.can_approve !== false && !isAttendanceActionLocked(row)
    );
  const canReopenAll = approvedRows.some(
    (row) => !isAttendanceActionLocked(row)
  );

  const openAction = (action, scope, employee = null) => {
    setComments("");
    setPendingAction({ action, scope, employee });
  };

  const closeAction = () => {
    if (!processing) setPendingAction(null);
  };

  const submitAction = async () => {
    if (!pendingAction || processing) return;
    if (!Number.isInteger(year) || year < 1 || !Number.isInteger(month) || month < 1 || month > 12) {
      toast.error("Choose a valid attendance year and month.");
      return;
    }

    const employeeIds = pendingAction.scope === "selected"
      ? selectedRows.map((row) => Number(row.employee_id))
      : pendingAction.scope === "employee"
      ? [Number(pendingAction.employee?.employee_id)]
      : [];
    if (
      pendingAction.scope !== "all" &&
      (!employeeIds.length ||
        employeeIds.length > 500 ||
        employeeIds.some((id) => !Number.isInteger(id) || id <= 0))
    ) {
      toast.error("Select between 1 and 500 employees with valid employee IDs.");
      return;
    }
    if (
      pendingAction.scope !== "all" &&
      pendingAction.scope === "employee" &&
      isAttendanceActionLocked(pendingAction.employee)
    ) {
      toast.error("Unlock the employee payslip before changing attendance.");
      return;
    }

    const payload = {
      year,
      month,
      comments,
      ...(pendingAction.scope === "all" ? {} : { employee_ids: employeeIds }),
    };
    const endpoints = {
      approve: pendingAction.scope === "all"
        ? approveAllAttendanceMonths
        : approveSelectedAttendanceMonths,
      reopen: pendingAction.scope === "all"
        ? reopenAllAttendanceMonths
        : pendingAction.scope === "employee"
        ? reopenAttendanceMonth
        : reopenSelectedAttendanceMonths,
    };
    const requestPayload = pendingAction.scope === "employee"
      ? pendingAction.action === "approve"
        ? { employee_ids: employeeIds, year, month, comments }
        : { employee_id: employeeIds[0], year, month, comments }
      : payload;
    const endpoint = endpoints[pendingAction.action];

    setProcessing(true);
    try {
      if (viewMode === "manager" && pendingAction.action === "approve") {
        const managerActionRows = pendingAction.scope === "employee"
          ? [pendingAction.employee]
          : selectedRows;
        const results = [];
        for (const row of managerActionRows) {
          try {
            await processAttendanceApproval({
              action: "approve",
              id: row.id,
              comments: comments.trim(),
            });
            results.push({ ...row, status: "approved" });
          } catch (error) {
            if (pendingAction.scope === "employee") throw error;
            results.push({
              ...row,
              status: "skipped",
              reason: getErrorMessage(error, "Approval failed."),
            });
          }
        }
        const succeeded = results.filter((item) => item.status === "approved").length;
        const skipped = results
          .filter((item) => item.status === "skipped")
          .map((item) => ({
            ...item,
            employeeName: item.employee_name || item.name || `Employee ${item.employee_id}`,
          }));
        setLastResult({
          actionLabel: "Approve",
          message: "Selected manager approvals processed.",
          successCount: succeeded,
          skippedCount: skipped.length,
          successful: results
            .filter((item) => item.status === "approved")
            .map((item) => ({
              ...item,
              employeeName:
                item.employee_name || item.name || `Employee ${item.employee_id}`,
            })),
          skipped,
        });
        if (succeeded) toast.success(`${succeeded} attendance record(s) approved.`);
        setPendingAction(null);
        await Promise.all([loadGrid(), onManagerRefresh()]);
        return;
      }

      const response = await endpoint(requestPayload);
      const namesById = new Map(
        displayedRows.map((row) => [
          Number(row.employee_id),
          row.employee_name || row.name || row.employee_code || `Employee ${row.employee_id}`,
        ])
      );
      const summary = summarizeAttendanceAction(
        response,
        pendingAction.action,
        namesById
      );

      setLastResult({
        actionLabel: actionTitle,
        ...summary,
      });
      if (response?.message && summary.skippedCount === 0) {
        toast.success(response.message);
      } else if (response?.message) {
        toast.success(
          `${response.message}: ${summary.successCount} succeeded, ${summary.skippedCount} skipped.`
        );
      }
      setPendingAction(null);
      await Promise.all([loadGrid(), onManagerRefresh()]);
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to update attendance approvals."));
    } finally {
      setProcessing(false);
    }
  };

  const toggleSelection = (employeeId, checked) => {
    const id = Number(employeeId);
    if (checked && !selectedIds.includes(id) && selectedIds.length >= 500) {
      toast.error("A maximum of 500 employees can be selected.");
      return;
    }
    setSelectedIds((current) =>
      checked
        ? current.includes(id) ? current : [...current, id]
        : current.filter((selectedId) => selectedId !== id)
    );
  };

  const actionTitle = pendingAction?.action === "approve" ? "Approve" : "Reopen";
  const targetCount = pendingAction?.scope === "all"
    ? pendingAction?.action === "approve" ? pendingRows.length : approvedRows.length
    : pendingAction?.scope === "employee" ? 1 : selectedRows.length;
  const monthLabel = `${monthValueName(month)} ${year}`;
  const approvalCutoffRow = pendingRows.find(
    (row) =>
      !isAttendanceActionLocked(row) &&
      (row.can_approve === false || row.managerApproval?.can_approve === false)
  );
  const approvalCutoff =
    formatApprovalAvailability(
      approvalCutoffRow?.approvable_at || approvalCutoffRow?.managerApproval?.approvable_at
    ) ||
    formatAttendanceDisplayDate(
      approvalCutoffRow?.approvable_from || approvalCutoffRow?.managerApproval?.approvable_from
    );

  return (
    <>
      {canReadAllAttendance && <div className="btn-group mb-3" role="group" aria-label="Approval view">
        <button
          type="button"
          className={`btn ${viewMode === "manager" ? "btn-primary" : "btn-outline-primary"}`}
          aria-pressed={viewMode === "manager"}
          onClick={() => setViewMode("manager")}
        >
          Manager
        </button>
        <button
          type="button"
          className={`btn ${viewMode === "hr" ? "btn-primary" : "btn-outline-primary"}`}
          aria-pressed={viewMode === "hr"}
          onClick={() => setViewMode("hr")}
        >
          HR
        </button>
      </div>}
      <div className="d-flex align-items-end flex-wrap gap-2 mb-3">
        {toolbarControls}
        <div>
          <label className="form-label text-body mb-1" htmlFor="approval-status-filter">
            Status
          </label>
          <select
            id="approval-status-filter"
            className="form-select"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            {viewMode === "hr" && <option value="ALL">All statuses</option>}
            <option value="P">Pending</option>
            <option value="A">Approved</option>
            <option value="R">Rejected</option>
            {viewMode === "hr" && <option value="N">Not Started</option>}
          </select>
        </div>
        {managerApproveAllControl}
        <div className="d-flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-success"
            onClick={() => openAction("approve", "selected")}
            disabled={loading || processing || !canApproveSelected}
          >
            Approve selected{selectedRows.length ? ` (${selectedRows.length})` : ""}
          </button>
          {viewMode === "hr" && (
            <>
              <button
                type="button"
                className="btn btn-outline-success"
                onClick={() => openAction("approve", "all")}
                disabled={loading || processing || !canApproveAll}
              >
                Approve All ({pendingRows.length})
              </button>
              <button
                type="button"
                className="btn btn-warning text-dark"
                onClick={() => openAction("reopen", "selected")}
                disabled={loading || processing || !canReopenSelected}
              >
                Reopen selected{selectedIds.length ? ` (${selectedIds.length})` : ""}
              </button>
              <button
                type="button"
                className="btn btn-warning text-dark"
                onClick={() => openAction("reopen", "all")}
                disabled={loading || processing || !canReopenAll}
              >
                Reopen all approved ({approvedRows.length})
              </button>
            </>
          )}
          <button
            type="button"
            className="btn btn-outline-secondary"
            onClick={() => Promise.all([canReadAllAttendance ? loadGrid() : Promise.resolve(), onManagerRefresh()])}
            disabled={loading || processing}
          >
            Refresh
          </button>
        </div>
      </div>

      {viewMode === "hr" &&
        !canApproveAll &&
        approvalCutoffRow && (
        <div className="alert alert-warning py-2" role="status">
          {approvalCutoff
            ? `Attendance approvals open on ${approvalCutoff}.`
            : "Approval is not yet available for this month."}
        </div>
      )}

      {lastResult && (
        <div className="alert alert-light border" role="status">
          <div className="fw-semibold">
            {lastResult.message || `${lastResult.actionLabel} request completed.`}
          </div>
          <div>
            {lastResult.successCount} succeeded · {lastResult.skippedCount} skipped
          </div>
          {lastResult.successful?.length > 0 && (
            <ul className="mb-0 mt-2">
              {lastResult.successful.map((item, index) => (
                <li key={`success-${item.employee_id || "unknown"}-${index}`}>
                  <strong>{item.employeeName}:</strong> {item.status}
                </li>
              ))}
            </ul>
          )}
          {lastResult.skipped.length > 0 && (
            <ul className="mb-0 mt-2">
              {lastResult.skipped.map((item, index) => (
                <li key={`${item.employee_id || "unknown"}-${index}`}>
                  <strong>{item.employeeName}:</strong> {item.reason || "Skipped by the server."}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {gridError && (
        <div className="alert alert-danger" role="alert">
          {gridError}
          <button type="button" className="btn btn-sm btn-outline-danger ms-2" onClick={loadGrid}>
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="text-center py-4 text-body-secondary">
          <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
          Loading monthly approvals...
        </div>
      ) : (
        <div className="table-responsive border rounded">
          <table className="table table-bordered table-hover align-middle mb-0">
            <thead className="table-dark">
              <tr>
                <th scope="col">Select</th>
                <th scope="col">Employee</th>
                <th scope="col">Status</th>
                <th scope="col">Payroll</th>
                <th scope="col">Approval available at</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {displayedRows.length === 0 ? (
                <tr>
                  <td colSpan="6" className="text-center text-body-secondary py-4">
                    {viewMode === "hr" && statusFilter !== "ALL"
                      ? `No ${statusFilter === "N" ? "not started" : getApprovalStatusLabel({ status_code: statusFilter }).toLowerCase()} attendance records for ${monthLabel}.`
                      : `No employees found for ${monthLabel}.`}
                  </td>
                </tr>
              ) : tableRows.map((row) => {
                const statusCode = getApprovalStatusCode(row);
                const statusLabel = getApprovalStatusLabel(row) || "Not Started";
                const employeeId = Number(row.employee_id);
                const selectable = ["P", "A"].includes(statusCode) &&
                  (viewMode === "hr" || statusCode === "P") &&
                  !isAttendanceActionLocked(row) &&
                  Number.isInteger(employeeId) && employeeId > 0;
                const managerApproval = row.managerApproval;
                return (
                  <tr key={employeeId || row.id}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Select ${row.employee_name || row.name || `employee ${employeeId}`}`}
                        checked={selectedIds.includes(employeeId)}
                        onChange={(event) => toggleSelection(employeeId, event.target.checked)}
                        disabled={!selectable || loading || processing}
                      />
                    </td>
                    <td>
                      <strong>{row.employee_name || row.name || "—"}</strong>
                      <span className="d-block small text-body-secondary">
                        {row.emp_code || row.employee_code || row.old_employee_code || "—"}
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${getApprovalStatusBadgeClass(statusCode)}`}>
                        {statusLabel}
                      </span>
                    </td>
                    <td>
                      <PayrollStatusCell record={row} year={year} month={month} />
                    </td>
                    <td>
                      {formatApprovalAvailability(row.approvable_at || managerApproval?.approvable_at) ||
                        formatAttendanceDisplayDate(row.approvable_from || managerApproval?.approvable_from)}
                    </td>
                    <td>
                      <div className="d-flex flex-wrap gap-2">
                        {viewMode === "manager" && managerApproval && (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-primary"
                            onClick={() =>
                              setReviewEmployee({
                                ...managerApproval,
                                name: managerApproval.employee_name || managerApproval.name,
                                managerApproval,
                              })
                            }
                          >
                            Review
                          </button>
                        )}
                        {viewMode === "hr" && statusCode && Number.isInteger(employeeId) && employeeId > 0 && (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-primary"
                            onClick={() =>
                              setReviewEmployee({
                                ...row,
                                name: row.employee_name || row.name,
                                managerApproval: null,
                              })
                            }
                          >
                            Review
                          </button>
                        )}
                        {statusCode === "P" && viewMode === "manager" && (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-success"
                            onClick={() => openAction("approve", "employee", managerApproval)}
                            disabled={
                              loading ||
                              processing ||
                              row.can_approve === false ||
                              managerApproval?.can_approve === false ||
                              isAttendanceActionLocked(row)
                            }
                          >
                            Approve
                          </button>
                        )}
                        {statusCode === "P" && viewMode === "hr" && (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-success"
                            onClick={() => openAction("approve", "employee", row)}
                            disabled={
                              loading ||
                              processing ||
                              row.can_approve === false ||
                              managerApproval?.can_approve === false ||
                              isAttendanceActionLocked(row)
                            }
                          >
                            Approve
                          </button>
                        )}
                        {statusCode === "A" && viewMode === "hr" && (
                          <button
                            type="button"
                            className="btn btn-sm btn-warning text-dark"
                            onClick={() => openAction("reopen", "employee", row)}
                            disabled={loading || processing || isAttendanceActionLocked(row)}
                          >
                            Reopen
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

      {reviewEmployee && (
        <EmployeeMonthDialog
          employee={reviewEmployee}
          managerApproval={viewMode === "manager" ? reviewEmployee.managerApproval : null}
          onManagerApprovalAction={onManagerApprovalAction}
          year={year}
          month={month}
          close={() => setReviewEmployee(null)}
          readOnly
        />
      )}

      {pendingAction && createPortal(
        <div
          className="modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="hr-approval-confirm-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeAction();
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation();
              closeAction();
            }
          }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 10001,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            overflowY: "auto",
            padding: "1rem",
            background: "rgba(0, 0, 0, 0.5)",
          }}
        >
          <div className="modal-dialog modal-dialog-centered w-100 m-0" style={{ maxWidth: "640px" }}>
            <div className="modal-content shadow border-0">
              <div className="modal-header bg-light d-flex justify-content-between align-items-center">
                <h5 className="modal-title fw-semibold" id="hr-approval-confirm-title">
                  Confirm {actionTitle.toLowerCase()} attendance
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  aria-label="Close"
                  onClick={closeAction}
                  disabled={processing}
                />
              </div>
              <div className="modal-body p-3 p-lg-4">
                <p>
                  {actionTitle} {targetCount} employee-month{targetCount === 1 ? "" : "s"} for{" "}
                  <strong>{monthLabel}</strong>?
                </p>
                {pendingAction.action === "approve" &&
                  (pendingAction.scope === "employee"
                    ? pendingAction.employee?.can_approve === false
                    : pendingAction.scope === "all"
                    ? !canApproveAll
                    : !canApproveSelected) && (
                    <div className="alert alert-warning">
                      Approval is not yet available. The backend returns the exact configured
                      cutoff if approval is attempted early.
                    </div>
                  )}
                <label className="form-label" htmlFor="hr-approval-comments">
                  Comments (optional)
                </label>
                <textarea
                  id="hr-approval-comments"
                  className="form-control"
                  rows={3}
                  value={comments}
                  onChange={(event) => setComments(event.target.value)}
                  disabled={processing}
                />
              </div>
              <div className="modal-footer bg-light">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={closeAction}
                  disabled={processing}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className={`btn ${pendingAction.action === "approve" ? "btn-success" : "btn-warning"}`}
                  onClick={submitAction}
                  disabled={processing || targetCount === 0}
                >
                  {processing ? "Processing..." : actionTitle}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};

const ManagerApprovals = () => {
  const [viewMode, setViewMode] = useState("manager");
  const [status, setStatus] = useState("P");
  const [hrStatus, setHrStatus] = useState("ALL");
  const [monthValue, setMonthValue] = useState(formatMonthInput(now));
  const [gridRefreshKey, setGridRefreshKey] = useState(0);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [approveAllOpen, setApproveAllOpen] = useState(false);
  const [approveAllComments, setApproveAllComments] = useState("");
  const [approveAllResult, setApproveAllResult] = useState(null);

  const { year, month } = parseMonth(monthValue);

  const loadApprovals = useCallback(async () => {
    setLoading(true);
    try {
      const response = await getAttendanceApprovals(status);
      setRows(
        Array.isArray(response?.data)
          ? response.data
          : Array.isArray(response?.approvals)
          ? response.approvals
          : []
      );
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to load attendance approvals."));
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    loadApprovals();
  }, [loadApprovals]);

  useEffect(() => {
    const refresh = () => {
      loadApprovals();
      setGridRefreshKey((current) => current + 1);
    };
    window.addEventListener("attendance-payslip-lock-changed", refresh);
    window.addEventListener("payslips-unlocked", refresh);
    return () => {
      window.removeEventListener("attendance-payslip-lock-changed", refresh);
      window.removeEventListener("payslips-unlocked", refresh);
    };
  }, [loadApprovals]);

  const filteredRows = rows.filter(
    (row) => Number(row.year) === year && Number(row.month) === month
  );
  const pendingRows = filteredRows.filter((row) => getApprovalStatusCode(row) === "P");
  const pendingCount = pendingRows.length;
  const actionablePendingCount = pendingRows.filter(
    (row) => !isPayslipLocked(row) && row.can_approve !== false
  ).length;
  const unavailableApproval = pendingRows.find(
    (row) => row.can_approve === false && !isPayslipLocked(row)
  );
  const unavailableAllAvailability = unavailableApproval
    ? formatApprovalAvailability(unavailableApproval.approvable_at) ||
      formatAttendanceDisplayDate(unavailableApproval.approvable_from)
    : "";

  const approveAll = async () => {
    if (unavailableApproval) {
      toast.error(
        unavailableAllAvailability
          ? `Approval window opens on ${unavailableAllAvailability}.`
          : "This attendance month is not yet in the approval window."
      );
      return;
    }
    setProcessing(true);
    try {
      const response = await processAttendanceApproval({
        action: "approve_all",
        year,
        month,
        comments: approveAllComments.trim(),
      });
      const namesById = new Map(
        pendingRows.map((row) => [
          Number(row.employee_id),
          row.employee_name || row.name || `Employee ${row.employee_id}`,
        ])
      );
      const summary = summarizeAttendanceAction(response, "approve", namesById);
      setApproveAllResult(summary);
      toast.success(
        `${summary.successCount} attendance record(s) approved; ${summary.skippedCount} skipped.`
      );
      setApproveAllOpen(false);
      await loadApprovals();
      setGridRefreshKey((current) => current + 1);
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to approve all attendance."));
    } finally {
      setProcessing(false);
    }
  };

  const handleManagerApprovalAction = async (approval, action, comments) => {
    if (!approval?.id || processing) return false;
    if (action === "reject" && !comments.trim()) {
      toast.error("Rejection comments are required.");
      return false;
    }
    if (isPayslipLocked(approval)) {
      toast.error("Unlock the employee payslip before changing attendance.");
      return false;
    }
    if (approval.can_approve === false) {
      const availability =
        formatApprovalAvailability(approval.approvable_at) ||
        formatAttendanceDisplayDate(approval.approvable_from);
      toast.error(
        availability
          ? `Approval window opens on ${availability}.`
          : "This attendance month is not yet in the approval window."
      );
      return false;
    }
    setProcessing(true);
    try {
      await processAttendanceApproval({
        action,
        id: approval.id,
        comments: comments.trim(),
      });
      toast.success(action === "approve" ? "Attendance approved." : "Attendance rejected.");
      await loadApprovals();
      setGridRefreshKey((current) => current + 1);
      return true;
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to process attendance approval."));
      return false;
    } finally {
      setProcessing(false);
    }
  };

  return (
    <>
      <HRMonthlyApprovalControls
        year={year}
        month={month}
        viewMode={viewMode}
        setViewMode={setViewMode}
        statusFilter={viewMode === "manager" ? status : hrStatus}
        setStatusFilter={viewMode === "manager" ? setStatus : setHrStatus}
        managerRows={filteredRows}
        onManagerApprovalAction={handleManagerApprovalAction}
        onManagerRefresh={loadApprovals}
        refreshKey={gridRefreshKey}
        toolbarControls={
          <div className="d-flex align-items-end flex-wrap gap-2">
            <MonthFilters monthValue={monthValue} setMonthValue={setMonthValue} />
          </div>
        }
        managerApproveAllControl={
          viewMode === "manager" && status === "P" ? (
            <button
              type="button"
              className="btn btn-success"
              onClick={() => {
                setApproveAllComments("");
                setApproveAllOpen(true);
              }}
              disabled={loading || actionablePendingCount === 0 || Boolean(unavailableApproval)}
            >
              Approve All ({pendingCount})
            </button>
          ) : null
        }
      />

      {approveAllResult && (
        <div className="alert alert-light border" role="status">
          <div className="fw-semibold">
            {approveAllResult.message || "Manager approve-all request completed."}
          </div>
          <div>
            {approveAllResult.successCount} succeeded · {approveAllResult.skippedCount} skipped
          </div>
          {approveAllResult.successful.length > 0 && (
            <ul className="mb-0 mt-2">
              {approveAllResult.successful.map((item, index) => (
                <li key={`approved-${item.employee_id || "employee"}-${index}`}>
                  <strong>{item.employeeName}:</strong> approved
                </li>
              ))}
            </ul>
          )}
          {approveAllResult.skipped.length > 0 && (
            <ul className="mb-0 mt-2">
              {approveAllResult.skipped.map((item, index) => (
                <li key={`skipped-${item.employee_id || "employee"}-${index}`}>
                  <strong>{item.employeeName}:</strong>{" "}
                  {item.reason || "Skipped by the server."}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {approveAllOpen &&
        createPortal(
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="approve-all-attendance-modal-title"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && !processing) setApproveAllOpen(false);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape" && !processing) {
                event.stopPropagation();
                setApproveAllOpen(false);
              }
            }}
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 10001,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              overflowY: "auto",
              padding: "1rem",
              background: "rgba(0, 0, 0, 0.5)",
            }}
          >
            <div className="modal-dialog modal-dialog-centered w-100 m-0" style={{ maxWidth: "640px" }}>
              <div className="modal-content shadow border-0">
                <div className="modal-header bg-light d-flex justify-content-between align-items-center">
                  <h5 className="modal-title fw-semibold" id="approve-all-attendance-modal-title">
                    Approve all attendance
                  </h5>
                  <button
                    type="button"
                    className="btn-close"
                    aria-label="Close"
                    onClick={() => setApproveAllOpen(false)}
                    disabled={processing}
                  />
                </div>
                <div className="modal-body p-3 p-lg-4">
                  <p>
                    Approve <strong>{pendingCount}</strong> pending employee-month request(s) for{" "}
                    <strong>{monthValueName(month)} {year}</strong>?
                  </p>
                  {unavailableApproval && (
                    <div className="alert alert-warning">
                      Approval window opens on {unavailableAllAvailability || "the scheduled date"}.
                    </div>
                  )}
                  <div>
                    <label className="form-label" htmlFor="approve-all-comments">
                      Optional comments
                    </label>
                    <textarea
                      id="approve-all-comments"
                      className="form-control"
                      rows={3}
                      value={approveAllComments}
                      onChange={(event) => setApproveAllComments(event.target.value)}
                    />
                  </div>
                </div>
                <div className="modal-footer bg-light">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setApproveAllOpen(false)}
                    disabled={processing}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn btn-success"
                    onClick={approveAll}
                    disabled={processing || pendingCount === 0 || Boolean(unavailableApproval)}
                  >
                    {processing ? "Approving..." : "Approve all"}
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

export default Attendance;