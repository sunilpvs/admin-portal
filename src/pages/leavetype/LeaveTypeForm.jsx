import { useEffect, useState } from "react";

const LeaveTypeForm = ({ data, add, close, editMode, isSubmitting }) => {
  const [formData, setFormData] = useState({
    leave_type_name: "",
    description: "",
  });

  useEffect(() => {
    setFormData({
      id: data?.id,
      leave_type_name: data?.leave_type_name || "",
      description: data?.description || "",
    });
  }, [data]);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const isFormDirty = () => {
    if (!editMode) {
      return (formData.leave_type_name || "").trim() !== "" || (formData.description || "").trim() !== "";
    }

    return (formData.leave_type_name || "") !== (data?.leave_type_name || "") || (formData.description || "") !== (data?.description || "");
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
              <h5 className="modal-title">{editMode ? "Edit Leave Type" : "Create Leave Type"}</h5>
              <button type="button" className="btn-close" onClick={handleClose} />
            </div>

            <div className="modal-body" style={{ maxHeight: "calc(100vh - 180px)", overflowY: "auto", padding: "24px" }}>
              <div className="mb-3">
                <label className="form-label">Leave Type Name</label>
                <input
                  type="text"
                  name="leave_type_name"
                  value={formData.leave_type_name || ""}
                  onChange={handleChange}
                  className="form-control"
                  required
                />
              </div>

              <div className="mb-3">
                <label className="form-label">Description</label>
                <textarea
                  name="description"
                  rows="5"
                  value={formData.description || ""}
                  onChange={handleChange}
                  className="form-control"
                  required
                />
              </div>
            </div>

            <div className="modal-footer">
              <button type="submit" className="btn btn-success" disabled={isSubmitting}>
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

export default LeaveTypeForm;

