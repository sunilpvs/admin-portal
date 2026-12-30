import { formatDecimal, formatPeriod } from "./shared";
import { formatDisplayDateTime } from "../../utils/dateFormat";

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
  ["source", "Entry method"],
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

const actorName = (entry) => entry.acted_by || (entry.acted_by_id != null ? `User ${entry.acted_by_id}` : "—");

export default function AuditHistory({ entries, item, entities }) {
  return <>
    <div className="mb-3">
      <strong>{item.employee_name} ({item.emp_code})</strong>
      <div className="text-muted">{item.component_name} · Payroll: {formatPeriod(item.payroll_period)} · Source: {formatPeriod(item.source_period)}</div>
    </div>
    <div className="table-responsive">
      <table className="table table-bordered table-hover align-middle mb-0">
        <thead className="table-light"><tr><th>Action</th><th>Change</th><th>Actor</th><th>Date / time</th><th>Reason</th></tr></thead>
        <tbody>{entries.map((entry) => {
          const before = parseValues(entry.before_values);
          const after = parseValues(entry.after_values);
          const changes = fields.filter(([key]) => {
            const hasBefore = before.values && Object.prototype.hasOwnProperty.call(before.values, key);
            const hasAfter = after.values && Object.prototype.hasOwnProperty.call(after.values, key);
            if (!before.values) return hasAfter && after.values[key] != null;
            if (!after.values) return hasBefore && before.values[key] != null;
            return hasBefore && hasAfter && String(before.values[key] ?? "") !== String(after.values[key] ?? "");
          });
          const changeText = before.invalid || after.invalid
            ? "Change details are unavailable."
            : changes.length
              ? changes.map(([key, label]) => {
                const previous = displayValue(key, before.values?.[key], entities);
                const next = displayValue(key, after.values?.[key], entities);
                if (before.values?.[key] == null || before.values?.[key] === "") return `${label}: ${next}`;
                if (after.values?.[key] == null || after.values?.[key] === "") return `${label}: ${previous}`;
                return `${label}: ${previous} → ${next}`;
              })
              : "No displayable field changes.";
          return <tr key={entry.id}>
            <td>{actions[entry.action] || String(entry.action || "Entry updated").replace(/_/g, " ")}</td>
            <td>{changeText.map ? changeText.map((line) => <div key={line}>{line}</div>) : changeText}</td>
            <td>{actorName(entry)}</td>
            <td>{formatDisplayDateTime(entry.acted_at)}</td>
            <td style={{ overflowWrap: "anywhere" }}>{entry.reason?.trim() || "—"}</td>
          </tr>;
        })}</tbody>
      </table>
    </div>
  </>;
}
