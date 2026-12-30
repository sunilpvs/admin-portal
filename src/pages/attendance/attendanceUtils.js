import { formatDisplayDateTime } from "../../utils/dateFormat";

const WEEKDAY_NAMES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

const APPROVAL_STATUS_BY_ID = {
  20: "P",
  21: "A",
  22: "R",
};

const APPROVAL_STATUS_LABELS = {
  P: "Pending",
  A: "Approved",
  R: "Rejected",
};

const getApprovalRecords = (record) =>
  record?.approval && typeof record.approval === "object"
    ? [record.approval, record]
    : [record];

export const getApprovalStatusCode = (record) => {
  for (const approval of getApprovalRecords(record)) {
    const code = String(
      approval?.status_code ?? approval?.approval_status_code ?? ""
    ).toUpperCase();
    if (APPROVAL_STATUS_LABELS[code]) return code;

    const id = Number(approval?.status_id ?? approval?.approval_status_id);
    if (APPROVAL_STATUS_BY_ID[id]) return APPROVAL_STATUS_BY_ID[id];
  }
  return "";
};

export const getApprovalStatusLabel = (record) => {
  for (const approval of getApprovalRecords(record)) {
    const label = String(approval?.status ?? approval?.approval_status ?? "").trim();
    if (!label) continue;

    const normalized = label.toUpperCase();
    if (APPROVAL_STATUS_LABELS[normalized]) return APPROVAL_STATUS_LABELS[normalized];
    if (normalized === "PENDING") return "Pending";
    if (normalized === "APPROVED") return "Approved";
    if (normalized === "REJECTED") return "Rejected";
    return label;
  }

  const code = getApprovalStatusCode(record);
  return APPROVAL_STATUS_LABELS[code] || "";
};

export const isValidApprovalDay = (value) =>
  value === "LAST_DAY" || /^(?:[1-9]|1\d|2[0-8])$/.test(value);

export const isValidApprovalTime = (value) =>
  /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);

export const formatApprovalAvailability = (value) => {
  if (!value) return null;
  if (Number.isNaN(new Date(value).getTime())) return null;
  const formatted = formatDisplayDateTime(value, { timeZone: "Asia/Kolkata" });
  return `${formatted} IST`;
};

export const getAttendanceErrorMessage = (error, fallback) =>
  error?.response?.data?.error ||
  error?.response?.data?.message ||
  fallback;

export const isPayslipLocked = (record) =>
  record?.payslip_locked === true ||
  record?.payslip_locked === 1 ||
  record?.payslip_locked === "1";

export const isAttendanceActionLocked = (record) =>
  isPayslipLocked(record) || isPayslipLocked(record?.managerApproval);

export const getAttendancePayslipBlockMessage = (record, payrollPeriod) => {
  if (!isPayslipLocked(record)) return "";
  const normalizedPeriod = String(payrollPeriod || "")
    .replace(/^(\d{4})-(\d{2})$/, "$1-$2-01")
    .slice(0, 10);
  const match = normalizedPeriod.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return "Unlock the employee payslip before changing attendance.";
  const formatted = `${match[3]}-${match[2]}-${match[1]}`;
  return `Unlock the employee payslip for ${formatted} before changing attendance.`;
};

export const summarizeAttendanceAction = (
  response,
  action,
  employeeNames = new Map()
) => {
  const successStatus = action === "approve" ? "approved" : "reopened";
  const successField = action === "approve" ? "approved_count" : "reopened_count";
  const responseResults = Array.isArray(response?.results)
    ? response.results
    : Array.isArray(response?.skipped)
    ? response.skipped.map((item) =>
        typeof item === "object"
          ? { ...item, status: "skipped" }
          : { status: "skipped", reason: String(item) }
      )
    : [];
  const results = responseResults.map((item) => ({
    ...item,
    employeeName:
      item.employeeName ||
      employeeNames.get(Number(item.employee_id)) ||
      (item.employee_id ? `Employee ${item.employee_id}` : "Employee"),
  }));
  const skipped = results.filter((item) => item.status === "skipped");
  const successful = results.filter((item) => item.status === successStatus);
  const successCount = Number.isFinite(Number(response?.[successField]))
    ? Number(response[successField])
    : successful.length;
  const skippedCount = Number.isFinite(Number(response?.skipped_count))
    ? Number(response.skipped_count)
    : skipped.length;

  return {
    message: response?.message || "",
    successCount,
    skippedCount,
    successful,
    skipped,
  };
};

export const getRangeSkippedDates = (response) =>
  Array.isArray(response?.skipped_dates) ? response.skipped_dates : [];

export const normalizeWeekOffRules = (response) => {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.rules)) return response.rules;
  return [];
};

export const getWeekOffDay = (rule) =>
  rule?.weekday ?? rule?.weekday_number ?? rule?.day_of_week;

export const getWeekOffOccurrences = (rule) =>
  rule?.week_occurrences ?? rule?.weeks ?? rule?.weeks_of_month ?? "ALL";

export const getWeekdayLabel = (rule) => {
  if (rule?.weekday_name) return rule.weekday_name;
  const weekday = Number(getWeekOffDay(rule));
  return WEEKDAY_NAMES[weekday - 1] || "—";
};
