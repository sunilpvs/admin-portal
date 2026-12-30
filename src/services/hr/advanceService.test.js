import axiosInstance from "../../utils/axiosInstance";
import {
  exportAdvanceFySummary,
  exportAdvances,
  getAdvanceItemHistory,
  getAdvanceMonth,
  getAdvances,
  lockAdvanceMonth,
  previewAdvanceMonth,
  setAdvanceMonthItemLock,
  unlockAdvanceMonth,
  updateAdvanceMonthItem,
} from "./advanceService";

jest.mock("../../utils/axiosInstance", () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn() },
}));

describe("getAdvances filters", () => {
  beforeEach(() => {
    axiosInstance.get.mockReset().mockResolvedValue({ data: { data: [] } });
    axiosInstance.post.mockReset().mockResolvedValue({ data: { data: {} } });
    axiosInstance.patch.mockReset().mockResolvedValue({ data: { data: {} } });
  });

  test("loads the requested advance month", async () => {
    await getAdvanceMonth("2026-04-01");
    expect(axiosInstance.get).toHaveBeenLastCalledWith(
      "api/hr/advance/month-api.php",
      { params: { period: "2026-04-01" } }
    );
  });

  test.each([7, "7"])("loads lock history using advance ID %s", async (advanceId) => {
    await getAdvanceItemHistory("2026-04-01", advanceId);
    expect(axiosInstance.get).toHaveBeenLastCalledWith(
      "api/hr/advance/item-history-api.php",
      { params: { payroll_period: "2026-04-01", advance_id: advanceId } }
    );
  });

  test("locks and unlocks the monthly advance records", async () => {
    await lockAdvanceMonth("2026-04-01");
    expect(axiosInstance.post).toHaveBeenLastCalledWith(
      "api/hr/advance/month-api.php",
      { action: "lock", payroll_period: "2026-04-01" }
    );

    await unlockAdvanceMonth("2026-04-01", "Correction required");
    expect(axiosInstance.post).toHaveBeenLastCalledWith(
      "api/hr/advance/month-api.php",
      {
        action: "unlock",
        payroll_period: "2026-04-01",
        reason: "Correction required",
      }
    );
  });

  test("previews and updates a month with YYYY-MM-01 payload periods", async () => {
    await previewAdvanceMonth("2026-04-01");
    expect(axiosInstance.post).toHaveBeenLastCalledWith(
      "api/hr/advance/month-api.php",
      { action: "preview", payroll_period: "2026-04-01" }
    );

    await updateAdvanceMonthItem("2026-04-01", {
      advance_id: 7,
      action: "DEDUCT",
      deduction_amount: "1000.00",
    });
    expect(axiosInstance.patch).toHaveBeenLastCalledWith(
      "api/hr/advance/month-api.php",
      {
        payroll_period: "2026-04-01",
        advance_id: 7,
        action: "DEDUCT",
        deduction_amount: "1000.00",
      }
    );
  });

  test.each([
    ["lock", ""],
    ["unlock", "Correction required"],
  ])("locks or unlocks one monthly advance item (%s)", async (action, reason) => {
    await setAdvanceMonthItemLock("2026-04-01", 42, action, reason);
    expect(axiosInstance.post).toHaveBeenLastCalledWith(
      "api/hr/advance/item-lock-api.php",
      {
        payroll_period: "2026-04-01",
        advance_id: 42,
        action,
        ...(reason ? { reason } : {}),
      }
    );
  });

  test("requests all advances without adding empty query parameters", async () => {
    await getAdvances();

    expect(axiosInstance.get).toHaveBeenCalledWith(
      "api/hr/advance/advance-api.php",
      { params: {} }
    );
  });

  test("maps supported search and entity filters to query parameters", async () => {
    const filters = {
      search: "Teja & Co",
      entity_id: 1,
      employee_id: "",
      employee_name: undefined,
      ignored: "not-supported",
    };

    await getAdvances(filters);

    expect(axiosInstance.get).toHaveBeenCalledWith(
      "api/hr/advance/advance-api.php",
      { params: { search: "Teja & Co", entity_id: 1 } }
    );
  });

  test("exports advances as a blob with all supported filters and the response filename", async () => {
    const blob = new Blob(["workbook"]);
    axiosInstance.get.mockResolvedValue({
      data: blob,
      headers: {
        "content-disposition":
          'attachment; filename="Employee-Advances-2026-12-05.xlsx"',
      },
    });

    const result = await exportAdvances({
      search: "Teja",
      employee_id: 9,
      employee_name: "Teja K",
      entity_id: 1,
    });

    expect(axiosInstance.get).toHaveBeenCalledWith(
      "api/hr/advance/advance-api.php",
      {
        params: {
          export: "advances",
          search: "Teja",
          employee_id: 9,
          employee_name: "Teja K",
          entity_id: 1,
        },
        responseType: "blob",
      }
    );
    expect(result).toEqual({
      blob,
      filename: "Employee-Advances-2026-12-05.xlsx",
    });
  });

  test("exports the selected FY and filters using the encoded response filename", async () => {
    const blob = new Blob(["workbook"]);
    axiosInstance.get.mockResolvedValue({
      data: blob,
      headers: {
        "content-disposition":
          "attachment; filename*=UTF-8''Advance-FY-2025-26.xlsx",
      },
    });

    const result = await exportAdvanceFySummary(2025, {
      search: "Teja",
      entity_id: 1,
      employee_id: "",
    });

    expect(axiosInstance.get).toHaveBeenCalledWith(
      "api/hr/advance/advance-api.php",
      {
        params: {
          export: "fy-summary",
          fy_start_year: 2025,
          search: "Teja",
          entity_id: 1,
        },
        responseType: "blob",
      }
    );
    expect(result).toEqual({
      blob,
      filename: "Advance-FY-2025-26.xlsx",
    });
  });

  test("uses a fallback filename when the response has no content-disposition", async () => {
    axiosInstance.get.mockResolvedValue({
      data: new Blob(["workbook"]),
      headers: {},
    });

    const result = await exportAdvanceFySummary(2025);

    expect(result.filename).toBe("Advance-FY-2025-26.xlsx");
  });

  test("parses a JSON error returned as a blob", async () => {
    const blob = new Blob(['{"error":"Invalid financial year"}'], {
      type: "application/json",
    });
    if (typeof blob.text !== "function") {
      Object.defineProperty(blob, "text", {
        value: async () => '{"error":"Invalid financial year"}',
      });
    }
    axiosInstance.get.mockRejectedValue({
      response: { data: blob },
    });

    await expect(exportAdvanceFySummary(0)).rejects.toMatchObject({
      response: { data: { error: "Invalid financial year" } },
    });
  });
});
