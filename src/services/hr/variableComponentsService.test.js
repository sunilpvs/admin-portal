import axiosInstance from "../../utils/axiosInstance";
import { downloadWorkbook, importWorkbook, removeItem } from "./variableComponentsService";

jest.mock("../../utils/axiosInstance", () => ({ get: jest.fn(), post: jest.fn(), delete: jest.fn() }));

beforeEach(() => jest.clearAllMocks());

test("sends removal version in the DELETE body", async () => {
  axiosInstance.delete.mockResolvedValue({ data: { message: "Entry removed." } });
  await removeItem({ item_id: 101, version: "3" });
  expect(axiosInstance.delete).toHaveBeenCalledWith("api/variable-components/items-api.php", { data: { item_id: 101, version: "3" } });
});

test("uploads the workbook with browser-managed multipart headers", async () => {
  axiosInstance.post.mockResolvedValue({ data: { message: "Workbook imported." } });
  const file = new File(["x"], "input.xlsx");
  await importWorkbook(1, "2026-07-01", file);
  const [url, form] = axiosInstance.post.mock.calls[0];
  expect(url).toBe("api/variable-components/import-api.php");
  expect(form.get("component_id")).toBe("1");
  expect(form.get("payroll_period")).toBe("2026-07-01");
  expect(form.get("file")).toBe(file);
  expect(axiosInstance.post.mock.calls[0]).toHaveLength(2);
});

test("parses JSON blob download errors", async () => {
  const blob = new Blob(["{}"], { type: "application/json" });
  blob.text = async () => JSON.stringify({ error: "No template." });
  const error = { response: { status: 400, data: blob } };
  axiosInstance.get.mockRejectedValue(error);
  await expect(downloadWorkbook({ type: "template" })).rejects.toMatchObject({ response: { data: { error: "No template." } } });
});

test("does not download a successful JSON error as Excel", async () => {
  const blob = new Blob(["{}"], { type: "application/json" });
  blob.text = async () => JSON.stringify({ error: "No entries." });
  axiosInstance.get.mockResolvedValue({ data: blob, headers: { "content-type": "application/json" } });
  await expect(downloadWorkbook({ type: "template" })).rejects.toMatchObject({ response: { data: { error: "No entries." } } });
});
