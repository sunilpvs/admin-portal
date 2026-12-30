import axiosInstance from "../../utils/axiosInstance";

const PAYSLIPS = "api/hr/payslips/payslips-api.php";
const DETAILS = "api/hr/payslips/details-api.php";
const LOCK = "api/hr/payslips/lock-api.php";
const PDF = "api/hr/payslips/pdf-api.php";
const REPORT = "api/hr/payslips/report-api.php";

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

export const listPayslips = (payrollPeriod) =>
  axiosInstance
    .get(PAYSLIPS, { params: { payroll_period: payrollPeriod } })
    .then((response) => response.data);

export const getPayslipDetails = (payslipId) =>
  axiosInstance
    .get(DETAILS, { params: { payslip_id: payslipId } })
    .then((response) => response.data);

export const getPayrollReport = (params = {}) =>
  axiosInstance
    .get(REPORT, { params })
    .then((response) => response.data);

export const refreshPayslips = (payrollPeriod) =>
  axiosInstance
    .post(PAYSLIPS, { action: "refresh", payroll_period: payrollPeriod })
    .then((response) => response.data);

export const lockPayslips = (payrollPeriod, payslipIds) =>
  axiosInstance
    .post(LOCK, {
      action: "lock",
      payroll_period: payrollPeriod,
      ...(payslipIds ? { payslip_ids: payslipIds } : {}),
    })
    .then((response) => response.data);

export const unlockPayslips = (payslipIds, reason) =>
  axiosInstance
    .post(LOCK, { action: "unlock", payslip_ids: payslipIds, reason })
    .then((response) => response.data);

export const downloadPayslipPdf = async (payslipId, snapshotId) => {
  let response;
  try {
    response = await axiosInstance.get(PDF, {
      params: {
        payslip_id: payslipId,
        ...(snapshotId ? { snapshot_id: snapshotId } : {}),
      },
      responseType: "blob",
    });
  } catch (error) {
    await parseBlobError(error);
    throw error;
  }

  const disposition = response.headers?.["content-disposition"] || "";
  const filenameMatch = disposition.match(/filename\s*=\s*(?:"([^"]+)"|([^;]+))/i);
  return {
    blob: response.data,
    filename: filenameMatch?.[1] || filenameMatch?.[2]?.trim() || `payslip-${payslipId}.pdf`,
  };
};
