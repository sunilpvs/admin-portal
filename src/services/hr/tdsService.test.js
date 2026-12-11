import axiosInstance from "../../utils/axiosInstance";
import {
  exportTdsMonth,
  getTdsMonth,
  lockTdsMonth,
  saveTdsAmount,
} from "./tdsService";

jest.mock("../../utils/axiosInstance", () => ({
  get: jest.fn(),
  post: jest.fn(),
  patch: jest.fn(),
}));

describe("tdsService", () => {
  beforeEach(() => jest.clearAllMocks());

  test("loads month with period and filters", async () => {
    axiosInstance.get.mockResolvedValue({ data: { data: { items: [] } } });
    await getTdsMonth({
      payroll_period: "2026-04-01",
      entity_id: 3,
      status: "MISSING",
    });
    expect(axiosInstance.get).toHaveBeenCalledWith(
      "api/hr/tds/month-api.php",
      expect.objectContaining({
        params: {
          payroll_period: "2026-04-01",
          entity_id: 3,
          status: "MISSING",
        },
      })
    );
  });

  test("saves decimal amount string without converting it", async () => {
    axiosInstance.patch.mockResolvedValue({ data: { message: "saved" } });
    await saveTdsAmount({
      payroll_period: "2026-04-01",
      employee_id: 103,
      tds_amount: "1250.00",
      reason: "Finance review",
    });
    expect(axiosInstance.patch).toHaveBeenCalledWith(
      "api/hr/tds/month-api.php",
      expect.objectContaining({ tds_amount: "1250.00" })
    );
  });

  test("locks a month with confirmation", async () => {
    axiosInstance.post.mockResolvedValue({ data: { message: "locked" } });
    await lockTdsMonth("2026-04-01", true);
    expect(axiosInstance.post).toHaveBeenCalledWith(
      "api/hr/tds/month-api.php",
      expect.objectContaining({ confirm_empty: true })
    );
  });

  test("uses blob export and filename handling", async () => {
    axiosInstance.get.mockResolvedValue({
      data: new Blob(["xlsx"]),
      headers: { "content-disposition": 'attachment; filename="tds.xlsx"' },
    });
    const result = await exportTdsMonth({
      payroll_period: "2026-04-01",
      status: "OPEN",
    });
    expect(result.filename).toBe("tds.xlsx");
    expect(axiosInstance.get).toHaveBeenCalledWith(
      "api/hr/tds/export-api.php",
      expect.objectContaining({ responseType: "blob" })
    );
  });
});
