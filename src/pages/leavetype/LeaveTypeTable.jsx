import { Box } from "@mui/material";
import Header from "../../components/Header";

function LeaveTypeTable({ leaveTypes, editLeaveType, searchTerm, onSearch, loading, canManage }) {
  const filteredLeaveTypes = (leaveTypes || []).filter((item) => {
    const text = `${item.leave_type_name || ""} ${item.description || ""}`.toLowerCase();
    return text.includes((searchTerm || "").toLowerCase());
  });

  return (
    <Box m="20px">
      <Header title="Leave Type" subtitle="Leave Management / Leave Type" />

      <div className="container mt-4 p-3 bg-white rounded shadow-sm">
        <div className="d-flex align-items-center justify-content-between flex-wrap mb-3">
          <div className="position-relative me-3 mb-2" style={{ flex: 1, minWidth: "250px" }}>
            <input
              type="text"
              placeholder="Search leave types..."
              value={searchTerm}
              onChange={(event) => onSearch(event.target.value)}
              className="form-control"
            />
          </div>
        </div>

        {loading ? (
          <div className="text-center py-4 text-muted">Loading leave types...</div>
        ) : filteredLeaveTypes.length === 0 ? (
          <div className="text-center py-4 text-muted">No leave types found.</div>
        ) : (
          <div className="table-responsive">
            <table className="table table-bordered table-hover align-middle">
              <thead className="table-dark">
                <tr>
                  <th>Sr No</th>
                  <th>Leave Type Name</th>
                  <th>Description</th>
                  <th style={{ width: "140px" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredLeaveTypes.map((item, index) => (
                  <tr key={item.id}>
                    <td>{index + 1}</td>
                    <td>{item.leave_type_name}</td>
                    <td>{item.description}</td>
                    <td>
                      <div className="d-flex justify-content-end">
                        {canManage && <button className="btn btn-sm btn-primary" onClick={() => editLeaveType(item)}>
                          Edit
                        </button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Box>
  );
}

export default LeaveTypeTable;