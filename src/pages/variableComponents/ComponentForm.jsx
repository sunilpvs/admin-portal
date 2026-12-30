import { useRef, useState } from "react";
import { toast } from "react-hot-toast";
import { createComponent, createSettings, listSettings } from "../../services/hr/variableComponentsService";
import { errorMessage, formatPeriod, Modal, monthPeriod } from "./shared";

const blankRule = { enabled: false, mode: "PERCENTAGE", value: "" };
const ruleValid = (rule) => !rule.enabled || (
  (rule.mode === "PERCENTAGE" ? /^\d{1,3}(?:\.\d{1,4})?$/ : /^\d+(?:\.\d{1,2})?$/).test(rule.value) &&
  (rule.mode !== "PERCENTAGE" || Number(rule.value) <= 100)
);
const rulePayload = (rule) => rule.enabled
  ? { enabled: true, mode: rule.mode, value: rule.value }
  : { enabled: false };
const isUncertain = (error) => !error?.response || !error.response.status || error.response.status >= 500 || [408, 429].includes(error.response.status);

export default function ComponentForm({ component, reload, onClose, onComplete, initialVersion, initialArrears = false }) {
  const creating = !component;
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [kind, setKind] = useState(component?.kind || "EARNING");
  const [month, setMonth] = useState("");
  const [reason, setReason] = useState("");
  const [isInitialVersion, setIsInitialVersion] = useState(initialVersion);
  const [pf, setPf] = useState(initialArrears ? { enabled: true, mode: "PERCENTAGE", value: "12" } : blankRule);
  const [esi, setEsi] = useState(initialArrears ? { enabled: true, mode: "PERCENTAGE", value: "0.75" } : blankRule);
  const [created, setCreated] = useState(component || null);
  const [componentMessage, setComponentMessage] = useState("");
  const [phase, setPhase] = useState("form");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [componentChecked, setComponentChecked] = useState(false);
  const [matchingComponent, setMatchingComponent] = useState(null);
  const [componentPreexisting, setComponentPreexisting] = useState(false);
  const [settingsHistory, setSettingsHistory] = useState(null);
  const [confirmed, setConfirmed] = useState(false);
  const inFlight = useRef(false);
  const uncertain = phase === "component-uncertain" || phase === "settings-uncertain";
  const existingMonth = settingsHistory?.some((version) => version.effective_from_period === monthPeriod(month));

  const begin = () => {
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(true);
    return true;
  };
  const end = () => { inFlight.current = false; setBusy(false); };

  const checkComponents = async () => {
    setComponentChecked(false);
    try {
      const list = await reload();
      setMatchingComponent(list.find((item) => String(item.code).toUpperCase() === code.toUpperCase()) || null);
      setComponentChecked(true);
    } catch (err) {
      setError((previous) => [previous, `Unable to refresh components: ${errorMessage(err)}`].filter(Boolean).join(" "));
    }
  };

  const checkSettings = async (item) => {
    setSettingsHistory(null);
    setConfirmed(false);
    try {
      const result = await listSettings(item.id);
      if (!Array.isArray(result.data)) throw new Error("Unable to verify settings history. Please retry.");
      setSettingsHistory(result.data);
      setIsInitialVersion(result.data.length === 0);
    } catch (err) {
      setError((previous) => [previous, `Unable to refresh settings history: ${errorMessage(err)}`].filter(Boolean).join(" "));
    }
  };

  const verifyComponents = async () => {
    if (!begin()) return;
    await checkComponents();
    end();
  };
  const verifySettings = async (item = created) => {
    if (!begin()) return;
    await checkSettings(item);
    end();
  };

  const submit = async (event) => {
    event.preventDefault();
    if (uncertain || !begin()) return;
    if (creating && !created && (!/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(code) || !name.trim())) {
      setError("Enter a valid code and name."); end(); return;
    }
    if (!month || (!isInitialVersion && !reason.trim()) || !ruleValid(pf) || !ruleValid(esi)) {
      setError(isInitialVersion ? "Enter an effective month and valid PF and ESI values." : "Enter an effective month, a reason and valid PF and ESI values."); end(); return;
    }
    setError("");
    let target = created;
    let createdMessage = componentMessage;
    if (creating && !target) {
      try {
        const list = await reload();
        const existing = list.find((item) => String(item.code).toUpperCase() === code.toUpperCase());
        if (existing) {
          setMatchingComponent(existing);
          setComponentChecked(true);
          setComponentPreexisting(true);
          setPhase("component-uncertain");
          end(); return;
        }
      } catch (err) {
        setError(`Unable to verify the component list before creation: ${errorMessage(err)}`);
        end(); return;
      }
      try {
        const result = await createComponent({ code, name: name.trim(), kind });
        if (result?.data?.id == null || String(result.data.id).trim() === "") {
          throw new Error("The component response did not include an ID.");
        }
        target = result.data;
        createdMessage = result.message || "";
        setCreated(target);
        setComponentMessage(createdMessage);
        reload().catch((err) => toast.error(errorMessage(err)));
      } catch (err) {
        setError(errorMessage(err));
        if (isUncertain(err) || err?.response?.status === 409) {
          setComponentPreexisting(false);
          setPhase("component-uncertain");
          await checkComponents();
        }
        end(); return;
      }
    }
    try {
      const result = await createSettings({
        component_id: target.id,
        effective_from_period: monthPeriod(month),
        ...(!isInitialVersion ? { change_reason: reason.trim() } : {}),
        pf: rulePayload(pf),
        esi: rulePayload(esi),
      });
      toast.success([createdMessage, result.message].filter(Boolean).join(" ") || "Component settings saved.");
      onComplete(target.id);
    } catch (err) {
      setError(errorMessage(err));
      if (isUncertain(err)) {
        setPhase("settings-uncertain");
        await checkSettings(target);
      } else {
        setPhase("settings-failed");
      }
    }
    end();
  };

  const ruleFields = (label, rule, setRule) => (
    <div className="col-md-6">
      <div className="form-check form-switch mb-2">
        <input id={`${label}-enabled`} className="form-check-input" type="checkbox" checked={rule.enabled} disabled={kind === "DEDUCTION"} onChange={(e) => setRule({ ...rule, enabled: e.target.checked })} />
        <label className="form-check-label" htmlFor={`${label}-enabled`}>{label} applicable</label>
      </div>
      {rule.enabled && <>
        <select aria-label={`${label} mode`} className="form-select mb-2" value={rule.mode} onChange={(e) => setRule({ ...rule, mode: e.target.value })}>
          <option value="PERCENTAGE">Percentage</option><option value="FIXED">Fixed amount</option>
        </select>
        <input aria-label={`${label} value`} className="form-control" inputMode="decimal" value={rule.value} onChange={(e) => setRule({ ...rule, value: e.target.value })} placeholder={rule.mode === "PERCENTAGE" ? "0–100, up to 4 decimals" : "Amount, up to 2 decimals"} />
      </>}
    </div>
  );

  const close = () => { if (!busy) onClose(created?.id); };
  return <Modal title={creating ? "Create component" : "Add settings version"} onClose={close}>
    <form onSubmit={submit}><div className="modal-body">
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      {creating && created && <div className="alert alert-warning">The component exists. {phase === "settings-failed" ? `The ${isInitialVersion ? "initial " : ""}settings were not saved.` : "Verify the settings before retrying."} Do not create the component again.</div>}
      {phase === "component-uncertain" && <div className="alert alert-warning">
        {componentPreexisting ? "A component with this code already exists. Review it instead of creating another." : "The component creation result is unknown. Review the refreshed component list before retrying."}
        {componentChecked && (matchingComponent
          ? <div>Found: {matchingComponent.name} ({matchingComponent.code}) — {matchingComponent.kind}. Review its settings before continuing.</div>
          : <div>No component with code {code} was found. Verify this before retrying creation.</div>)}
        <button type="button" className="btn btn-sm btn-outline-secondary mt-2" disabled={busy} onClick={verifyComponents}>Refresh component list</button>
        {componentChecked && matchingComponent && matchingComponent.kind !== kind && <div>The existing component has a different kind. Review it before continuing.</div>}
        {componentChecked && matchingComponent && <button type="button" className="btn btn-sm btn-outline-primary mt-2 ms-2" disabled={busy || matchingComponent.kind !== kind} onClick={() => {
          setCreated(matchingComponent);
          setKind(matchingComponent.kind);
          setPhase("settings-uncertain");
          verifySettings(matchingComponent);
        }}>Review this component's settings</button>}
        {componentChecked && !matchingComponent && <button type="button" className="btn btn-sm btn-outline-primary mt-2 ms-2" disabled={busy} onClick={() => { setPhase("form"); setError(""); }}>Retry component creation</button>}
      </div>}
      {phase === "settings-uncertain" && <div className="alert alert-warning">
        The settings result is unknown or conflicts with an existing version. Review the settings history before retrying.
        <button type="button" className="btn btn-sm btn-outline-secondary d-block my-2" disabled={busy} onClick={() => verifySettings()}>Refresh settings history</button>
        {settingsHistory && <>
          {settingsHistory.length ? <ul>{settingsHistory.map((version) => <li key={version.id}>
            {formatPeriod(version.effective_from_period)} — {version.change_reason || "No reason provided"}; PF: {Number(version.pf_enabled) === 1 ? `${version.pf_mode} ${version.pf_value}` : "Disabled"}; ESI: {Number(version.esi_enabled) === 1 ? `${version.esi_mode} ${version.esi_value}` : "Disabled"}
          </li>)}</ul> : <div>No settings versions found.</div>}
          {existingMonth ? <div>A version exists for {formatPeriod(month)}. Verify it in the settings history; do not retry this month.</div> :
            <div className="form-check mt-2"><input id="verify-settings" type="checkbox" className="form-check-input" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} /><label className="form-check-label" htmlFor="verify-settings">I checked that the requested settings were not saved.</label></div>}
        </>}
      </div>}
      <fieldset disabled={busy || uncertain}>
        {creating && <>
          <label className="form-label" htmlFor="component-code">Code</label><input id="component-code" className="form-control mb-3" value={code} onChange={(e) => setCode(e.target.value)} maxLength={64} required pattern="[A-Za-z][A-Za-z0-9_]*" disabled={!!created} />
          <label className="form-label" htmlFor="component-name">Name</label><input id="component-name" className="form-control mb-3" value={name} onChange={(e) => setName(e.target.value)} maxLength={150} required disabled={!!created} />
          <label className="form-label" htmlFor="component-kind">Kind</label><select id="component-kind" className="form-select mb-3" value={kind} disabled={!!created} onChange={(e) => {
            setKind(e.target.value);
            if (e.target.value === "DEDUCTION") { setPf(blankRule); setEsi(blankRule); }
          }}><option value="EARNING">Earning</option><option value="DEDUCTION">Deduction</option></select>
        </>}
        <label className="form-label" htmlFor="effective-month">Effective-from month</label><input id="effective-month" type="month" className="form-control mb-3" value={month} onChange={(e) => setMonth(e.target.value)} required />
        {!isInitialVersion && <><label className="form-label" htmlFor="settings-reason">Change reason</label><textarea id="settings-reason" className="form-control mb-3" maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} required /></>}
        {kind === "DEDUCTION" && <p className="text-muted">PF and ESI cannot be enabled for deductions.</p>}
        <div className="row">{ruleFields("PF", pf, setPf)}{ruleFields("ESI", esi, setEsi)}</div>
      </fieldset>
    </div><div className="modal-footer">
      <button type="button" className="btn btn-secondary" disabled={busy} onClick={close}>{uncertain ? "Close and review" : "Cancel"}</button>
      {phase === "settings-uncertain" && settingsHistory && !existingMonth && <button type="button" className="btn btn-primary" disabled={busy || !confirmed} onClick={() => { setPhase("settings-failed"); setError(""); }}>Continue to retry settings</button>}
      {!uncertain && <button type="submit" className="btn btn-primary" disabled={busy}>{phase === "settings-failed" ? "Retry settings only" : "Save"}</button>}
    </div></form>
  </Modal>;
}
