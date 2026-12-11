import axiosInstance from "../../utils/axiosInstance";
import { getEmployeeById, searchActiveEmployees, updateTdsApplicability } from "./employeeService";

jest.mock("../../utils/axiosInstance", () => ({
  __esModule: true,
  default: { get: jest.fn(), put: jest.fn() },
}));

describe("searchActiveEmployees", () => {
  beforeEach(() => {
    axiosInstance.get.mockReset().mockResolvedValue({
      data: { employees: [], has_more: false },
    });
  });

  test("requests 20 matching employees using the authenticated API client", async () => {
    await searchActiveEmployees("  teja  ");

    expect(axiosInstance.get).toHaveBeenCalledWith("api/hr/employee", {
      params: { search: "teja", limit: 20 },
    });

  });

  test("includes an optional entity filter", async () => {
    await searchActiveEmployees("teja", 1);

    expect(axiosInstance.get).toHaveBeenCalledWith("api/hr/employee", {
      params: { search: "teja", limit: 20, entity_id: 1 },
    });
  });

  test("reads employee details from the employee API", async () => {
    axiosInstance.get.mockResolvedValue({ data: { employee: [{ id: 103, tds_applicable: 1 }] } });
    await expect(getEmployeeById(103)).resolves.toEqual({ id: 103, tds_applicable: 1 });
    expect(axiosInstance.get).toHaveBeenCalledWith("api/hr/employee-api.php?id=103");
  });

  test.each([true, false])("updates TDS applicability separately with %s", async (value) => {
    axiosInstance.put.mockResolvedValue({ data: { message: "Updated" } });
    await updateTdsApplicability(103, value, "Finance review");
    expect(axiosInstance.put).toHaveBeenCalledWith(
      "api/hr/employee-api.php?action=update-tds-applicable&id=103",
      { tds_applicable: value, reason: "Finance review" }
    );
  });
});
