import { useCallback, useContext, useEffect, useState } from "react";
import { Box, Checkbox, MenuItem, Select, Tab, Tabs } from "@mui/material";
import "bootstrap/dist/css/bootstrap.min.css";
import { toast } from "react-hot-toast";
import Header from "../../components/Header";
import { getEntityCombo } from "../../services/admin/entityService";
import { addItems, changeLocks, downloadWorkbook, getItemHistory, importWorkbook, listComponents, listItems, removeItem, saveItem } from "../../services/hr/variableComponentsService";
import ComponentSettings from "./ComponentSettings";
import EmployeePicker from "./EmployeePicker";
import AuditHistory from "./AuditHistory";
import { errorMessage, formatDecimal, formatPeriod, Modal, monthPeriod, triggerDownload } from "./shared";
import { AppContext } from "../../context/AppContext";

const currentMonth = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};
const amountPattern = /^\d{1,10}(?:\.\d{1,2})?$/;
const limit = 50;
const payslipLockedMessage = "Unlock the employee payslip for this payroll month before changing variable components.";

export default function VariableComponents() {
  const [tab, setTab] = useState(0);
  const [components, setComponents] = useState([]);
  const [componentId, setComponentId] = useState("");
  const [componentError, setComponentError] = useState("");
  const [entities, setEntities] = useState([]);
  const loadComponents = useCallback(async () => {
    try {
      const response = await listComponents();
      if (!Array.isArray(response.data)) throw new Error("Unable to verify the component list. Please retry.");
      setComponents(response.data);
      setComponentError("");
      return response.data;
    } catch (error) {
      setComponentError(errorMessage(error));
      throw error;
    }
  }, []);

  useEffect(() => {
    loadComponents().catch((error) => toast.error(errorMessage(error)));
    getEntityCombo().then((response) => {
      const data = response.data?.entities || response.data?.data || response.data;
      setEntities(Array.isArray(data) ? data : []);
    }).catch((error) => toast.error(errorMessage(error)));
  }, [loadComponents]);

  return <Box m="20px">
    <Header title="Variable Components" subtitle="Manage monthly employee earnings and deductions" />
    <div className="container-fluid mt-4 p-3 bg-white rounded shadow-sm text-dark">
      <Tabs value={tab} onChange={(_, value) => setTab(value)} variant="scrollable" scrollButtons="auto" aria-label="Variable component sections"
        sx={{ borderBottom: 1, borderColor: "divider", mb: 3, "& .MuiTab-root": { color: "#495057", fontWeight: 600, textTransform: "none", minWidth: 0, px: 2, whiteSpace: "normal", lineHeight: 1.2 }, "& .MuiTab-root.Mui-selected": { color: "#212529" }, "& .MuiTabs-indicator": { backgroundColor: "#0d6efd" } }}>
        <Tab label={<span style={{ fontSize: "1rem" }}>Monthly Workspace</span>} /><Tab label={<span style={{ fontSize: "1rem" }}>Employee History & Reports</span>} /><Tab label={<span style={{ fontSize: "1rem" }}>Components & Settings</span>} />
      </Tabs>
      {componentError && <div className="alert alert-danger" role="alert">{componentError} <button className="btn btn-sm btn-outline-danger ms-2" onClick={() => loadComponents().catch((error) => toast.error(errorMessage(error)))}>Retry loading components</button></div>}
      {tab === 0 && <Workspace components={components} entities={entities} componentId={componentId} setComponentId={setComponentId} />}
      {tab === 1 && <Workspace components={components} entities={entities} componentId={componentId} setComponentId={setComponentId} history />}
      {tab === 2 && <ComponentSettings components={components} selected={componentId} setSelected={setComponentId} reload={loadComponents} />}
    </div>
  </Box>;
}

