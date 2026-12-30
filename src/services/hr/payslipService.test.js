import axiosInstance from "../../utils/axiosInstance";
import {
  downloadPayslipPdf,
  getPayrollReport,
  getPayslipDetails,
  listPayslips,
  lockPayslips,
  refreshPayslips,
  unlockPayslips,
} from "./payslipService";

jest.mock("../../utils/axiosInstance", () => ({
  get: jest.fn(),
  post: jest.fn(),
}));

describe("payslipService", () => {
  beforeEach(() => jest.clearAllMocks());

  test("loads payroll analytics through the authenticated API client", async () => {
    axiosInstance.get.mockResolvedValue({ data: { data: { summary: {} } } });
    const response = await getPayrollReport({
      fy_start_year: 2026,
      entity_id: 1,
      page: 2,
      per_page: 25,
    });
    expect(response.data.summary).toEqual({});
    expect(axiosInstance.get).toHaveBeenCalledWith(
      "api/hr/payslips/report-api.php",
      {
        params: {
          fy_start_year: 2026,
          entity_id: 1,
          page: 2,
          per_page: 25,
        },
      }
    );
  });

  test("lists payslips for the selected first-of-month period", async () => {
    axiosInstance.get.mockResolvedValue({ data: { total: 0, data: [] } });
    await listPayslips("2026-12-01");
    expect(axiosInstance.get).toHaveBeenCalledWith(
      "api/hr/payslips/payslips-api.php",
      { params: { payroll_period: "2026-12-01" } }
    );
  });

  test("loads details through the authenticated API client", async () => {
    axiosInstance.get.mockResolvedValue({ data: { data: { employee: { employee_id: 105 } } } });
    const response = await getPayslipDetails(41);
    expect(response.data.employee.employee_id).toBe(105);
    expect(axiosInstance.get).toHaveBeenCalledWith(
      "api/hr/payslips/details-api.php",
      { params: { payslip_id: 41 } }
    );
  });

  test("refreshes the roster without altering existing rows", async () => {
    axiosInstance.post.mockResolvedValue({ data: { data: { created_count: 2, existing_count: 18 } } });
    await refreshPayslips("2026-12-01");
    expect(axiosInstance.post).toHaveBeenCalledWith(
      "api/hr/payslips/payslips-api.php",
      { action: "refresh", payroll_period: "2026-12-01" }
    );
  });

  test("omits payslip_ids when locking all open payslips", async () => {
    axiosInstance.post.mockResolvedValue({ data: { data: { locked_count: 1 } } });
    await lockPayslips("2026-12-01");
    expect(axiosInstance.post).toHaveBeenCalledWith(
      "api/hr/payslips/lock-api.php",
      { action: "lock", payroll_period: "2026-12-01" }
    );
  });

  test("sends selected IDs and unlock reason", async () => {
    axiosInstance.post.mockResolvedValue({ data: {} });
    await lockPayslips("2026-12-01", [41, 42]);
    await unlockPayslips([41], "Corrected source payroll data.");
    expect(axiosInstance.post).toHaveBeenNthCalledWith(
      1,
      "api/hr/payslips/lock-api.php",
      { action: "lock", payroll_period: "2026-12-01", payslip_ids: [41, 42] }
    );
    expect(axiosInstance.post).toHaveBeenNthCalledWith(
      2,
      "api/hr/payslips/lock-api.php",
      { action: "unlock", payslip_ids: [41], reason: "Corrected source payroll data." }
    );
  });

  test("downloads PDFs through the authenticated client and extracts API error bodies", async () => {
    const pdf = new Blob(["pdf"]);
    axiosInstance.get.mockResolvedValue({
      data: pdf,
      headers: { "content-disposition": 'attachment; filename="payslip-41.pdf"' },
    });
    const result = await downloadPayslipPdf(41, 90);
    expect(result).toEqual({ blob: pdf, filename: "payslip-41.pdf" });
    expect(axiosInstance.get).toHaveBeenCalledWith(
      "api/hr/payslips/pdf-api.php",
      expect.objectContaining({
        params: { payslip_id: 41, snapshot_id: 90 },
        responseType: "blob",
      })
    );

    const errorBlob = new Blob(["unused"]);
    errorBlob.text = jest.fn().mockResolvedValue(
      JSON.stringify({ error: "Locked payslip snapshot not found." })
    );
    const error = { response: { data: errorBlob } };
    axiosInstance.get.mockRejectedValue(error);
    const caughtError = await downloadPayslipPdf(41).catch((requestError) => requestError);
    expect(caughtError.response).toBe(error.response);
    expect(error.response.data).toEqual({ error: "Locked payslip snapshot not found." });
  });
});
