import { formatDecimal, formatPeriod } from "./shared";

const actions = {
  CREATE: "Entry added",
  EDIT: "Amount updated",
  REMOVE: "Entry removed",
  REACTIVATE: "Entry restored",
  IMPORT: "Amount imported",
  LOCK: "Entry locked",
  UNLOCK: "Entry unlocked",
};

const fields = [
  ["amount", "Amount"],
  ["status", "Status"],
  ["source_period", "Source month"],
  ["payroll_period", "Payroll month"],
  ["source", "Entry method"],
  ["pf_amount", "PF"],
  ["esi_amount", "ESI"],
  ["component_name_snapshot", "Component"],
  ["entity_id_snapshot", "Entity"],
];

const parseValues = (value) => {
  if (value == null) return { values: null, invalid: false };
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? { values: parsed, invalid: false }
      : { values: null, invalid: parsed !== null };
  } catch {
    return { values: null, invalid: true };
  }
};

const displayValue = (key, value, entities) => {
  if (value === null || value === undefined || value === "") return "—";
  if (["amount", "pf_amount", "esi_amount"].includes(key)) return formatDecimal(value);
  if (["source_period", "payroll_period"].includes(key)) return formatPeriod(value);
  if (key === "entity_id_snapshot") return entities.find((entity) => String(entity.id) === String(value))?.entity_name || `Entity #${value}`;
  if (key === "status") return { OPEN: "Open", LOCKED: "Locked", REMOVED: "Removed" }[value] || String(value);
  if (key === "source") return { MANUAL: "Manual", IMPORT: "Excel import" }[value] || String(value);
  return String(value);
};

const auditDate = (value) => {
  if (!value) return "Date unavailable";
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}:\d{2}(?::\d{2})?))?$/);
  if (!match || Number(match[2]) < 1 || Number(match[2]) > 12) return String(value);
  const month = new Date(2000, Number(match[2]) - 1, 1).toLocaleString("en-IN", { month: "long" });
  return `${match[3]} ${month} ${match[1]}${match[4] ? `, ${match[4]}` : ""}`;
};

export default function AuditHistory({ entries, item, entities }) {
  return <>
    <div className="mb-3">
      <strong>{item.employee_name} ({item.emp_code})</strong>
      <div>{item.component_name} · Payroll: {formatPeriod(item.payroll_period)} · Source: {formatPeriod(item.source_period)}</div>
    </div>
    {entries.map((entry) => {
      const before = parseValues(entry.before_values);
      const after = parseValues(entry.after_values);
      const changes = fields.filter(([key]) => {
        const hasBefore = before.values && Object.prototype.hasOwnProperty.call(before.values, key);
        const hasAfter = after.values && Object.prototype.hasOwnProperty.call(after.values, key);
        if (!before.values) return hasAfter && after.values[key] != null;
        if (!after.values) return hasBefore && before.values[key] != null;
        return hasBefore && hasAfter && String(before.values[key]) !== String(after.values[key]);
      });
      return <div className="border rounded p-3 mb-3" key={entry.id}>
        <div className="d-flex flex-wrap justify-content-between gap-2"><strong>{actions[entry.action] || String(entry.action || "Entry updated").replace(/_/g, " ")}</strong><span className="text-muted">{auditDate(entry.acted_at)}</span></div>
        {entry.acted_by != null && <div className="text-muted small">By user #{entry.acted_by}</div>}
        {entry.reason && <div className="mt-2"><strong>Reason:</strong> {entry.reason}</div>}
        {before.invalid || after.invalid ? <div className="text-danger mt-2">Change details are unavailable.</div> : changes.length > 0 ?
          <div className="table-responsive mt-2"><table className="table table-sm table-bordered mb-0">
            <thead className="table-light"><tr><th>Field</th><th>Before</th><th>After</th></tr></thead>
            <tbody>{changes.map(([key, label]) => <tr key={key}><th scope="row">{label}</th><td>{displayValue(key, before.values?.[key], entities)}</td><td>{displayValue(key, after.values?.[key], entities)}</td></tr>)}</tbody>
          </table></div> : <div className="text-muted mt-2">No displayable field changes.</div>}
      </div>;
    })}
  </>;
}
