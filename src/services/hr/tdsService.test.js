import axiosInstance from "../../utils/axiosInstance";
import {
  changeTdsItemLocks,
  exportTdsMonth,
  getTdsEmployeeSummary,
  getTdsItemHistory,
  getTdsMonth,
  lockTdsMonth,
  saveTdsAmount,
  unlockTdsMonth,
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

  test("loads employee FY summary with authenticated GET query parameters", async () => {
    const data = { data: { months: [] } };
    axiosInstance.get.mockResolvedValue({ data });
    await expect(getTdsEmployeeSummary(5, 2026)).resolves.toEqual(data);
    expect(axiosInstance.get).toHaveBeenCalledWith(
      "api/hr/tds/employee-api.php",
      { params: { employee_id: 5, fy_start_year: 2026 } }
    );
  });

  test("loads one employee-month audit history with GET query parameters", async () => {
    const data = { data: { history: [] } };
    axiosInstance.get.mockResolvedValue({ data });
    await expect(getTdsItemHistory("2026-04-01", 5)).resolves.toEqual(data);
    expect(axiosInstance.get).toHaveBeenCalledWith(
      "api/hr/tds/item-history-api.php",
      { params: { payroll_period: "2026-04-01", employee_id: 5 } }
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

  test("locks all employee records without sending confirm_empty", async () => {
    axiosInstance.post.mockResolvedValue({ data: { message: "locked" } });
    await lockTdsMonth("2026-04-01");
    expect(axiosInstance.post).toHaveBeenCalledWith(
      "api/hr/tds/month-api.php",
      { action: "lock", payroll_period: "2026-04-01" }
    );
  });

  test("unlocks all employee records with the supplied reason", async () => {
    axiosInstance.post.mockResolvedValue({ data: { message: "unlocked" } });
    await unlockTdsMonth("2026-04-01", "Correction required");
    expect(axiosInstance.post).toHaveBeenCalledWith(
      "api/hr/tds/unlock-api.php",
      { payroll_period: "2026-04-01", reason: "Correction required" }
    );
  });

  test.each([
    ["single lock", {
      action: "lock",
      payroll_period: "2026-07-01",
      employee_id: 22,
    }],
    ["single unlock", {
      action: "unlock",
      payroll_period: "2026-07-01",
      employee_id: 22,
      reason: "Correction required",
    }],
    ["selected lock", {
      action: "lock_selected",
      payroll_period: "2026-07-01",
      employee_ids: [22, 23],
    }],
    ["selected unlock", {
      action: "unlock_selected",
      payroll_period: "2026-07-01",
      employee_ids: [22, 23],
      reason: "Correction required",
    }],
  ])("sends the exact snake_case payload for %s", async (_name, payload) => {
    axiosInstance.post.mockResolvedValue({ data: { message: "processed" } });
    await changeTdsItemLocks(payload);
    expect(axiosInstance.post).toHaveBeenCalledWith(
      "api/hr/tds/item-lock-api.php",
      payload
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