function Workspace({ components, entities, componentId, setComponentId, history = false }) {
  const { can } = useContext(AppContext);
  const [month, setMonth] = useState(currentMonth);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [entityIds, setEntityIds] = useState([]);
  const [search, setSearch] = useState("");
  const [employee, setEmployee] = useState(null);
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [selected, setSelected] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState("");
  const [employees, setEmployees] = useState([]);
  const [sourceMonths, setSourceMonths] = useState([]);
  const [unlockReason, setUnlockReason] = useState("");
  const [file, setFile] = useState(null);
  const [details, setDetails] = useState(null);
  const [resultMessage, setResultMessage] = useState("");
  const [errors, setErrors] = useState(null);
  const [target, setTarget] = useState(null);
  const component = components.find((item) => String(item.id) === componentId);
  const isArrears = ["ARR", "ARREARS"].includes(String(component?.code || "").toUpperCase());
  const period = monthPeriod(month);
  const filters = {
    ...(componentId ? { component_id: componentId } : {}),
    ...(!history && month ? { payroll_period: period } : {}),
    ...(history && from ? { from_period: monthPeriod(from) } : {}),
    ...(history && to ? { to_period: monthPeriod(to) } : {}),
    ...(status ? { status } : {}),
    ...(entityIds.length ? { entity_ids: entityIds.join(",") } : {}),
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(history && employee ? { employee_id: employee.id } : {}),
  };
  const filterKey = JSON.stringify(filters);
  const refresh = () => setReloadKey((value) => value + 1);

  useEffect(() => { setPage(1); setSelected([]); }, [filterKey]);
  useEffect(() => {
    let current = true;
    if (!history && (!componentId || !month)) {
      setRows([]); setTotal(0); setLoading(false);
      return () => { current = false; };
    }
    setLoading(true);
    setLoadError("");
    listItems({ ...JSON.parse(filterKey), page, limit }).then((response) => {
      if (!current) return;
      setRows(response.data || []);
      setTotal(Number(response.total) || 0);
      setDrafts(Object.fromEntries((response.data || []).map((row) => [row.id, row.amount == null ? "" : String(row.amount)])));
      setSelected([]);
    }).catch((error) => {
      if (current) { setRows([]); setTotal(0); setLoadError(errorMessage(error)); }
    }).finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [componentId, month, history, filterKey, page, reloadKey]);

  const run = async (action, options = {}) => {
    if (busy) return;
    setBusy(true);
    setErrors(null);
    try {
      const result = await action();
      if (options.download) triggerDownload(result);
      else if (options.result) { setDetails(result.data); setResultMessage(result.message || ""); }
      else {
        if (result.message) toast.success(result.message);
        setModal("");
      }
      if (options.refresh) refresh();
      return result;
    } catch (error) {
      const data = error.response?.data;
      setErrors({ message: errorMessage(error), rowErrors: data?.row_errors || [], stale: error.response?.status === 409 && options.import });
      if (!modal) toast.error(errorMessage(error));
      if (error.response?.status === 409 && options.refreshConflict) refresh();
    } finally { setBusy(false); }
  };

  const addEntries = () => {
    if (!employees.length) { setErrors({ message: "Select at least one employee.", rowErrors: [] }); return; }
    if (!sourceMonths.length || sourceMonths.some((source) => !/^\d{4}-(0[1-9]|1[0-2])$/.test(source))) { setErrors({ message: "Select at least one valid source month and complete every source month.", rowErrors: [] }); return; }
    if (new Set(sourceMonths).size !== sourceMonths.length) { setErrors({ message: "Select each source month only once.", rowErrors: [] }); return; }
    if (isArrears && sourceMonths.some((source) => source > month)) { setErrors({ message: "An arrear source month cannot be after its payroll month.", rowErrors: [] }); return; }
    if (employees.length * sourceMonths.length > 5000) { setErrors({ message: "A request may contain at most 5,000 entries.", rowErrors: [] }); return; }
    const entries = employees.flatMap((emp) => sourceMonths.map((source) => ({ employee_id: emp.id, source_period: monthPeriod(source) })));
    run(() => addItems({ component_id: component.id, payroll_period: period, entries }), { result: true, refresh: true, refreshConflict: true });
  };
  const lock = (action, all = false) => {
    if (action === "unlock" && !unlockReason.trim()) { setErrors({ message: "An unlock reason is required.", rowErrors: [] }); return; }
    run(() => changeLocks({ action, component_id: component.id, payroll_period: period, ...(!all ? { item_ids: selected } : {}), ...(action === "unlock" ? { reason: unlockReason.trim() } : {}) }), { result: true, refresh: true });
  };
  const save = (row) => {
    if (row.payslip_locked === true) { toast.error(payslipLockedMessage); return; }
    if (!amountPattern.test(drafts[row.id] || "")) { toast.error("Amount must be non-negative with up to 10 integer digits and 2 decimals."); return; }
    run(() => saveItem({ item_id: row.id, version: row.version, amount: drafts[row.id] }), { refresh: true, refreshConflict: true });
  };
  const openModal = (name, row = null) => {
    setErrors(null); setDetails(null); setResultMessage(""); setTarget(row); setModal(name);
    setEmployees([]); setSourceMonths([month]); setUnlockReason(""); setFile(null);
    if (name === "audit") run(() => getItemHistory(row.id), { result: true });
  };
  const download = (type) => run(() => downloadWorkbook(type === "template"
    ? { type, component_id: componentId, payroll_period: period }
    : { type, ...filters }), { download: true });
  const upload = () => {
    if (!file || !/\.xlsx$/i.test(file.name) || file.size > 10 * 1024 * 1024) { setErrors({ message: "Select an .xlsx file up to 10 MB.", rowErrors: [] }); return; }
    run(() => importWorkbook(componentId, period, file), { result: true, refresh: true, import: true, refreshConflict: true });
  };
  const openSelected = rows.filter((row) => selected.includes(row.id) && row.status === "OPEN" && row.payslip_locked !== true);
  const lockedSelected = rows.filter((row) => selected.includes(row.id) && row.status === "LOCKED" && row.payslip_locked !== true);

  return <>
    <div className="row g-3 mb-3 align-items-start">
      <div className="col-md-3"><label className="form-label" htmlFor={history ? "report-component" : "workspace-component"}>Component</label><select id={history ? "report-component" : "workspace-component"} className="form-select" value={componentId} onChange={(e) => setComponentId(e.target.value)}><option value="">{history ? "All components" : "Select component"}</option>{components.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.code}){Number(item.active) !== 1 ? " - Inactive" : ""}</option>)}</select></div>
      {history ? <><div className="col-md-3"><label className="form-label" htmlFor="from-month">From payroll month</label><input id="from-month" type="month" className="form-control" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} /></div><div className="col-md-3"><label className="form-label" htmlFor="to-month">To payroll month</label><input id="to-month" type="month" className="form-control" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} /></div></> : <div className="col-md-3"><label className="form-label" htmlFor="payroll-month">Payroll month</label><input id="payroll-month" type="month" className="form-control" value={month} onChange={(e) => setMonth(e.target.value)} /></div>}
      <div className="col-md-3"><label className="form-label" htmlFor="entry-status">Status</label><select id="entry-status" className="form-select" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option><option value="OPEN">Open</option><option value="LOCKED">Locked</option></select></div>
      <div className="col-md-3"><label className="form-label" htmlFor="entry-search">Employee code or name</label><input id="entry-search" className="form-control" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
      <div className="col-md-3">
        <label id="entity-filter-label" className="form-label">Entities</label>
        <Select
          multiple
          displayEmpty
          fullWidth
          size="small"
          labelId="entity-filter-label"
          value={entityIds}
          onChange={(event) => {
            const values = event.target.value;
            setEntityIds(values.includes("") ? [] : values);
          }}
          renderValue={(values) => values.length ? entities.filter((entity) => values.includes(String(entity.id))).map((entity) => entity.entity_name).join(", ") : "All entities"}
          MenuProps={{ PaperProps: { sx: { maxHeight: 300, backgroundColor: "#fff", color: "#212529", "& .MuiMenuItem-root": { fontSize: "0.875rem" }, "& .MuiCheckbox-root": { color: "#6c757d", "&.Mui-checked": { color: "#0d6efd" } } } } }}
          sx={{ height: 38, backgroundColor: "#fff", color: "#212529", fontSize: "1rem", "& .MuiOutlinedInput-notchedOutline": { borderColor: "#dee2e6" }, "& .MuiSelect-icon": { color: "#495057" } }}
        >
          <MenuItem value=""><Checkbox checked={!entityIds.length} size="small" />All entities</MenuItem>
          {entities.map((entity) => <MenuItem key={entity.id} value={String(entity.id)}><Checkbox checked={entityIds.includes(String(entity.id))} size="small" />{entity.entity_name}</MenuItem>)}
        </Select>
      </div>
      {history && <div className="col-md-4"><EmployeePicker selected={employee} onChange={setEmployee} floatingResults /></div>}
    </div>
    <div className="d-flex flex-wrap gap-2 mb-3">
      {!history && <>
        {can("variable_component.prepare") && <button className="btn btn-primary" disabled={!component || Number(component.active) !== 1 || !period || busy || loading} onClick={() => openModal("add")}>Add employees</button>}
        {can("variable_component.prepare") && <button className="btn btn-outline-primary" disabled={!component || !period || busy || loading} onClick={() => openModal("template")}>Excel template</button>}
        {can("variable_component.prepare") && <button className="btn btn-outline-primary" disabled={!component || !period || busy || loading} onClick={() => openModal("import")}>Import Excel</button>}
        {can("variable_component.lock") && <button className="btn btn-success" disabled={!openSelected.length || openSelected.length !== selected.length || busy || loading} onClick={() => openModal("lock")}>Lock selected</button>}
        {can("variable_component.lock") && <button className="btn btn-outline-success" disabled={!component || !period || busy || loading} onClick={() => openModal("lockAll")}>Lock all valid</button>}
        {can("variable_component.lock") && <button className="btn btn-outline-warning" disabled={!lockedSelected.length || lockedSelected.length !== selected.length || busy || loading} onClick={() => openModal("unlock")}>Unlock selected</button>}
      </>}
      <button className="btn btn-outline-secondary" disabled={busy || (!history && (!component || !period)) || (!!from && !!to && from > to)} onClick={() => download("report")}>Export filtered report</button>
      <button className="btn btn-outline-secondary" disabled={busy || loading || (!history && (!component || !period))} onClick={refresh}>Refresh entries</button>
    </div>
    {history && <p className="text-muted">Date filters use payroll months. Open totals in reports are previews and are separate from locked totals.</p>}
    {loadError && <div className="alert alert-danger" role="alert">{loadError} <button className="btn btn-sm btn-outline-danger ms-2" onClick={refresh}>Retry loading entries</button></div>}
    {loading ? <p>Loading entries…</p> : <div className="table-responsive"><table className="table table-bordered table-hover align-middle">
      <thead className="table-light"><tr>{!history && <th>Select</th>}<th>Employee</th><th>Entity</th><th>Component</th><th>Payroll month</th><th>Source month</th><th>Amount</th><th>PF</th><th>ESI</th><th>Status</th><th>Actions</th></tr></thead>
      <tbody>{rows.map((row) => <tr key={row.id}>
        {!history && <td><input type="checkbox" aria-label={`Select entry ${row.id}`} checked={selected.includes(row.id)} onChange={(e) => setSelected(e.target.checked ? [...selected, row.id] : selected.filter((id) => id !== row.id))} /></td>}
        <td>{row.employee_name} <small>({row.emp_code})</small></td><td>{row.entity_name}</td><td>{row.component_name}</td><td>{formatPeriod(row.payroll_period)}</td><td>{formatPeriod(row.source_period)}</td>
        <td>{!history && row.status === "OPEN" && can("variable_component.prepare") ? <div className="d-flex gap-1"><input aria-label={`Amount for entry ${row.id}`} className="form-control form-control-sm" style={{ minWidth: 100 }} inputMode="decimal" value={drafts[row.id] ?? ""} disabled={busy || row.payslip_locked === true} onChange={(e) => setDrafts({ ...drafts, [row.id]: e.target.value })} /><button className="btn btn-sm btn-outline-primary" disabled={busy || row.payslip_locked === true} onClick={() => save(row)}>Save</button></div> : row.amount ?? "—"}{row.payslip_locked === true && <small className="d-block text-danger mt-1">{payslipLockedMessage}</small>}</td>
        <td>{formatDecimal(row.displayed_pf_amount)}{row.status === "OPEN" && <small className="d-block text-muted">Preview</small>}</td><td>{formatDecimal(row.displayed_esi_amount)}{row.status === "OPEN" && <small className="d-block text-muted">Preview</small>}</td><td><span className={`badge ${row.status === "LOCKED" ? "bg-success" : "bg-warning text-dark"}`}>{row.status}</span></td>
        <td><div className="d-flex gap-1"><button className="btn btn-sm btn-outline-secondary" onClick={() => openModal("audit", row)}>Audit</button>{can("variable_component.prepare") && !history && row.status === "OPEN" && <button className="btn btn-sm btn-outline-danger" disabled={busy || row.payslip_locked === true} onClick={() => openModal("remove", row)}>Remove</button>}</div></td>
      </tr>)}
      {!rows.length && <tr><td colSpan={history ? 10 : 11} className="text-center">{!history && !component ? "Select a component and payroll month." : "No entries found."}</td></tr>}</tbody>
    </table></div>}
    <div className="d-flex align-items-center gap-2"><button className="btn btn-sm btn-outline-secondary" disabled={page <= 1 || loading} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page} · {total} entries</span><button className="btn btn-sm btn-outline-secondary" disabled={page * limit >= total || loading} onClick={() => setPage(page + 1)}>Next</button></div>
    {modal && <Modal title={{ add: "Add employees", template: "Excel template", import: "Import workbook", lock: "Lock selected entries", lockAll: "Lock all valid entries", unlock: "Unlock entries", remove: "Remove entry", audit: "Entry audit history" }[modal]} onClose={() => !busy && setModal("")} size={modal === "audit" ? "modal-lg" : ""}>
      <div className="modal-body">
        {errors && <div className="alert alert-danger" role="alert"><div>{errors.message}</div>{errors.stale && <div>Download and fill a fresh template.</div>}{errors.rowErrors.map((err, index) => <div key={index}>{err.row ? `Row ${err.row}` : `Entry ${err.item_id}`}: {err.error}</div>)}</div>}
        {modal === "add" && !details && <><EmployeePicker selected={employees} onChange={setEmployees} multiple />
          <fieldset className="mt-3">
            <legend className="form-label fs-6">Source months</legend>
            {sourceMonths.map((value, index) => <div className="d-flex gap-2 mb-2" key={index}>
              <input aria-label={`Source month ${index + 1}`} type="month" max={isArrears ? month : undefined} className="form-control" value={value} onChange={(e) => setSourceMonths(sourceMonths.map((item, i) => i === index ? e.target.value : item))} />
              <button type="button" className="btn btn-outline-danger" aria-label={`Remove source month ${index + 1}`} onClick={() => setSourceMonths(sourceMonths.filter((_, i) => i !== index))}>Remove</button>
            </div>)}
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setSourceMonths([...sourceMonths, ""])}>Add source month</button>
          </fieldset>
          <p className="text-muted mt-2">An entry will be added for each selected employee and source month. Source months on existing entries cannot be changed.</p></>}
        {modal === "template" && <><p>The template includes all open entries for this component and payroll month, regardless of filters or pagination (maximum 5,000 entries).</p><ul><li>Select employees and source months first.</li><li>Enter an amount in every row, including explicit zero.</li><li>Do not alter identity fields, template ID or headers, or use formulas.</li><li>Templates expire after seven days. Download a fresh template after adding, editing, removing or locking entries.</li></ul></>}
        {modal === "import" && !details && <><p>Upload the completed template. Invalid rows prevent the import, while validated rows protected by a locked payslip are skipped.</p><label htmlFor="variable-workbook" className="form-label">Excel workbook (.xlsx, max 10 MB)</label><input id="variable-workbook" type="file" accept=".xlsx" className="form-control" onChange={(e) => setFile(e.target.files[0] || null)} /></>}
        {modal === "lock" && !details && <p>Lock {selected.length} selected open entries? Invalid entries and entries protected by a locked payslip will remain open.</p>}
        {modal === "lockAll" && !details && <p>Lock all valid open entries for this component and payroll month, including entries outside the current filters and page? Invalid entries will remain open.</p>}
        {modal === "unlock" && !details && <><p>Unlock {selected.length} selected entries? Settings for this month remain frozen.</p><label htmlFor="unlock-reason" className="form-label">Reason</label><textarea id="unlock-reason" className="form-control" value={unlockReason} onChange={(e) => setUnlockReason(e.target.value)} required /></>}
        {modal === "remove" && <p>Remove the open entry for {target?.employee_name} ({formatPeriod(target?.source_period)})?</p>}
        {resultMessage && <p>{resultMessage}</p>}
        {details && modal === "add" && <ul>{details.map((item, i) => <li key={i} className={item.result === "SKIPPED" ? "text-danger" : ""}>{item.item_id ? `Entry ${item.item_id}` : `Employee ${item.employee_id || "unknown"} (${formatPeriod(item.source_period)})`}: {item.result === "EXISTS" ? "Already exists" : item.result === "REACTIVATE" ? "Reactivated" : item.result === "CREATE" ? "Created" : item.result === "SKIPPED" ? `Skipped — ${item.error}` : item.result}</li>)}</ul>}
        {details && modal === "import" && <><p>Rows: {details.row_count} · Imported: {details.imported_count} · Skipped: {details.skipped_count ?? (details.skipped || []).length}</p>{(details.skipped || []).map((item, i) => <div className="text-danger" key={i}>{item.item_id ? `Entry ${item.item_id}` : `Employee ${item.employee_id || "unknown"}`}: {item.error}</div>)}</>}
        {details && ["lock", "lockAll", "unlock"].includes(modal) && <><p>{details.locked_count != null ? `Locked: ${details.locked_count}` : `Unlocked: ${details.unlocked_count}`}</p>{details.totals && <p>Amount: {details.totals.amount} · PF: {formatDecimal(details.totals.pf)} · ESI: {formatDecimal(details.totals.esi)}</p>}{(details.skipped || []).map((item, i) => <div className="text-danger" key={i}>{item.item_id ? `Entry ${item.item_id}` : `Employee ${item.employee_id || "unknown"}`}: {item.error}</div>)}{(details.warnings || []).map((warning, i) => <div className="text-warning" key={i}>{typeof warning === "string" ? warning : JSON.stringify(warning)}</div>)}</>}
        {modal === "audit" && (details ? details.length ? <AuditHistory entries={details} item={target} entities={entities} /> : <p>No audit history found.</p> : busy ? <p>Loading history…</p> : null)}
      </div>
      <div className="modal-footer"><button className="btn btn-secondary" disabled={busy} onClick={() => setModal("")}>{details || modal === "audit" ? "Close" : "Cancel"}</button>
        {!details && modal === "add" && <button className="btn btn-primary" disabled={busy} onClick={addEntries}>Add entries</button>}
        {modal === "template" && <button className="btn btn-primary" disabled={busy} onClick={() => download("template")}>Download template</button>}
        {modal === "import" && !details && <button className="btn btn-primary" disabled={busy} onClick={upload}>Import</button>}
        {!details && modal === "lock" && <button className="btn btn-success" disabled={busy} onClick={() => lock("lock")}>Lock</button>}
        {!details && modal === "lockAll" && <button className="btn btn-success" disabled={busy} onClick={() => lock("lock", true)}>Lock all valid</button>}
        {!details && modal === "unlock" && <button className="btn btn-warning" disabled={busy} onClick={() => lock("unlock")}>Unlock</button>}
        {modal === "remove" && <button className="btn btn-danger" disabled={busy || target?.payslip_locked === true} onClick={() => run(() => removeItem({ item_id: target.id, version: target.version }), { refresh: true, refreshConflict: true })}>Remove</button>}
      </div>
    </Modal>}
  </>;
}
