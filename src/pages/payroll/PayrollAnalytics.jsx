import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ResponsiveBar } from "@nivo/bar";
import { ResponsiveLine } from "@nivo/line";
import { ResponsivePie } from "@nivo/pie";
import { useSearchParams } from "react-router-dom";
import { toast } from "react-hot-toast";
import { getPayrollReport } from "../../services/hr/payslipService";
import { formatDisplayDateTime } from "../../utils/dateFormat";

const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const compactCurrencyFormatter = new Intl.NumberFormat("en-IN", {
  notation: "compact",
  maximumFractionDigits: 1,
});

const money = (value) => {
  if (value === null || value === undefined || value === "") return "₹0.00";
  const parsed = Number(value);
  return Number.isFinite(parsed) ? currencyFormatter.format(parsed) : "₹0.00";
};

const moneyChart = (value) => `₹${compactCurrencyFormatter.format(Number(value) || 0)}`;

const monthValue = (value) => String(value || "").slice(0, 7);

const periodLabel = (value) => {
  const match = String(value || "").match(/^(\d{4})-(\d{2})/);
  if (!match) return "—";
  return new Date(Number(match[1]), Number(match[2]) - 1, 1).toLocaleString("en-IN", {
    month: "short",
    year: "numeric",
  });
};

const reportingLabel = (filters) => {
  if (!filters) return "Current payroll period";
  if (filters.mode === "FINANCIAL_YEAR") {
    const startYear = Number(String(filters.start_period || "").slice(0, 4));
    return `FY ${startYear}-${String(startYear + 1).slice(-2)}`;
  }
  if (filters.mode === "CUSTOM_RANGE") {
    return `${periodLabel(filters.start_period)} – ${periodLabel(filters.end_period)}`;
  }
  return periodLabel(filters.start_period);
};

const getErrorMessage = (error) =>
  error?.response?.data?.error ||
  error?.response?.data?.message ||
  error?.message ||
  "Unable to load payroll analytics. Check your connection and try again.";

const positiveInteger = (value) =>
  Number.isInteger(Number(value)) && Number(value) > 0 ? Number(value) : undefined;

const queryState = (params) => ({
  mode: params.get("fy_start_year")
    ? "fy"
    : params.get("from_period") || params.get("to_period")
      ? "range"
      : "month",
  payrollPeriod: params.get("payroll_period") || "",
  fyStartYear: params.get("fy_start_year") || "",
  fromPeriod: params.get("from_period") || "",
  toPeriod: params.get("to_period") || "",
  employeeId: positiveInteger(params.get("employee_id")) || null,
  employeeSearch: params.get("employee_search") || "",
  entityId: params.get("entity_id") || "",
  locationId: params.get("location_id") || "",
  page: positiveInteger(params.get("page")) || 1,
  perPage: Math.min(100, positiveInteger(params.get("per_page")) || 25),
});

const currentReportParams = (state) => {
  const params = {};
  if (state.mode === "month" && state.payrollPeriod) {
    params.payroll_period = state.payrollPeriod;
  } else if (state.mode === "fy" && state.fyStartYear) {
    params.fy_start_year = state.fyStartYear;
  } else if (state.mode === "range" && state.fromPeriod && state.toPeriod) {
    params.from_period = state.fromPeriod;
    params.to_period = state.toPeriod;
  }
  if (state.employeeId) params.employee_id = state.employeeId;
  if (state.employeeSearch.trim()) params.employee_search = state.employeeSearch.trim();
  if (state.entityId) params.entity_id = state.entityId;
  if (state.locationId) params.location_id = state.locationId;
  if (state.page !== 1) params.page = state.page;
  if (state.perPage !== 25) params.per_page = state.perPage;
  return params;
};

const updateAddress = (setSearchParams, state, replace = false) => {
  const next = new URLSearchParams({ view: "analytics" });
  Object.entries(currentReportParams(state)).forEach(([key, value]) => {
    if (value !== null && value !== undefined && value !== "") next.set(key, String(value));
  });
  setSearchParams(next, { replace });
};

const chartTheme = {
  text: { fontSize: 12, fill: "#475569" },
  axis: {
    ticks: { text: { fill: "#64748b", fontSize: 11 } },
    legend: { text: { fill: "#334155", fontSize: 12 } },
  },
  grid: { line: { stroke: "#e2e8f0" } },
  tooltip: { container: { background: "#0f172a", color: "#fff", fontSize: 12 } },
  labels: { text: { fill: "#fff", fontWeight: 700 } },
};

const chartPalette = ["#2563eb", "#f59e0b", "#10b981", "#8b5cf6", "#ef4444"];

const SkeletonBlock = ({ height = 160 }) => (
  <div className="placeholder-glow w-100" aria-label="Loading analytics">
    <span className="placeholder col-12 rounded" style={{ height }} />
  </div>
);

