import { useContext, useState } from "react";
import { Box } from "@mui/material";
import "bootstrap/dist/css/bootstrap.min.css";
import Header from "../../components/Header";
import { getIndividualEmployeeLeaveBalance } from "../../services/hr/employeeLeaveBalanceService";
import { getIndividualEmployeeLeaveTaken } from "../../services/hr/employeeLeaveTakenService";
import { downloadLeaveReport } from "../../services/hr/leaveReportService";
import { AppContext } from "../../context/AppContext";

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

const getApiErrorMessage = (error, fallback) => {
  let data = error?.response?.data;
  if (typeof data === "string" && data.trim()) {
    try {
      data = JSON.parse(data);
    } catch {
      return data;
    }
  }

  const message =
    data?.error ||
    data?.message ||
    data?.validation_error ||
    data?.validation_errors ||
    data?.errors;

  if (message) {
    return typeof message === "string" ? message : JSON.stringify(message);
  }

  if (error?.response?.status === 400) {
    return "The request was rejected. Check the dates and employee search term, then try again.";
  }

  return fallback;
};

const getDownloadErrorMessage = async (error) => {
  const data = error?.response?.data;
  if (data instanceof Blob) {
    const responseText = await data.text();
    if (responseText) {
      try {
        const responseData = JSON.parse(responseText);
        const message =
          responseData.error ||
          responseData.message ||
          responseData.validation_error ||
          responseData.validation_errors ||
          responseData.errors;
        if (message) {
          return typeof message === "string" ? message : JSON.stringify(message);
        }
        return responseText;
      } catch {
        return responseText;
      }
    }
  }

  return getApiErrorMessage(error, "Unable to download the report. Please try again.");
};

const triggerDownload = (blob, filename) => {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
};

