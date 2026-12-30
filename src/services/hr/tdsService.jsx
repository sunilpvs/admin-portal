import axiosInstance from "../../utils/axiosInstance";

const MONTH = "api/hr/tds/month-api.php";
const EXPORT = "api/hr/tds/export-api.php";
const IMPORT = "api/hr/tds/import-api.php";
const EMPLOYEE = "api/hr/tds/employee-api.php";
const RECONCILIATION = "api/hr/tds/reconciliation-api.php";
const UNLOCK = "api/hr/tds/unlock-api.php";
const LOCKED_DEDUCTION = "api/hr/tds/locked-deduction-api.php";
const ITEM_LOCK = "api/hr/tds/item-lock-api.php";
const ITEM_HISTORY = "api/hr/tds/item-history-api.php";

const unwrap = (response) => response.data;

const getFilename = (response, fallback) => {
  const disposition = response?.headers?.["content-disposition"];
  const encoded = disposition?.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
  if (encoded?.[1]) {
    try {
      return decodeURIComponent(encoded[1].trim().replace(/^"|"$/g, ""));
    } catch {
      return encoded[1].trim().replace(/^"|"$/g, "");
    }
  }
  const plain = disposition?.match(/filename\s*=\s*(?:"([^"]+)"|([^;]+))/i);
  return plain?.[1] || plain?.[2]?.trim() || fallback;
};

const parseBlobError = async (error) => {
  const data = error?.response?.data;
  if (!(data instanceof Blob) || !error?.response) return;
  const body = await data.text();
  if (!body.trim()) return;
  try {
    error.response.data = JSON.parse(body);
  } catch {
    error.response.data = { error: body };
  }
};

const download = async (params, fallback) => {
  let response;
  try {
    response = await axiosInstance.get(EXPORT, {
      params,
      responseType: "blob",
    });
  } catch (error) {
    await parseBlobError(error);
    throw error;
  }
  return { blob: response.data, filename: getFilename(response, fallback) };
};

export const listTdsMonths = (params = {}) =>
  axiosInstance.get(MONTH, { params }).then(unwrap);

export const getTdsMonth = (params) =>
  axiosInstance.get(MONTH, { params }).then(unwrap);

export const refreshTdsMonth = (payrollPeriod) =>
  axiosInstance
    .post(MONTH, { action: "refresh", payroll_period: payrollPeriod })
    .then(unwrap);

export const saveTdsAmount = (payload) =>
  axiosInstance.patch(MONTH, payload).then(unwrap);

export const lockTdsMonth = (payrollPeriod) =>
  axiosInstance
    .post(MONTH, {
      action: "lock",
      payroll_period: payrollPeriod,
    })
    .then(unwrap);

export const unlockTdsMonth = (payrollPeriod, reason) =>
  axiosInstance
    .post(UNLOCK, { payroll_period: payrollPeriod, reason })
    .then(unwrap);

export const changeTdsItemLocks = (payload) =>
  axiosInstance.post(ITEM_LOCK, payload).then(unwrap);

export const getTdsItemHistory = (payrollPeriod, employeeId) =>
  axiosInstance
    .get(ITEM_HISTORY, {
      params: { payroll_period: payrollPeriod, employee_id: employeeId },
    })
    .then(unwrap);

export const downloadTdsTemplate = (payrollPeriod) =>
  download(
    { template: true, payroll_period: payrollPeriod },
    `TDS-Template-${payrollPeriod}.xlsx`
  );

export const importTdsWorkbook = (payrollPeriod, file) => {
  const formData = new FormData();
  formData.append("payroll_period", payrollPeriod);
  formData.append("file", file);
  return axiosInstance
    .post(IMPORT, formData, { headers: { "Content-Type": "multipart/form-data" } })
    .then(unwrap);
};

export const exportTdsMonth = (params = {}) =>
  download(
    { export: "month", ...params },
    `TDS-Month-${params.payroll_period || "data"}.xlsx`
  );

export const exportTdsFySummary = (fyStartYear, params = {}) =>
  download(
    { export: "fy-summary", fy_start_year: fyStartYear, ...params },
    `TDS-FY-${fyStartYear}-${String(Number(fyStartYear) + 1).slice(-2)}.xlsx`
  );

export const getTdsEmployeeSummary = (employeeId, fyStartYear) =>
  axiosInstance
    .get(EMPLOYEE, { params: { employee_id: employeeId, fy_start_year: fyStartYear } })
    .then(unwrap);

export const listTdsReconciliations = (params = {}) =>
  axiosInstance.get(RECONCILIATION, { params }).then(unwrap);

export const getTdsReconciliation = (requestId) =>
  axiosInstance
    .get(RECONCILIATION, { params: { request_id: requestId } })
    .then(unwrap);

export const submitTdsReconciliation = (payload) =>
  axiosInstance.post(RECONCILIATION, { action: "SUBMIT", ...payload }).then(unwrap);

export const reviewTdsReconciliation = (action, requestId, reviewNote) =>
  axiosInstance
    .post(RECONCILIATION, {
      action,
      request_id: requestId,
      review_note: reviewNote,
    })
    .then(unwrap);

export const getLockedTdsDeduction = (employeeId, payrollPeriod) =>
  axiosInstance
    .get(LOCKED_DEDUCTION, {
      params: { employee_id: employeeId, payroll_period: payrollPeriod },
    })
    .then(unwrap);