const ChartCard = ({ title, subtitle, children, minWidth }) => {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      className="card h-100"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        minWidth,
        border: "1px solid #dbe3ee",
        borderRadius: "0.75rem",
        boxShadow: hovered
          ? "0 10px 24px rgba(15, 23, 42, 0.12)"
          : "0 2px 8px rgba(15, 23, 42, 0.07)",
        transform: hovered ? "translateY(-3px)" : "translateY(0)",
        transition: "transform 180ms ease, box-shadow 180ms ease, border-color 180ms ease",
        borderColor: hovered ? "#93b4ef" : "#dbe3ee",
      }}
    >
      <div className="card-body">
        <div className="mb-3 pb-2 border-bottom">
          <h2 className="h6 fw-semibold mb-1">{title}</h2>
          {subtitle && <div className="small text-muted">{subtitle}</div>}
        </div>
        {children}
      </div>
    </div>
  );
};

const SectionCard = ({ children, className = "" }) => {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      className={`card h-100 ${className}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        border: "1px solid #dbe3ee",
        borderRadius: "0.75rem",
        boxShadow: hovered
          ? "0 10px 24px rgba(15, 23, 42, 0.12)"
          : "0 2px 8px rgba(15, 23, 42, 0.07)",
        transform: hovered ? "translateY(-3px)" : "translateY(0)",
        transition: "transform 180ms ease, box-shadow 180ms ease, border-color 180ms ease",
        borderColor: hovered ? "#93b4ef" : "#dbe3ee",
      }}
    >
      {children}
    </div>
  );
};

const ChartTable = ({ caption, headers, rows }) => (
  <details className="mt-3">
    <summary className="small text-primary fw-semibold">View chart data table</summary>
    <div className="table-responsive mt-2">
      <table className="table table-sm table-bordered mb-0">
        <caption className="visually-hidden">{caption}</caption>
        <thead className="table-light">
          <tr>{headers.map((header) => <th key={header}>{header}</th>)}</tr>
        </thead>
        <tbody>
          {rows.length ? rows.map((row, rowIndex) => (
            <tr key={`${caption}-${rowIndex}`}>
              {row.map((value, columnIndex) => <td key={`${caption}-${rowIndex}-${columnIndex}`}>{value}</td>)}
            </tr>
          )) : (
            <tr><td colSpan={headers.length} className="text-center text-muted">No chart data.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  </details>
);

const KpiCard = ({ label, value, accent, detail }) => {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      className="card h-100"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        border: "1px solid #e2e8f0",
        borderRadius: "0.75rem",
        boxShadow: hovered
          ? "0 10px 24px rgba(15, 23, 42, 0.14)"
          : "0 2px 7px rgba(15, 23, 42, 0.08)",
        transform: hovered ? "translateY(-4px)" : "translateY(0)",
        transition: "transform 180ms ease, box-shadow 180ms ease, border-color 180ms ease",
        borderColor: hovered ? accent : "#e2e8f0",
      }}
    >
      <div className="card-body p-3">
        <div className="d-flex align-items-center gap-2 mb-3">
          <span
            className="rounded-circle"
            style={{
              width: 10,
              height: 10,
              background: accent,
              boxShadow: hovered ? `0 0 0 5px ${accent}20` : "none",
              transition: "box-shadow 180ms ease",
            }}
            aria-hidden="true"
          />
          <span className="small text-muted fw-semibold text-uppercase">{label}</span>
        </div>
        <div
          className="h4 fw-bold mb-1 text-dark text-truncate"
          title={value}
          style={{ color: hovered ? accent : undefined, transition: "color 180ms ease" }}
        >
          {value}
        </div>
        <div className="small text-muted">{detail}</div>
      </div>
    </div>
  );
};

const sortRows = (rows, sort) => {
  if (!sort?.key) return rows;
  return [...rows].sort((first, second) => {
    const a = first?.[sort.key];
    const b = second?.[sort.key];
    const numeric = Number(a);
    const otherNumeric = Number(b);
    const comparison =
      Number.isFinite(numeric) && Number.isFinite(otherNumeric)
        ? numeric - otherNumeric
        : String(a ?? "").localeCompare(String(b ?? ""), undefined, { numeric: true });
    return sort.direction === "asc" ? comparison : -comparison;
  });
};

const PayrollAnalytics = ({ onViewDetails, onDownload, downloadingId }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialState = useRef(queryState(searchParams));
  const [filters, setFilters] = useState(initialState.current);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [validationError, setValidationError] = useState("");
  const [selectedEmployeeName, setSelectedEmployeeName] = useState("");
  const [employeeSort, setEmployeeSort] = useState({ key: "net_pay", direction: "desc" });
  const [recordSort, setRecordSort] = useState({ key: "payroll_period", direction: "desc" });
  const searchTimer = useRef(null);
  const requestId = useRef(0);
  const initialized = useRef(false);
  const mounted = useRef(false);
  const setSearchParamsRef = useRef(setSearchParams);
  setSearchParamsRef.current = setSearchParams;

  const loadReport = useCallback(async (state, replaceAddress = false) => {
    if (state.mode === "range" && (!state.fromPeriod || !state.toPeriod)) {
      setValidationError("Select both a start month and an end month.");
      return;
    }
    if (state.mode === "range" && state.toPeriod < state.fromPeriod) {
      setValidationError("The end month cannot be earlier than the start month.");
      return;
    }

    setValidationError("");
    setError("");
    setLoading(true);
    const currentRequest = ++requestId.current;
    updateAddress(setSearchParamsRef.current, state, replaceAddress);
    try {
      const response = await getPayrollReport(currentReportParams(state));
      if (currentRequest !== requestId.current || !mounted.current) return;
      if (!response?.data || typeof response.data !== "object") {
        throw new Error("The server returned an incomplete payroll report.");
      }
      setData(response.data);
      if (state.employeeId) {
        const selected = response.data.employees?.find(
          (employee) => Number(employee.employee_id) === Number(state.employeeId)
        );
        if (selected?.employee_name) setSelectedEmployeeName(selected.employee_name);
      } else {
        setSelectedEmployeeName("");
      }
    } catch (requestError) {
      if (currentRequest !== requestId.current || !mounted.current) return;
      const message = getErrorMessage(requestError);
      setError(message);
      toast.error(message);
    } finally {
      if (currentRequest === requestId.current && mounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    if (!initialized.current) {
      initialized.current = true;
      loadReport(initialState.current, true);
    }
    return () => {
      mounted.current = false;
      if (searchTimer.current) clearTimeout(searchTimer.current);
    };
  }, [loadReport]);

  const applyFilters = (patch, { immediate = true } = {}) => {
    const next = { ...filters, ...patch, page: patch.page || 1 };
    setFilters(next);
    if (immediate) loadReport(next);
  };

  const handleSearch = (value) => {
    const next = { ...filters, employeeSearch: value, employeeId: null, page: 1 };
    setFilters(next);
    setSelectedEmployeeName("");
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => loadReport(next), 450);
  };

  const changeMode = (mode) => {
    applyFilters({
      mode,
      payrollPeriod: "",
      fyStartYear: "",
      fromPeriod: "",
      toPeriod: "",
    }, { immediate: false });
    setValidationError("");
  };

  const resetFilters = () => {
    const next = {
      mode: "month",
      payrollPeriod: "",
      fyStartYear: "",
      fromPeriod: "",
      toPeriod: "",
      employeeId: null,
      employeeSearch: "",
      entityId: "",
      locationId: "",
      page: 1,
      perPage: 25,
    };
    setFilters(next);
    setSelectedEmployeeName("");
    loadReport(next);
  };

  const shiftPeriod = (direction) => {
    const source = filters.payrollPeriod || monthValue(data?.filters?.start_period);
    if (filters.mode === "month" && source) {
      const [year, month] = source.split("-").map(Number);
      const shifted = new Date(year, month - 1 + direction, 1);
      applyFilters({
        payrollPeriod: `${shifted.getFullYear()}-${String(shifted.getMonth() + 1).padStart(2, "0")}`,
      });
    } else if (filters.mode === "fy") {
      const sourceYear = Number(filters.fyStartYear || String(data?.filters?.start_period || "").slice(0, 4));
      if (sourceYear) applyFilters({ fyStartYear: String(sourceYear + direction) });
    } else if (filters.mode === "range" && filters.fromPeriod && filters.toPeriod) {
      const shiftMonth = (value) => {
        const [year, month] = value.split("-").map(Number);
        const shifted = new Date(year, month - 1 + direction, 1);
        return `${shifted.getFullYear()}-${String(shifted.getMonth() + 1).padStart(2, "0")}`;
      };
      applyFilters({
        fromPeriod: shiftMonth(filters.fromPeriod),
        toPeriod: shiftMonth(filters.toPeriod),
      });
    }
  };

  const summary = data?.summary || {};
  const entities = Array.isArray(data?.options?.entities) ? data.options.entities : [];
  const locations = Array.isArray(data?.options?.locations) ? data.options.locations : [];
  const employees = Array.isArray(data?.employees) ? data.employees : [];
  const records = Array.isArray(data?.records?.data) ? data.records.data : [];
  const sortedEmployees = useMemo(
    () => sortRows(employees, employeeSort),
    [employees, employeeSort]
  );
  const sortedRecords = useMemo(
    () => sortRows(records, recordSort),
    [records, recordSort]
  );
  const firstLoad = loading && !data;
  const empty = !firstLoad && data && !records.length;
  const recordPage = positiveInteger(data?.records?.page) || filters.page;
  const recordTotal = positiveInteger(data?.records?.total) || 0;
  const totalPages = Math.max(1, Math.ceil(recordTotal / filters.perPage));

  const kpis = [
    ["Total earnings", money(summary.total_earnings), "#2563eb", "Saved snapshot earnings"],
    ["Total deductions", money(summary.total_deductions), "#ef4444", "All locked deductions"],
    ["Net pay", money(summary.net_pay), "#10b981", "Earnings less deductions"],
    ["TDS", money(summary.tds_total), "#f59e0b", "Locked TDS deductions"],
    ["Advance deductions", money(summary.advance_total), "#8b5cf6", "Advance recoveries"],
    ["Variable components", money(summary.variable_total), "#06b6d4", "Variable earnings less deductions"],
    ["Employees covered", Number(summary.employee_count || 0).toLocaleString("en-IN"), "#64748b", "Unique employees"],
    ["Payroll snapshots", Number(summary.payroll_count || 0).toLocaleString("en-IN"), "#334155", `Across ${summary.month_count || 0} months`],
  ];

  const monthlyData = (data?.charts?.monthly || []).map((item) => ({
    period: periodLabel(item.payroll_period),
    Earnings: Number(item.total_earnings) || 0,
    Deductions: Number(item.total_deductions) || 0,
    "Net pay": Number(item.net_pay) || 0,
  }));
  const lineData = ["Earnings", "Deductions", "Net pay"].map((id, index) => ({
    id,
    color: chartPalette[index],
    data: monthlyData.map((item) => ({ x: item.period, y: item[id] })),
  }));
  const deductionData = [
    { id: "TDS", value: Number(summary.tds_total) || 0, color: "#f59e0b" },
    { id: "Advance", value: Number(summary.advance_total) || 0, color: "#8b5cf6" },
    { id: "Salary deductions", value: Number(summary.salary_deductions) || 0, color: "#ef4444" },
    { id: "Variable deductions", value: Number(summary.variable_deductions) || 0, color: "#06b6d4" },
  ].filter((item) => item.value !== 0);
  const deductionTotal = deductionData.reduce((total, item) => total + item.value, 0);
  const entityData = (data?.charts?.by_entity || []).map((item) => ({
    name: item.entity_name || `Entity ${item.entity_id}`,
    "Net pay": Number(item.net_pay) || 0,
  }));
  const locationData = (data?.charts?.by_location || []).map((item) => ({
    name: item.location_name || `Branch ${item.location_id}`,
    "Net pay": Number(item.net_pay) || 0,
  }));

  const activeChips = [
    Boolean(filters.payrollPeriod || filters.fyStartYear || (filters.fromPeriod && filters.toPeriod)) && {
      key: "period",
      label: reportingLabel(data?.filters),
      clear: () => changeMode(filters.mode),
    },
    filters.employeeSearch && {
      key: "employee_search",
      label: `Search: ${filters.employeeSearch}`,
      clear: () => handleSearch(""),
    },
    filters.employeeId && {
      key: "employee_id",
      label: `Employee: ${selectedEmployeeName || filters.employeeId}`,
      clear: () => applyFilters({ employeeId: null }),
    },
    filters.entityId && {
      key: "entity_id",
      label: `Entity: ${entities.find((item) => String(item.entity_id) === String(filters.entityId))?.entity_name || filters.entityId}`,
      clear: () => applyFilters({ entityId: "" }),
    },
    filters.locationId && {
      key: "location_id",
      label: `Branch: ${locations.find((item) => String(item.location_id) === String(filters.locationId))?.location_name || filters.locationId}`,
      clear: () => applyFilters({ locationId: "" }),
    },
  ].filter(Boolean);

  const toggleEmployeeSort = (key) =>
    setEmployeeSort((current) => ({
      key,
      direction: current.key === key && current.direction === "desc" ? "asc" : "desc",
    }));
  const toggleRecordSort = (key) =>
    setRecordSort((current) => ({
      key,
      direction: current.key === key && current.direction === "desc" ? "asc" : "desc",
    }));

  return (
    <section className="text-dark">
      <div className="card border-0 shadow-sm mb-3">
        <div className="card-body p-3 p-lg-4">
          <div className="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-3">
            <div>
              <div className="small text-uppercase text-primary fw-semibold">Active reporting period</div>
              <h2 className="h5 mb-1">{reportingLabel(data?.filters)}</h2>
              <div className="text-muted small">Locked payroll snapshots only. All values come from the saved payroll report.</div>
            </div>
            <div className="d-flex gap-2">
              <button
                type="button"
                className="btn btn-outline-secondary btn-sm"
                disabled={loading}
                onClick={() => loadReport(filters)}
              >
                {loading ? "Refreshing…" : "Refresh"}
              </button>
              <button type="button" className="btn btn-outline-danger btn-sm" disabled={loading} onClick={resetFilters}>
                Reset filters
              </button>
            </div>
          </div>

          <div className="btn-group mb-3" role="group" aria-label="Payroll period mode">
            {[
              ["month", "Month"],
              ["fy", "Financial year"],
              ["range", "Custom range"],
            ].map(([value, label]) => (
              <button
                type="button"
                role="tab"
                aria-selected={filters.mode === value}
                className={`btn btn-sm ${filters.mode === value ? "btn-primary" : "btn-outline-secondary"}`}
                key={value}
                disabled={loading}
                onClick={() => changeMode(value)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="row g-3 align-items-end">
            <div className="col-12 col-sm-6 col-lg-3">
              {filters.mode === "month" && (
                <>
                  <label className="form-label small fw-semibold" htmlFor="analytics-month">Month</label>
                  <input
                    id="analytics-month"
                    className="form-control"
                    type="month"
                    value={
                      filters.payrollPeriod ||
                      (data?.filters?.mode === "MONTH"
                        ? monthValue(data?.filters?.start_period)
                        : "")
                    }
                    disabled={loading}
                    onChange={(event) => applyFilters({ payrollPeriod: event.target.value })}
                  />
                </>
              )}
              {filters.mode === "fy" && (
                <>
                  <label className="form-label small fw-semibold" htmlFor="analytics-fy">Financial year start</label>
                  <input
                    id="analytics-fy"
                    className="form-control"
                    type="number"
                    min="2000"
                    max="2100"
                    placeholder="2026"
                    value={filters.fyStartYear}
                    disabled={loading}
                    onChange={(event) => applyFilters({ fyStartYear: event.target.value })}
                  />
                </>
              )}
              {filters.mode === "range" && (
                <div className="row g-2">
                  <div className="col-6">
                    <label className="form-label small fw-semibold" htmlFor="analytics-from">From month</label>
                    <input
                      id="analytics-from"
                      className="form-control"
                      type="month"
                      value={filters.fromPeriod}
                      disabled={loading}
                      onChange={(event) => {
                        const next = { ...filters, fromPeriod: event.target.value, page: 1 };
                        setFilters(next);
                        if (event.target.value && next.toPeriod) loadReport(next);
                      }}
                    />
                  </div>
                  <div className="col-6">
                    <label className="form-label small fw-semibold" htmlFor="analytics-to">To month</label>
                    <input
                      id="analytics-to"
                      className="form-control"
                      type="month"
                      min={filters.fromPeriod || undefined}
                      value={filters.toPeriod}
                      disabled={loading}
                      onChange={(event) => {
                        const next = { ...filters, toPeriod: event.target.value, page: 1 };
                        setFilters(next);
                        if (event.target.value && next.fromPeriod) loadReport(next);
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
            <div className="col-12 col-sm-6 col-lg-3">
              <label className="form-label small fw-semibold" htmlFor="analytics-employee-search">Employee search</label>
              <input
                id="analytics-employee-search"
                className="form-control"
                type="search"
                maxLength="100"
                placeholder="Name or employee code"
                value={filters.employeeSearch}
                disabled={loading}
                onChange={(event) => handleSearch(event.target.value)}
              />
            </div>
            <div className="col-12 col-sm-6 col-lg-3">
              <label className="form-label small fw-semibold" htmlFor="analytics-entity">Entity</label>
              <select
                id="analytics-entity"
                className="form-select"
                value={filters.entityId}
                disabled={loading}
                onChange={(event) => applyFilters({ entityId: event.target.value })}
              >
                <option value="">All entities</option>
                {entities.map((entity) => (
                  <option value={entity.entity_id} key={entity.entity_id}>{entity.entity_name}</option>
                ))}
              </select>
            </div>
            <div className="col-12 col-sm-6 col-lg-3">
              <label className="form-label small fw-semibold" htmlFor="analytics-location">Branch</label>
              <select
                id="analytics-location"
                className="form-select"
                value={filters.locationId}
                disabled={loading}
                onChange={(event) => applyFilters({ locationId: event.target.value })}
              >
                <option value="">All branches</option>
                {locations.map((location) => (
                  <option value={location.location_id} key={location.location_id}>{location.location_name}</option>
                ))}
              </select>
            </div>
            <div className="col-12 d-flex align-items-center gap-2 pt-1">
              <button
                type="button"
                className="btn btn-outline-secondary px-3 fs-5"
                aria-label="Previous period"
                disabled={loading || (!filters.payrollPeriod && !filters.fyStartYear && !data)}
                onClick={() => shiftPeriod(-1)}
              >
                ‹
              </button>
              <button
                type="button"
                className="btn btn-outline-secondary px-3 fs-5"
                aria-label="Next period"
                disabled={loading || (!filters.payrollPeriod && !filters.fyStartYear && !data)}
                onClick={() => shiftPeriod(1)}
              >
                ›
              </button>
            </div>
          </div>

          {validationError && <div className="alert alert-warning py-2 mt-3 mb-0" role="alert">{validationError}</div>}
          {error && <div className="alert alert-danger py-2 mt-3 mb-0" role="alert">{error}</div>}

          {activeChips.length > 0 && (
            <div className="d-flex flex-wrap align-items-center gap-2 mt-3" aria-label="Active filters">
              <span className="fw-semibold text-muted me-1" style={{ fontSize: "0.95rem" }}>
                Active filters:
              </span>
              {activeChips.map((chip) => (
                <button
                  type="button"
                  className="btn btn-outline-primary rounded-pill py-2 px-3 fw-semibold"
                  key={chip.key}
                  onClick={chip.clear}
                  disabled={loading}
                  aria-label={`Remove ${chip.label}`}
                  style={{ fontSize: "0.95rem" }}
                >
                  {chip.label} <span className="ms-1" aria-hidden="true">×</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {firstLoad ? (
        <div className="row g-3">
          {Array.from({ length: 8 }, (_, index) => (
            <div className="col-12 col-sm-6 col-xl-3" key={index}><SkeletonBlock height={116} /></div>
          ))}
          <div className="col-12 col-lg-8"><SkeletonBlock height={320} /></div>
          <div className="col-12 col-lg-4"><SkeletonBlock height={320} /></div>
        </div>
      ) : data ? (
        <>
          {loading && (
            <div className="alert alert-info py-2 d-flex align-items-center gap-2" role="status">
              <span className="spinner-border spinner-border-sm" aria-hidden="true" />
              Refreshing analytics. Previous results remain visible.
            </div>
          )}

          <div className="row g-3 mb-3">
            {kpis.map(([label, value, accent, detail]) => (
              <div className="col-12 col-sm-6 col-xl-3" key={label}>
                <KpiCard label={label} value={value} accent={accent} detail={detail} />
              </div>
            ))}
          </div>

          <div className="row g-3 mb-3">
            <div className="col-12 col-xl-8">
              <ChartCard title="Monthly payroll trend" subtitle="Total earnings, deductions, and net pay by month">
                {monthlyData.length ? (
                  <div style={{ height: monthlyData.length === 1 ? 250 : 320 }} role="img" aria-label={`Monthly payroll trend with ${monthlyData.length} periods`}>
                    <ResponsiveLine
                      data={lineData}
                      margin={{ top: 20, right: 28, bottom: 52, left: 72 }}
                      xScale={{ type: "point" }}
                      yScale={{ type: "linear", min: 0, max: "auto", stacked: false }}
                      axisBottom={{ tickRotation: -15 }}
                      axisLeft={{ tickValues: 5, format: moneyChart }}
                      yFormat={(value) => money(value)}
                      colors={{ datum: "color" }}
                      pointSize={7}
                      pointBorderWidth={2}
                      pointBorderColor={{ from: "serieColor" }}
                      useMesh
                      enableArea={false}
                      legends={[{
                        anchor: "bottom",
                        direction: "row",
                        translateY: 48,
                        itemWidth: 100,
                        itemHeight: 18,
                        symbolSize: 10,
                      }]}
                      theme={chartTheme}
                    />
                  </div>
                ) : <div className="text-center text-muted py-5">No monthly trend data for these filters.</div>}
                <ChartTable
                  caption="Monthly payroll trend data"
                  headers={["Month", "Earnings", "Deductions", "Net pay"]}
                  rows={monthlyData.map((item) => [
                    item.period,
                    money(item.Earnings),
                    money(item.Deductions),
                    money(item["Net pay"]),
                  ])}
                />
              </ChartCard>
            </div>
            <div className="col-12 col-xl-4">
              <ChartCard title="Deduction composition" subtitle="Contribution to total deductions">
                {deductionData.length ? (
                  <div style={{ height: 300 }} role="img" aria-label="Deduction composition chart">
                    <ResponsivePie
                      data={deductionData}
                      margin={{ top: 18, right: 18, bottom: 18, left: 18 }}
                      innerRadius={0.62}
                      padAngle={2}
                      cornerRadius={6}
                      colors={{ datum: "data.color" }}
                      activeOuterRadiusOffset={6}
                      valueFormat={(value) => money(value)}
                      arcLabel={(datum) =>
                        deductionTotal
                          ? `${Math.round((Number(datum.value) / deductionTotal) * 100)}%`
                          : ""
                      }
                      arcLabelsSkipAngle={12}
                      arcLabelsTextColor="#ffffff"
                      enableArcLinkLabels={false}
                      borderWidth={2}
                      borderColor="#ffffff"
                      legends={[]}
                      theme={chartTheme}
                    />
                  </div>
                ) : <div className="text-center text-muted py-5">No deduction data for these filters.</div>}
                {deductionData.length > 0 && (
                  <div className="row g-2 mt-1" aria-label="Deduction composition legend">
                    {deductionData.map((item) => (
                      <div className="col-6" key={item.id}>
                        <div className="border rounded bg-light h-100 px-2 py-2">
                          <div className="d-flex align-items-center gap-2">
                            <span
                              className="d-inline-block rounded-circle flex-shrink-0"
                              style={{ width: 10, height: 10, background: item.color }}
                              aria-hidden="true"
                            />
                            <span className="small text-muted text-truncate">{item.id}</span>
                          </div>
                          <div className="fw-bold text-dark mt-1 text-nowrap" style={{ fontSize: "0.9rem" }}>
                            {money(item.value)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <ChartTable
                  caption="Deduction composition data"
                  headers={["Deduction", "Amount"]}
                  rows={deductionData.map((item) => [item.id, money(item.value)])}
                />
              </ChartCard>
            </div>
            <div className="col-12 col-lg-6">
              <ChartCard title="Entity contribution" subtitle="Net pay by entity">
                {entityData.length ? (
                  <div style={{ height: Math.max(260, entityData.length * 42) }} role="img" aria-label="Entity contribution chart">
                    <ResponsiveBar
                      data={entityData}
                      keys={["Net pay"]}
                      indexBy="name"
                      layout="vertical"
                      margin={{ top: 20, right: 20, bottom: 72, left: 72 }}
                      padding={0.35}
                      axisBottom={{ tickRotation: -20 }}
                      axisLeft={{ tickValues: 5, format: moneyChart }}
                      valueFormat={(value) => money(value)}
                      colors={["#2563eb"]}
                      labelSkipWidth={22}
                      labelTextColor="#fff"
                      theme={chartTheme}
                    />
                  </div>
                ) : <div className="text-center text-muted py-5">No entity contribution data.</div>}
                <ChartTable
                  caption="Entity contribution data"
                  headers={["Entity", "Net pay"]}
                  rows={entityData.map((item) => [item.name, money(item["Net pay"])])}
                />
              </ChartCard>
            </div>
            <div className="col-12 col-lg-6">
              <ChartCard title="Branch contribution" subtitle="Net pay by branch, ranked highest first">
                {locationData.length ? (
                  <div style={{ height: Math.max(260, locationData.length * 42) }} role="img" aria-label="Branch contribution chart">
                    <ResponsiveBar
                      data={[...locationData].sort((a, b) => b["Net pay"] - a["Net pay"])}
                      keys={["Net pay"]}
                      indexBy="name"
                      layout="horizontal"
                      margin={{ top: 10, right: 24, bottom: 44, left: 120 }}
                      padding={0.32}
                      axisBottom={{ tickValues: 5, format: moneyChart }}
                      valueFormat={(value) => money(value)}
                      colors={["#10b981"]}
                      labelSkipWidth={35}
                      labelTextColor="#fff"
                      theme={chartTheme}
                    />
                  </div>
                ) : <div className="text-center text-muted py-5">No branch contribution data.</div>}
                <ChartTable
                  caption="Branch contribution data"
                  headers={["Branch", "Net pay"]}
                  rows={[...locationData]
                    .sort((a, b) => b["Net pay"] - a["Net pay"])
                    .map((item) => [item.name, money(item["Net pay"])])}
                />
              </ChartCard>
            </div>
          </div>

          {empty && (
            <div className="alert alert-light border text-center py-5 mb-3">
              <h2 className="h5">No locked payrolls found</h2>
              <div className="text-muted">Adjust the period or remove a filter to view payroll analytics.</div>
            </div>
          )}

          <SectionCard className="mb-3">
            <div className="card-body">
              <div className="d-flex flex-wrap justify-content-between gap-2 align-items-center mb-3">
                <div>
                  <h2 className="h5 mb-1">Employee summary</h2>
                  <div className="small text-muted">Select an employee to view their complete history for this period.</div>
                </div>
                <span className="badge text-bg-light border text-dark">{employees.length} employees</span>
              </div>
              <div className="table-responsive">
                <table className="table table-bordered table-hover table-sm align-middle mb-0" style={{ minWidth: "1100px" }}>
                  <thead className="table-light">
                    <tr>
                      <th>
                        <button className="btn btn-link btn-sm p-0 text-reset text-decoration-none" type="button" onClick={() => toggleEmployeeSort("employee_name")}>Employee</button>
                      </th>
                      <th>Code</th>
                      <th>Entity</th>
                      <th>Branch</th>
                      <th className="text-end">Payroll count</th>
                      <th className="text-end">Earnings</th>
                      <th className="text-end">Deductions</th>
                      <th className="text-end">TDS</th>
                      <th className="text-end">Advance</th>
                      <th className="text-end">Variable</th>
                      <th className="text-end">
                        <button className="btn btn-link btn-sm p-0 text-reset text-decoration-none" type="button" onClick={() => toggleEmployeeSort("net_pay")}>Net pay</button>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedEmployees.length ? sortedEmployees.map((employee) => (
                      <tr
                        key={employee.employee_id}
                        className={Number(filters.employeeId) === Number(employee.employee_id) ? "table-primary" : ""}
                      >
                        <td>
                          <button
                            type="button"
                            className="btn btn-link p-0 fw-semibold text-start"
                            disabled={loading}
                            onClick={() => {
                              setSelectedEmployeeName(employee.employee_name);
                              applyFilters({ employeeId: employee.employee_id });
                            }}
                          >
                            {employee.employee_name}
                          </button>
                        </td>
                        <td className="text-nowrap">{employee.emp_code || "—"}</td>
                        <td>{employee.entity_name || "—"}</td>
                        <td>{employee.location_name || "—"}</td>
                        <td className="text-end">{employee.payroll_count ?? 0}</td>
                        <td className="text-end text-nowrap">{money(employee.total_earnings)}</td>
                        <td className="text-end text-nowrap">{money(employee.total_deductions)}</td>
                        <td className="text-end text-nowrap">{money(employee.tds_total)}</td>
                        <td className="text-end text-nowrap">{money(employee.advance_total)}</td>
                        <td className="text-end text-nowrap">{money(employee.variable_total)}</td>
                        <td className="text-end text-nowrap fw-semibold">{money(employee.net_pay)}</td>
                      </tr>
                    )) : (
                      <tr><td colSpan="11" className="text-center text-muted py-4">No employee summary records.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </SectionCard>

          <SectionCard>
            <div className="card-body">
              <div className="d-flex flex-wrap justify-content-between gap-2 align-items-center mb-3">
                <div>
                  <h2 className="h5 mb-1">Payroll history</h2>
                  <div className="small text-muted">Saved snapshot values, including historical payroll versions.</div>
                </div>
                <label className="d-flex align-items-center gap-2 small text-muted">
                  Rows
                  <select
                    className="form-select form-select-sm"
                    aria-label="Rows per page"
                    value={filters.perPage}
                    disabled={loading}
                    onChange={(event) => applyFilters({ perPage: Number(event.target.value) })}
                  >
                    {[10, 25, 50, 100].map((size) => <option value={size} key={size}>{size}</option>)}
                  </select>
                </label>
              </div>
              <div className="table-responsive">
                <table className="table table-bordered table-hover table-sm align-middle mb-0" style={{ minWidth: "1800px" }}>
                  <thead className="table-light">
                    <tr>
                      <th className="text-nowrap p-2" style={{ minWidth: "110px" }}><button className="btn btn-link btn-sm p-0 text-reset text-decoration-none" type="button" onClick={() => toggleRecordSort("payroll_period")}>Payroll month</button></th>
                      <th className="text-nowrap p-2" style={{ minWidth: "150px" }}>Employee</th>
                      <th className="text-nowrap p-2">Code</th>
                      <th className="text-nowrap p-2" style={{ minWidth: "180px" }}>Entity</th>
                      <th className="text-nowrap p-2" style={{ minWidth: "110px" }}>Branch</th>
                      <th className="text-end text-nowrap p-2">Paid days</th>
                      <th className="text-end text-nowrap p-2">LOP days</th>
                      <th className="text-end text-nowrap p-2">Earnings</th>
                      <th className="text-end text-nowrap p-2">Salary deductions</th>
                      <th className="text-end text-nowrap p-2">TDS</th>
                      <th className="text-end text-nowrap p-2">Advance</th>
                      <th className="text-end text-nowrap p-2">Variable earnings</th>
                      <th className="text-end text-nowrap p-2">Variable deductions</th>
                      <th className="text-end text-nowrap p-2">Variable total</th>
                      <th className="text-end text-nowrap p-2">Total deductions</th>
                      <th className="text-end text-nowrap p-2"><button className="btn btn-link btn-sm p-0 text-reset text-decoration-none" type="button" onClick={() => toggleRecordSort("net_pay")}>Net pay</button></th>
                      <th className="text-nowrap p-2" style={{ minWidth: "145px" }}>Lock time</th>
                      <th className="text-nowrap p-2" style={{ minWidth: "175px" }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedRecords.length ? sortedRecords.map((record) => (
                      <tr key={`${record.snapshot_id}-${record.payslip_id}`}>
                        <td className="text-nowrap">{periodLabel(record.payroll_period)}</td>
                        <td className="text-nowrap fw-semibold">{record.employee_name || "—"}</td>
                        <td className="text-nowrap">{record.emp_code || "—"}</td>
                        <td>{record.entity_name || "—"}</td>
                        <td>{record.location_name || "—"}</td>
                        <td className="text-end">{record.paid_days ?? "—"}</td>
                        <td className="text-end">{record.lop_days ?? "—"}</td>
                        <td className="text-end text-nowrap">{money(record.total_earnings)}</td>
                        <td className="text-end text-nowrap">{money(record.salary_deductions)}</td>
                        <td className="text-end text-nowrap">{money(record.tds_total)}</td>
                        <td className="text-end text-nowrap">{money(record.advance_total)}</td>
                        <td className="text-end text-nowrap">{money(record.variable_earnings)}</td>
                        <td className="text-end text-nowrap">{money(record.variable_deductions)}</td>
                        <td className="text-end text-nowrap">{money(record.variable_total)}</td>
                        <td className="text-end text-nowrap">{money(record.total_deductions)}</td>
                        <td className="text-end text-nowrap fw-semibold">{money(record.net_pay)}</td>
                        <td className="text-nowrap">{formatDisplayDateTime(record.locked_at)}</td>
                        <td>
                          <div className="d-flex gap-1">
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-primary"
                              disabled={loading || downloadingId !== null}
                              onClick={() => onViewDetails({
                                payslip_id: record.payslip_id,
                                employee_code: record.emp_code,
                                employee_name: record.employee_name,
                              })}
                            >
                              View Details
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-secondary"
                              disabled={loading || downloadingId !== null}
                              onClick={() => onDownload(record)}
                            >
                              {downloadingId === record.payslip_id ? "PDF…" : "PDF"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    )) : (
                      <tr><td colSpan="18" className="text-center text-muted py-4">No payroll history records.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-3">
                <div className="small text-muted">
                  {recordTotal
                    ? `Showing ${(recordPage - 1) * filters.perPage + 1}–${Math.min(recordPage * filters.perPage, recordTotal)} of ${recordTotal}`
                    : "0 records"}
                </div>
                <div className="btn-group" role="group" aria-label="Payroll history pagination">
                  <button type="button" className="btn btn-sm btn-outline-secondary" disabled={loading || recordPage <= 1} onClick={() => applyFilters({ page: recordPage - 1 })}>Previous</button>
                  <button type="button" className="btn btn-sm btn-outline-secondary" disabled>{recordPage} / {totalPages}</button>
                  <button type="button" className="btn btn-sm btn-outline-secondary" disabled={loading || recordPage >= totalPages} onClick={() => applyFilters({ page: recordPage + 1 })}>Next</button>
                </div>
              </div>
            </div>
          </SectionCard>
        </>
      ) : error ? (
        <div className="alert alert-light border text-center py-5">
          <h2 className="h5">Payroll analytics unavailable</h2>
          <div className="text-muted">Your current filters have been preserved.</div>
        </div>
      ) : null}
    </section>
  );
};

export default PayrollAnalytics;