const EmployeeLeaveCard = ({ employee, entries, columns }) => (
  <section className="border rounded p-3">
    <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-3">
      <div>
        <h6 className="text-body fw-bold mb-1">{employee.employee_name}</h6>
        <div className="text-body-secondary">
          {employee.email || "No email available"}
        </div>
      </div>
      <div className="d-flex flex-wrap gap-2">
        <span className="badge bg-light text-dark border">
          Old code: {employee.old_employee_code || "—"}
        </span>
        <span className="badge bg-light text-dark border">
          New code: {employee.new_employee_code || "—"}
        </span>
      </div>
    </div>

    <div className="table-responsive">
      <table className="table table-sm table-bordered table-hover align-middle text-center mb-0">
        <thead className="table-light">
          <tr>
            <th scope="col" className="text-start">Leave Type</th>
            {columns.map((column) => (
              <th scope="col" key={column.key}>{column.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {entries.length > 0 ? (
            entries.map((entry, index) => (
              <tr key={`${employee.employee_id}-${entry.leave_type}-${index}`}>
                <th scope="row" className="text-start fw-normal">
                  {entry.leave_type}
                </th>
                {columns.map((column) => (
                  <td
                    className={column.key === "remaining" ? "fw-semibold" : ""}
                    key={column.key}
                  >
                    {entry[column.key] ?? "—"}
                  </td>
                ))}
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={columns.length + 1} className="text-body-secondary">
                No leave details available.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  </section>
);

const EmployeeResultPanel = ({
  title,
  kind,
  result,
  loading,
  error,
  hasSearched,
  isBusy,
  onPageChange,
  onPageSizeChange,
}) => {
  const entriesKey = kind === "balance" ? "balances" : "leaves_taken";
  const columns = kind === "balance"
    ? [
        { key: "entitlement", label: "Entitlement" },
        { key: "used", label: "Used" },
        { key: "remaining", label: "Remaining" },
      ]
    : [{ key: "days", label: "Days Taken" }];
  const employees = Array.isArray(result?.data) ? result.data : [];
  const pagination = result?.pagination;
  const currentPage = Number(pagination?.page) || 1;
  const pageLimit = Number(pagination?.limit) || 10;
  const total = Number(pagination?.total) || 0;
  const totalPages = Math.max(Number(pagination?.total_pages) || 1, 1);
  const firstResult = total ? (currentPage - 1) * pageLimit + 1 : 0;
  const lastResult = Math.min(currentPage * pageLimit, total);

  return (
    <section className="border rounded p-3 h-100">
      <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-3">
        <div>
          <h5 className="text-body fw-bold mb-1">{title}</h5>
          {result && (
            <p className="text-body-secondary mb-0">
              {result.from_date} to {result.to_date}
              {result.balance_as_of && ` · Balances as of ${result.balance_as_of}`}
              {result.calendar_year && ` · Calendar year ${result.calendar_year}`}
            </p>
          )}
        </div>
        {employees.length > 0 && (
          <div className="d-flex align-items-center gap-2">
            <label
              htmlFor={`${kind}-page-size`}
              className="form-label text-body mb-0"
            >
              Per page
            </label>
            <select
              id={`${kind}-page-size`}
              className="form-select"
              style={{ width: "90px" }}
              value={pageLimit}
              onChange={(event) => onPageSizeChange(kind, Number(event.target.value))}
              disabled={isBusy}
            >
              {PAGE_SIZE_OPTIONS.map((size) => (
                <option key={size} value={size}>{size}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {loading && (
        <div className="d-flex align-items-center gap-2 text-body-secondary" role="status">
          <span className="spinner-border spinner-border-sm" aria-hidden="true" />
          <span>Loading {kind === "balance" ? "leave balances" : "leave taken"}...</span>
        </div>
      )}

      {!loading && error && (
        <div className="alert alert-danger mb-0" role="alert">{error}</div>
      )}

      {!loading && !error && !result && !hasSearched && (
        <div className="text-body-secondary">
          Search for an employee to view matching records.
        </div>
      )}

      {!loading && !error && result && employees.length === 0 && (
        <div className="alert alert-info mb-0" role="status">
          No employees matched your search.
        </div>
      )}

      {!loading && !error && employees.length > 0 && (
        <>
          <div className="d-flex flex-column gap-3">
            {employees.map((employee) => (
              <EmployeeLeaveCard
                key={employee.employee_id}
                employee={employee}
                entries={Array.isArray(employee[entriesKey]) ? employee[entriesKey] : []}
                columns={columns}
              />
            ))}
          </div>

          <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mt-3">
            <span className="text-body-secondary">
              Showing {firstResult}–{lastResult} of {total} employees
            </span>
            <div className="d-flex align-items-center gap-2">
              <button
                type="button"
                className="btn btn-outline-secondary btn-sm"
                onClick={() => onPageChange(kind, currentPage - 1)}
                disabled={isBusy || currentPage <= 1}
              >
                Previous
              </button>
              <span className="text-body">Page {currentPage} of {totalPages}</span>
              <button
                type="button"
                className="btn btn-outline-secondary btn-sm"
                onClick={() => onPageChange(kind, currentPage + 1)}
                disabled={isBusy || currentPage >= totalPages}
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
};

const LeaveReportsAndBalances = () => {
  const { can } = useContext(AppContext);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [search, setSearch] = useState("");
  const [balanceResult, setBalanceResult] = useState(null);
  const [takenResult, setTakenResult] = useState(null);
  const [activeSearch, setActiveSearch] = useState(null);
  const [balanceLoading, setBalanceLoading] = useState(false);
  const [takenLoading, setTakenLoading] = useState(false);
  const [balanceError, setBalanceError] = useState("");
  const [takenError, setTakenError] = useState("");
  const [validationError, setValidationError] = useState("");
  const [loadingReport, setLoadingReport] = useState("");
  const [reportError, setReportError] = useState("");
  const isBusy = balanceLoading || takenLoading || Boolean(loadingReport);

  const loadBalanceResults = async (query, page = 1, limit = 10) => {
    setBalanceResult(null);
    setBalanceError("");
    setBalanceLoading(true);
    try {
      const response = await getIndividualEmployeeLeaveBalance({
        ...query,
        page,
        limit,
      });
      if (!Array.isArray(response?.data) || !response?.pagination) {
        throw new Error("The employee balance response was incomplete.");
      }
      setBalanceResult(response);
    } catch (error) {
      console.error("Failed to load individual employee leave balances:", error);
      setBalanceError(
        getApiErrorMessage(error, "Unable to load employee leave balances. Please try again.")
      );
    } finally {
      setBalanceLoading(false);
    }
  };

  const loadTakenResults = async (query, page = 1, limit = 10) => {
    setTakenResult(null);
    setTakenError("");
    setTakenLoading(true);
    try {
      const response = await getIndividualEmployeeLeaveTaken({
        ...query,
        page,
        limit,
      });
      if (!Array.isArray(response?.data) || !response?.pagination) {
        throw new Error("The employee leave-taken response was incomplete.");
      }
      setTakenResult(response);
    } catch (error) {
      console.error("Failed to load individual employee leave taken:", error);
      setTakenError(
        getApiErrorMessage(error, "Unable to load employee leave taken. Please try again.")
      );
    } finally {
      setTakenLoading(false);
    }
  };

  const clearIndividualResults = () => {
    setBalanceResult(null);
    setTakenResult(null);
    setActiveSearch(null);
    setBalanceError("");
    setTakenError("");
    setValidationError("");
  };

  const handleDownloadReport = async (reportType) => {
    setReportError("");
    if (!fromDate || !toDate) {
      setReportError("From Date and To Date are required to download a report.");
      return;
    }

    if (fromDate > toDate) {
      setReportError("From Date cannot be after To Date.");
      return;
    }

    setLoadingReport(reportType);
    try {
      const { blob, filename } = await downloadLeaveReport(reportType, fromDate, toDate);
      triggerDownload(blob, filename);
    } catch (error) {
      console.error(`Failed to download the ${reportType} leave report:`, error);
      setReportError(await getDownloadErrorMessage(error));
    } finally {
      setLoadingReport("");
    }
  };

  const handleSearch = (event) => {
    event.preventDefault();
    if (isBusy) return;

    const trimmedSearch = search.trim();
    if (!fromDate || !toDate || !trimmedSearch) {
      clearIndividualResults();
      setValidationError("From Date, To Date, and employee search are required.");
      return;
    }

    if (fromDate > toDate) {
      clearIndividualResults();
      setValidationError("From Date cannot be after To Date.");
      return;
    }

    const query = { fromDate, toDate, search: trimmedSearch };
    setActiveSearch(query);
    setValidationError("");
    loadBalanceResults(query);
    loadTakenResults(query);
  };

  const handlePageChange = (kind, page) => {
    if (!activeSearch || isBusy) return;
    if (kind === "balance") {
      loadBalanceResults(activeSearch, page, balanceResult?.pagination?.limit || 10);
    } else {
      loadTakenResults(activeSearch, page, takenResult?.pagination?.limit || 10);
    }
  };

  const handlePageSizeChange = (kind, limit) => {
    if (!activeSearch || isBusy) return;
    if (kind === "balance") {
      loadBalanceResults(activeSearch, 1, limit);
    } else {
      loadTakenResults(activeSearch, 1, limit);
    }
  };

  return (
    <Box m="20px">
      <Header
        title="Leave Reports & Balances"
        subtitle="Leave Management / Leave Reports & Balances"
      />

      <div className="container-fluid mt-4 p-3 bg-white rounded shadow-sm">
        <section>
          <div className="mb-3">
            <h5 className="text-body fw-bold mb-1">Report period</h5>
            <p className="text-body-secondary mb-0">
              Leave balances are calculated as of To Date, in the calendar year containing To Date.
            </p>
          </div>
          <div className="row g-3">
            <div className="col-12 col-md-6 col-xl-3">
              <label htmlFor="leave-report-from-date" className="form-label text-body">
                From Date <span className="text-danger">*</span>
              </label>
              <input
                id="leave-report-from-date"
                type="date"
                className="form-control"
                value={fromDate}
                onChange={(event) => {
                  setFromDate(event.target.value);
                  clearIndividualResults();
                  setReportError("");
                }}
                max={toDate || undefined}
                required
                disabled={isBusy}
              />
            </div>
            <div className="col-12 col-md-6 col-xl-3">
              <label htmlFor="leave-report-to-date" className="form-label text-body">
                To Date <span className="text-danger">*</span>
              </label>
              <input
                id="leave-report-to-date"
                type="date"
                className="form-control"
                value={toDate}
                onChange={(event) => {
                  setToDate(event.target.value);
                  clearIndividualResults();
                  setReportError("");
                }}
                min={fromDate || undefined}
                required
                disabled={isBusy}
              />
            </div>
          </div>
        </section>

        {can("leave.read.all") && <section className="mt-4">
          <h5 className="text-body fw-bold mb-3">Download reports for all employees</h5>
          <div className="row g-3">
            <div className="col-12 col-xl-6">
              <div className="border rounded p-3 h-100 d-flex align-items-center justify-content-between flex-wrap gap-3">
                <div>
                  <h6 className="text-body fw-bold mb-1">Leave Taken Report</h6>
                  <p className="text-body-secondary mb-0">
                    Download leave taken during the selected date range.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-success"
                  onClick={() => handleDownloadReport("taken")}
                  disabled={isBusy}
                >
                  {loadingReport === "taken" ? "Preparing report..." : "Download report"}
                </button>
              </div>
            </div>
            <div className="col-12 col-xl-6">
              <div className="border rounded p-3 h-100 d-flex align-items-center justify-content-between flex-wrap gap-3">
                <div>
                  <h6 className="text-body fw-bold mb-1">Leave Balance Report</h6>
                  <p className="text-body-secondary mb-0">
                    Download balances for all active employees as of To Date.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-success"
                  onClick={() => handleDownloadReport("balance")}
                  disabled={isBusy}
                >
                  {loadingReport === "balance" ? "Preparing report..." : "Download report"}
                </button>
              </div>
            </div>
          </div>
          {reportError && (
            <div className="alert alert-danger mt-3 mb-0" role="alert">
              {reportError}
            </div>
          )}
        </section>}

        {can("leave.read.all") && <hr className="my-4" />}

        <section>
          <div className="mb-3">
            <h5 className="text-body fw-bold mb-1">Individual Employee Leave</h5>
            <p className="text-body-secondary mb-0">
              Search once to view both leave taken and leave balances for matching employees.
            </p>
          </div>

          <form onSubmit={handleSearch} noValidate>
            <div className="row g-3 align-items-end">
              <div className="col-12 col-md-8 col-xl-10">
                <label htmlFor="employee-leave-search" className="form-label text-body">
                  Employee name or code <span className="text-danger">*</span>
                </label>
                <input
                  id="employee-leave-search"
                  type="search"
                  className="form-control"
                  placeholder="Enter a name, old employee code, or new employee code"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    clearIndividualResults();
                  }}
                  required
                  disabled={isBusy}
                />
              </div>
              <div className="col-12 col-md-4 col-xl-2">
                <button type="submit" className="btn btn-success w-100" disabled={isBusy}>
                  {balanceLoading || takenLoading ? "Searching..." : "Search employee"}
                </button>
              </div>
            </div>
          </form>

          {validationError && (
            <div className="alert alert-danger mt-3 mb-0" role="alert">
              {validationError}
            </div>
          )}

          <div className="row g-3 mt-1">
            <div className="col-12 col-xl-6">
              <EmployeeResultPanel
                title="Individual Employee Leave Taken"
                kind="taken"
                result={takenResult}
                loading={takenLoading}
                error={takenError}
                hasSearched={Boolean(activeSearch)}
                isBusy={isBusy}
                onPageChange={handlePageChange}
                onPageSizeChange={handlePageSizeChange}
              />
            </div>
            <div className="col-12 col-xl-6">
              <EmployeeResultPanel
                title="Individual Employee Leave Balance"
                kind="balance"
                result={balanceResult}
                loading={balanceLoading}
                error={balanceError}
                hasSearched={Boolean(activeSearch)}
                isBusy={isBusy}
                onPageChange={handlePageChange}
                onPageSizeChange={handlePageSizeChange}
              />
            </div>
          </div>
        </section>
      </div>
    </Box>
  );
};

export default LeaveReportsAndBalances;
