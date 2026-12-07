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
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  const formatted = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
  return `${formatted} IST`;
};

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
