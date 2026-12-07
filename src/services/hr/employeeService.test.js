import axiosInstance from "../../utils/axiosInstance";
import { searchActiveEmployees } from "./employeeService";

jest.mock("../../utils/axiosInstance", () => ({
  __esModule: true,
  default: { get: jest.fn() },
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
});
