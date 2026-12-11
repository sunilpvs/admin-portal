import { useEffect, useState } from "react";
import { searchActiveEmployees } from "../../services/hr/employeeService";
import { errorMessage } from "./shared";

export default function EmployeePicker({ selected, onChange, multiple = false, entityId = "", floatingResults = false }) {
  const [search, setSearch] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let current = true;
    const query = search.trim();
    setResults([]);
    setError("");
    if (query.length < 2 || query.length > 100) { setLoading(false); return () => { current = false; }; }
    setLoading(true);
    const timer = setTimeout(() => {
      searchActiveEmployees(query, entityId).then((response) => {
        if (current) setResults(response.employees || []);
      }).catch((err) => {
        if (current) setError(errorMessage(err));
      }).finally(() => { if (current) setLoading(false); });
    }, 300);
    return () => { current = false; clearTimeout(timer); };
  }, [search, entityId]);

  const showResults = loading || error || results.length > 0 || (search.trim().length >= 2 && !loading);
  return <div>
    <label className="form-label">Search active employees</label>
    <div className="position-relative" onFocus={() => setOpen(true)} onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
      <input aria-label="Search active employees" className="form-control" value={search} maxLength={100} onChange={(e) => setSearch(e.target.value)} placeholder="Enter at least 2 characters" />
      {showResults && (!floatingResults || open) && <div
        className={floatingResults ? "position-absolute w-100 bg-white border rounded shadow-sm mt-1" : ""}
        style={floatingResults ? { zIndex: 10, maxHeight: 180, overflowY: "auto" } : undefined}
      >
        {loading && <div className={floatingResults ? "p-2" : ""}>Searching…</div>}
        {error && <div className={`text-danger${floatingResults ? " p-2" : ""}`} role="alert">{error}</div>}
        {results.length > 0 && <div className={`list-group${floatingResults ? " list-group-flush" : " mt-1"}`} style={floatingResults ? undefined : { maxHeight: 180, overflowY: "auto" }}>
          {results.map((employee) => <button type="button" className="list-group-item list-group-item-action" key={employee.id} onClick={() => {
            if (multiple) {
              if (!selected.some((item) => String(item.id) === String(employee.id))) onChange([...selected, employee]);
            } else onChange(employee);
            setSearch("");
            setOpen(false);
          }}>{employee.display_name} ({employee.emp_code}) — {employee.entity_name}</button>)}
        </div>}
        {search.trim().length >= 2 && !loading && !error && !results.length && <small className={`text-muted${floatingResults ? " d-block p-2" : ""}`}>No active employees found.</small>}
      </div>}
    </div>
    {(multiple ? selected.length > 0 : !!selected) && <div className="mt-2">{(multiple ? selected : [selected]).map((employee) =>
      <span className="badge bg-secondary me-1 mb-1" key={employee.id}>{employee.display_name} ({employee.emp_code}) <button type="button" aria-label={`Remove ${employee.emp_code}`} className="btn-close btn-close-white ms-1" style={{ fontSize: 8 }} onClick={() => onChange(multiple ? selected.filter((item) => String(item.id) !== String(employee.id)) : null)} /></span>
    )}</div>}
  </div>;
}
