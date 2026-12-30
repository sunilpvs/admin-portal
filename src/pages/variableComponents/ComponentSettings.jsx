import { useContext, useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import { listSettings, updateComponent } from "../../services/hr/variableComponentsService";
import ComponentForm from "./ComponentForm";
import { errorMessage, formatDecimal, formatPeriod, Modal } from "./shared";
import { formatDisplayDateTime } from "../../utils/dateFormat";
import { AppContext } from "../../context/AppContext";

export default function ComponentSettings({ components, selected, setSelected, reload }) {
  const { can } = useContext(AppContext);
  const [versions, setVersions] = useState([]);
  const [loadedFor, setLoadedFor] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState("");
  const [name, setName] = useState("");
  const [active, setActive] = useState(true);
  const component = components.find((item) => String(item.id) === selected);

  useEffect(() => {
    let current = true;
    if (!selected) {
      setVersions([]);
      setLoadedFor(null);
      setLoadError("");
      return () => { current = false; };
    }
    setLoading(true);
    setLoadedFor(null);
    setLoadError("");
    setVersions([]);
    listSettings(selected).then((response) => {
      if (!Array.isArray(response.data)) throw new Error("Unable to verify settings history. Please retry.");
      if (current) { setVersions(response.data); setLoadedFor(selected); }
    }).catch((error) => {
      if (current) { setVersions([]); setLoadError(errorMessage(error)); }
    }).finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [selected, revision]);

  const open = (type) => {
    setModal(type);
    setName(type === "edit" ? component.name : "");
    setActive(type === "edit" ? Number(component.active) === 1 : true);
  };

  const submitEdit = async (event) => {
    event.preventDefault();
    if (busy) return;
    if (!name.trim()) { toast.error("Name is required."); return; }
    setBusy(true);
    try {
      const response = await updateComponent({ component_id: component.id, name: name.trim(), active });
      toast.success(response.message);
      setModal("");
      reload().catch((error) => toast.error(errorMessage(error)));
    } catch (error) {
      toast.error(errorMessage(error));
    } finally { setBusy(false); }
  };

  return <>
    <div className="d-flex flex-wrap gap-2 align-items-end mb-3">
      <div><label htmlFor="settings-component" className="form-label">Component</label>
        <select id="settings-component" className="form-select" value={selected} onChange={(e) => setSelected(e.target.value)}>
          <option value="">Select component</option>{components.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.code}){Number(item.active) !== 1 ? " - Inactive" : ""}</option>)}
        </select>
      </div>
      {can("variable_component.definition.manage") && <button className="btn btn-primary" onClick={() => open("create")}>Create component</button>}
      {can("variable_component.definition.manage") && <button className="btn btn-outline-primary" disabled={!component} onClick={() => open("edit")}>Edit component</button>}
      {can("variable_component.settings.manage") && <button className="btn btn-outline-primary" disabled={!component || loading || !!loadError || loadedFor !== selected} onClick={() => open("settings")}>Add settings version</button>}
    </div>
    <p className="text-muted">Settings are versioned and cannot be changed for a frozen component month. Arrears must be created and configured intentionally.</p>
    <p className="text-muted">PF and ESI values are rounded to two decimal places for display; saved values retain their full precision.</p>
    {loadError && <div className="alert alert-danger" role="alert">{loadError} <button className="btn btn-sm btn-outline-danger ms-2" onClick={() => setRevision((value) => value + 1)}>Retry loading settings</button></div>}
    {loading ? <p>Loading settings…</p> : <div className="table-responsive"><table className="table table-bordered table-hover">
      <thead className="table-light"><tr><th>Effective month</th><th>PF</th><th>ESI</th><th>Reason</th><th>Created</th></tr></thead>
      <tbody>{versions.map((v) => <tr key={v.id}><td>{formatPeriod(v.effective_from_period)}</td><td title={v.pf_value == null ? undefined : `Exact value: ${v.pf_value}`}>{Number(v.pf_enabled) === 1 ? `${v.pf_mode}: ${formatDecimal(v.pf_value)}` : "Disabled"}</td><td title={v.esi_value == null ? undefined : `Exact value: ${v.esi_value}`}>{Number(v.esi_enabled) === 1 ? `${v.esi_mode}: ${formatDecimal(v.esi_value)}` : "Disabled"}</td><td>{v.change_reason}</td><td>{formatDisplayDateTime(v.created_at)}</td></tr>)}
        {!versions.length && <tr><td colSpan="5" className="text-center">No settings versions found.</td></tr>}</tbody>
    </table></div>}
    {(modal === "create" || modal === "settings") && <ComponentForm
      component={modal === "settings" ? component : null}
      initialVersion={modal === "create" || versions.length === 0}
      initialArrears={modal === "settings" && ["ARR", "ARREARS"].includes(component?.code) && component.kind === "EARNING" && versions.length === 0}
      reload={reload}
      onClose={(id) => { setModal(""); if (id != null) setSelected(String(id)); setRevision((value) => value + 1); }}
      onComplete={(id) => { setModal(""); setSelected(String(id)); setRevision((value) => value + 1); reload().catch((error) => toast.error(errorMessage(error))); }}
    />}
    {modal === "edit" && <Modal title="Edit component" onClose={() => !busy && setModal("")}>
      <form onSubmit={submitEdit}><div className="modal-body">
        <label className="form-label" htmlFor="component-name">Name</label><input id="component-name" className="form-control mb-3" value={name} onChange={(e) => setName(e.target.value)} maxLength={150} required />
        <div className="form-check"><input id="component-active" type="checkbox" className="form-check-input" checked={active} onChange={(e) => setActive(e.target.checked)} /><label className="form-check-label" htmlFor="component-active">Active</label></div>
      </div><div className="modal-footer"><button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setModal("")}>Cancel</button><button type="submit" className="btn btn-primary" disabled={busy}>Save</button></div></form>
    </Modal>}
  </>;
}
