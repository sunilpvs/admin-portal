import { useEffect, useState } from "react";
import PropTypes from "prop-types";
import { toast } from "react-hot-toast";

const toNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : NaN;
};

const formatCurrency = (value) => {
  if (!Number.isFinite(value)) return "—";
  return `₹${value.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

const parseDateParts = (value) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || "");
  if (!match) return null;
  return { year: Number(match[1]), month: Number(match[2]) };
};

const nextMonthDate = (value) => {
  const parts = parseDateParts(value);
  const date = parts ? new Date(parts.year, parts.month, 1) : new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-01`;
};

const SalaryForm = ({ activeSalary, onSubmit, close }) => {
  const canAdjust = activeSalary?.revision_type === "INCREMENT";
  const [revisionType, setRevisionType] = useState("INCREMENT");
  const [increment, setIncrement] = useState("");
  const [gross, setGross] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState(
    nextMonthDate(activeSalary?.effective_from)
  );
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setRevisionType("INCREMENT");
    setIncrement("");
    setGross("");
    setNotes("");
    setEffectiveFrom(nextMonthDate(activeSalary?.effective_from));
  }, [activeSalary]);

  const currentGross = toNumber(activeSalary?.gross);
  const incrementValue = toNumber(increment);
  const expectedGross =
    revisionType === "INCREMENT" && Number.isFinite(currentGross) && Number.isFinite(incrementValue)
      ? currentGross + incrementValue
      : null;

  const validate = () => {
    if (!activeSalary) return "An active salary is required to create a revision.";
    if (revisionType === "ADJUSTMENT" && !canAdjust) {
      return "Adjustments can only be created for an active INCREMENT salary.";
    }
    if (!effectiveFrom || !/^\d{4}-\d{2}-01$/.test(effectiveFrom)) {
      return "Effective-from date must be the first day of a month.";
    }
    if (revisionType === "INCREMENT" && (!Number.isFinite(incrementValue) || incrementValue <= 0)) {
      return "Increment must be greater than zero.";
    }
    if (revisionType === "ADJUSTMENT" && (!Number.isFinite(toNumber(gross)) || toNumber(gross) <= 0)) {
      return "Replacement gross must be greater than zero.";
    }
    if (revisionType === "ADJUSTMENT" && !notes.trim()) {
      return "Notes are required for an adjustment.";
    }
    return null;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const validationError = validate();
    if (validationError) {
      toast.error(validationError);
      return;
    }

    const payload = {
      employee_id: Number(activeSalary.employee_id),
      gross: revisionType === "INCREMENT" ? expectedGross : toNumber(gross),
      increment: revisionType === "INCREMENT" ? incrementValue : 0,
      effective_from: effectiveFrom,
      revision_type: revisionType,
      notes: revisionType === "ADJUSTMENT" ? notes.trim() : null,
    };

    setSubmitting(true);
    try {
      await onSubmit(payload);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal d-block" tabIndex="-1" style={{ background: "rgba(0,0,0,0.5)" }}>
      <div className="modal-dialog modal-dialog-centered">
        <div className="modal-content">
          <form onSubmit={handleSubmit}>
            <div className="modal-header bg-light">
              <h5 className="modal-title fw-semibold">Create Salary Revision</h5>
              <button type="button" className="btn-close" onClick={close} disabled={submitting} />
            </div>

            <div className="modal-body">
              <div className="mb-3">
                <label className="form-label">Employee</label>
                <input
                  type="text"
                  className="form-control"
                  value={`${activeSalary?.emp_code || "—"} - ${activeSalary?.employee_name || "—"}`}
                  disabled
                />
              </div>

              <div className="mb-3">
                <label className="form-label">Current Gross</label>
                <input type="text" className="form-control" value={formatCurrency(currentGross)} disabled />
              </div>

              <div className="mb-3">
                <label className="form-label">Revision Type</label>
                <select
                  className="form-select"
                  value={revisionType}
                  onChange={(event) => setRevisionType(event.target.value)}
                >
                  <option value="INCREMENT">INCREMENT</option>
                  {canAdjust && <option value="ADJUSTMENT">ADJUSTMENT</option>}
                </select>
              </div>

              {revisionType === "INCREMENT" ? (
                <>
                  <div className="mb-3">
                    <label className="form-label">Increment</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      className="form-control"
                      value={increment}
                      onChange={(event) => setIncrement(event.target.value)}
                      required
                    />
                  </div>
                  <div className="mb-3">
                    <label className="form-label">Expected Gross</label>
                    <input
                      type="text"
                      className="form-control"
                      value={expectedGross === null ? "" : formatCurrency(expectedGross)}
                      disabled
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="mb-3">
                    <label className="form-label">Replacement Gross</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      className="form-control"
                      value={gross}
                      onChange={(event) => setGross(event.target.value)}
                      required
                    />
                  </div>
                  <div className="mb-3">
                    <label className="form-label">Notes</label>
                    <textarea
                      className="form-control"
                      rows="3"
                      value={notes}
                      onChange={(event) => setNotes(event.target.value)}
                      required
                    />
                  </div>
                </>
              )}

              <div className="mb-3">
                <label className="form-label">Effective From</label>
                <input
                  type="date"
                  className="form-control"
                  value={effectiveFrom}
                  onChange={(event) => setEffectiveFrom(event.target.value)}
                  required
                />
                <div className="form-text">Must be the first day of a month.</div>
              </div>
            </div>

            <div className="modal-footer bg-light">
              <button type="button" className="btn btn-secondary" onClick={close} disabled={submitting}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? "Saving..." : "Create Revision"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

SalaryForm.propTypes = {
  activeSalary: PropTypes.object.isRequired,
  onSubmit: PropTypes.func.isRequired,
  close: PropTypes.func.isRequired,
};

export default SalaryForm;
