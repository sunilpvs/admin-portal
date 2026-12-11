import * as XLSX from "xlsx";

export const filterEmployeeFyWorkbook = (bytes, employeeCode) => {
  const workbook = XLSX.read(bytes, { type: "array" });
  if (workbook.SheetNames.length !== 1) {
    throw new Error("Cannot safely identify employee rows in the exported workbook.");
  }
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null, raw: true });
  const headerIndex = rows.findIndex((row) =>
    row.some((cell) => String(cell || "").trim().toLowerCase() === "emp_code")
  );
  if (headerIndex < 0) {
    throw new Error("The exported workbook has no employee code column.");
  }
  const codeIndex = rows[headerIndex].findIndex((cell) =>
    String(cell || "").trim().toLowerCase() === "emp_code"
  );
  const matches = rows.slice(headerIndex + 1).filter((row) =>
    String(row[codeIndex] ?? "").trim().toUpperCase() === employeeCode.trim().toUpperCase()
  );
  if (matches.length !== 1) {
    throw new Error(matches.length ? "The export contains duplicate employee codes." : "No FY export record was found for this employee.");
  }
  const result = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(result, XLSX.utils.aoa_to_sheet([rows[headerIndex], matches[0]]), workbook.SheetNames[0]);
  return XLSX.write(result, { bookType: "xlsx", type: "array" });
};
