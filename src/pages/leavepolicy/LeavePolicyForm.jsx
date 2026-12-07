import { useEffect, useState } from "react";

const LeavePolicyForm = ({ data, add, close, editMode, leaveTypeOptions = [], isLoading = false, isSubmitting = false }) => {
  const [formData, setFormData] = useState({
    leave_type_id: "",
    annual_quota: "",
    year: "",
    carry_forward: false,
  });

  useEffect(() => {
    setFormData({
      id: data?.id,
      leave_type_id: data?.leave_type_id ?? "",
      annual_quota: data?.annual_quota ?? "",
      year: data?.year ?? "",
      carry_forward: Boolean(data?.carry_forward),
    });
  }, [data]);

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const isFormDirty = () => {
    if (!editMode) {
      return String(formData.leave_type_id || "") !== "" || String(formData.annual_quota || "") !== "" || String(formData.year || "") !== "" || formData.carry_forward !== false;
    }

    return String(formData.leave_type_id || "") !== String(data?.leave_type_id || "") || String(formData.annual_quota || "") !== String(data?.annual_quota || "") || String(formData.year || "") !== String(data?.year || "") || String(formData.carry_forward) !== String(Boolean(data?.carry_forward));
  };

  const handleClose = () => {
    if (isFormDirty()) {
      const confirmClose = window.confirm("You filled some details. If you close now, the entered details will not be saved. Do you want to close?");
      if (!confirmClose) {
        return;
      }
    }

    close();
  };

  useEffect(() => {
    const handleEscKey = (event) => {
      if (event.key === "Escape") {
        handleClose();
      }
    };

    document.addEventListener("keydown", handleEscKey);
    return () => document.removeEventListener("keydown", handleEscKey);
  }, [formData, editMode, data]);

  const handleSubmit = (event) => {
    event.preventDefault();
    add(formData);
  };

  return (
    <div
      className="modal d-block"
      tabIndex="-1"
      onClick={(event) => event.target === event.currentTarget && handleClose()}
      style={{
        position: "fixed",
        top: 0,
        left: "150px",
        right: 0,
        bottom: 0,
        background: "rgba(0,0,0,0.5)",
        zIndex: 1050,
        overflowY: "auto",
      }}
    >
      <div className="modal-dialog" style={{ width: "600px", margin: "150px auto 30px auto" }}>
        <div className="modal-content" style={{ borderRadius: "8px", overflow: "hidden" }}>
          <form onSubmit={handleSubmit}>
            <div className="modal-header">
              <h5 className="modal-title">{editMode ? "Edit Leave Policy" : "Create Leave Policy"}</h5>
              <button type="button" className="btn-close" onClick={handleClose} />
            </div>

            <div className="modal-body" style={{ maxHeight: "calc(100vh - 180px)", overflowY: "auto", padding: "24px" }}>
              {isLoading ? (
                <div className="text-center py-3 text-muted">Loading leave type options...</div>
              ) : leaveTypeOptions.length === 0 ? (
                <div className="alert alert-warning mb-3">No leave types are available. Create a leave type first.</div>
              ) : (
                <div className="mb-3">
                  <label className="form-label">Leave Type</label>
                  <select
                    name="leave_type_id"
                    value={formData.leave_type_id ?? ""}
                    onChange={handleChange}
                    className="form-select"
                    required
                  >
                    <option value="">Select Leave Type</option>
                    {leaveTypeOptions.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.leave_type_name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="mb-3">
                <label className="form-label">Annual Quota</label>
                <input
                  type="number"
                  name="annual_quota"
                  value={formData.annual_quota || ""}
                  onChange={handleChange}
                  className="form-control"
                  min="0"
                  required
                />
              </div>

              <div className="mb-3">
                <label className="form-label">Year</label>
                <input
                  type="number"
                  name="year"
                  value={formData.year || ""}
                  onChange={handleChange}
                  className="form-control"
                  min="2000"
                  required
                />
              </div>

              <div className="form-check mt-3">
                <input
                  className="form-check-input"
                  type="checkbox"
                  name="carry_forward"
                  checked={Boolean(formData.carry_forward)}
                  onChange={handleChange}
                  id="carry-forward-checkbox"
                />
                <label className="form-check-label" htmlFor="carry-forward-checkbox">
                  Carry Forward
                </label>
              </div>
            </div>

            <div className="modal-footer">
              <button type="submit" className="btn btn-success" disabled={isSubmitting || isLoading || leaveTypeOptions.length === 0}>
                {isSubmitting ? "Saving..." : "Save"}
              </button>
              <button type="button" className="btn btn-secondary" onClick={handleClose}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default LeavePolicyForm;


