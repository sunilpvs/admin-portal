import axiosInstance from "../../utils/axiosInstance";

const ADVANCE = "api/hr/advance/advance-api.php";
const MONTH = "api/hr/advance/month-api.php";
const LOCKED_DEDUCTIONS = "api/hr/advance/locked-deductions-api.php";
const ANNUAL_IMPORT = "api/hr/advance/annual-import-api.php";
const REPAYMENT_IMPORT = "api/hr/advance/principal-repayment-import-api.php";

const unwrap = (response) => response.data;

const buildAdvanceFilterParams = (filters = {}) => {
  const params = {};
  ["search", "employee_id", "employee_name", "entity_id"].forEach((key) => {
    const value = filters[key];
    if (value !== undefined && value !== null && String(value).trim() !== "") {
      params[key] = value;
    }
  });
  return params;
};

export const getAdvances = (filters = {}) => {
  const params = buildAdvanceFilterParams(filters);
  return axiosInstance.get(ADVANCE, { params }).then(unwrap);
};

const getExportFilename = (response, fallback) => {
  const disposition = response?.headers?.["content-disposition"];
  if (!disposition) return fallback;

  const encoded = disposition.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
  if (encoded?.[1]) {
    const filename = encoded[1].trim().replace(/^"|"$/g, "");
    try {
      return decodeURIComponent(filename);
    } catch (error) {
      if (error instanceof URIError) return filename;
      throw error;
    }
  }

  const plain = disposition.match(/filename\s*=\s*(?:"([^"]+)"|([^;]+))/i);
  return plain?.[1] || plain?.[2]?.trim() || fallback;
};

const parseBlobError = async (error) => {
  const data = error?.response?.data;
  if (
    typeof Blob === "undefined" ||
    !(data instanceof Blob) ||
    !error?.response
  ) {
    return;
  }

  const body = await data.text();
  if (!body.trim()) return;

  try {
    const parsed = JSON.parse(body);
    error.response.data =
      parsed && typeof parsed === "object"
        ? parsed
        : { message: String(parsed) };
  } catch (parseError) {
    if (!(parseError instanceof SyntaxError)) throw parseError;
    error.response.data = { message: body };
  }
};

const getAdvanceExport = async (params, fallbackFilename) => {
  let response;
  try {
    response = await axiosInstance.get(ADVANCE, {
      params,
      responseType: "blob",
    });
  } catch (error) {
    await parseBlobError(error);
    throw error;
  }

  return {
    blob: response.data,
    filename: getExportFilename(response, fallbackFilename),
  };
};

const getTodayDate = () => {
  const today = new Date();
  return [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("-");
};

export const exportAdvances = (filters = {}) =>
  getAdvanceExport(
    { export: "advances", ...buildAdvanceFilterParams(filters) },
    `Employee-Advances-${getTodayDate()}.xlsx`
  );

export const exportAdvanceFySummary = (fyStartYear, filters = {}) =>
  getAdvanceExport(
    {
      export: "fy-summary",
      fy_start_year: fyStartYear,
      ...buildAdvanceFilterParams(filters),
    },
    `Advance-FY-${fyStartYear}-${String(Number(fyStartYear) + 1).slice(-2)}.xlsx`
  );

export const getAdvance = (advanceId) =>
  axiosInstance.get(ADVANCE, { params: { id: advanceId } }).then(unwrap);

export const createAdvance = (payload) =>
  axiosInstance.post(ADVANCE, payload).then(unwrap);

export const addEmiTerm = (advanceId, payload) =>
  axiosInstance
    .post(`${ADVANCE}?id=${encodeURIComponent(advanceId)}&action=emi-term`, payload)
    .then(unwrap);

export const addPrincipalRepayment = (advanceId, payload) =>
  axiosInstance
    .post(
      `${ADVANCE}?id=${encodeURIComponent(advanceId)}&action=principal-repayment`,
      payload
    )
    .then(unwrap);

export const getAdvanceMonth = (period) =>
  axiosInstance.get(MONTH, { params: { period } }).then(unwrap);

export const getAdvanceItemHistory = (period, advanceId) =>
  axiosInstance
    .get("api/hr/advance/item-history-api.php", {
      params: { payroll_period: period, advance_id: advanceId },
    })
    .then(unwrap);

export const previewAdvanceMonth = (period) =>
  axiosInstance
    .post(MONTH, { action: "preview", payroll_period: period })
    .then(unwrap);

export const updateAdvanceMonthItem = (period, payload) =>
  axiosInstance
    .patch(MONTH, { payroll_period: period, ...payload })
    .then(unwrap);

export const lockAdvanceMonth = (period) =>
  axiosInstance
    .post(MONTH, { action: "lock", payroll_period: period })
    .then(unwrap);

export const unlockAdvanceMonth = (period, reason) =>
  axiosInstance
    .post(MONTH, {
      action: "unlock",
      payroll_period: period,
      reason,
    })
    .then(unwrap);

export const setAdvanceMonthItemLock = (period, advanceId, action, reason = "") =>
  axiosInstance
    .post("api/hr/advance/item-lock-api.php", {
      payroll_period: period,
      advance_id: advanceId,
      action,
      ...(reason ? { reason } : {}),
    })
    .then(unwrap);

export const getLockedDeductions = (payrollPeriod, employeeId) =>
  axiosInstance
    .get(LOCKED_DEDUCTIONS, {
      params: {
        payroll_period: payrollPeriod,
        ...(employeeId ? { employee_id: employeeId } : {}),
      },
    })
    .then(unwrap);

export const getAdvanceFySummary = (fyStartYear) =>
  axiosInstance.get(ADVANCE, { params: { fy_start_year: fyStartYear } }).then(unwrap);

const importWorkbook = (endpoint, fyStartYear, mode, file) => {
  const formData = new FormData();
  formData.append("file", file);
  return axiosInstance
    .post(
      `${endpoint}?fy_start_year=${encodeURIComponent(fyStartYear)}&mode=${encodeURIComponent(mode)}`,
      formData,
      { headers: { "Content-Type": "multipart/form-data" } }
    )
    .then(unwrap);
};

export const previewAnnualImport = (fyStartYear, file) =>
  importWorkbook(ANNUAL_IMPORT, fyStartYear, "preview", file);

export const commitAnnualImport = (fyStartYear, file) =>
  importWorkbook(ANNUAL_IMPORT, fyStartYear, "commit", file);

export const previewRepaymentImport = (fyStartYear, file) =>
  importWorkbook(REPAYMENT_IMPORT, fyStartYear, "preview", file);

export const commitRepaymentImport = (fyStartYear, file) =>
  importWorkbook(REPAYMENT_IMPORT, fyStartYear, "commit", file);
