export const DECIMAL_PATTERN = /^\d+(?:\.\d{1,2})?$/;

export const validateAdvanceAmount = (value) =>
  DECIMAL_PATTERN.test(String(value || "")) && Number(value) > 0;

export const isFirstDayPeriod = (value) =>
  /^\d{4}-\d{2}-01$/.test(String(value || ""));

export const formatFyLabel = (year) =>
  `${year}-${String(Number(year) + 1).slice(-2)}`;

export const getImportRowErrors = (error) => {
  const data = error?.response?.data;
  return Array.isArray(data?.row_errors) ? data.row_errors : [];
};

export const getOutstandingAdvancesFromConflict = (error) => {
  if (error?.response?.status !== 409) return null;
  const data = error?.response?.data;
  if (!Array.isArray(data?.outstanding_advances)) return null;
  return {
    message: data.error || "Employee has outstanding salary advances.",
    advances: data.outstanding_advances,
  };
};
