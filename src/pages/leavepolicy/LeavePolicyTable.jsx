import { Box } from "@mui/material";
import Header from "../../components/Header";

function LeavePolicyTable({
  leavePolicies,
  editLeavePolicy,
  searchTerm,
  onSearch,
  selectedYear,
  onYearChange,
  loading,
  canManage,
}) {
  const filteredPolicies = (leavePolicies || []).filter((item) => {
    const text = `${item.leave_type || ""} ${item.year || ""} ${item.annual_quota || ""}`.toLowerCase();
    return text.includes((searchTerm || "").toLowerCase());
  });

  const yearOptions = Array.from(
    new Set((leavePolicies || []).map((policy) => Number(policy.year)).filter((year) => Number.isFinite(year)))
  ).sort((a, b) => b - a);

  return (
    <Box m="20px">
      <Header title="Leave Policy" subtitle="Leave Management / Leave Policy" />

      <div className="container mt-4 p-3 bg-white rounded shadow-sm">
        <div className="d-flex align-items-center justify-content-between flex-wrap mb-3 gap-2">
          <div className="position-relative me-3 mb-2" style={{ flex: 1, minWidth: "250px" }}>
            <input
              type="text"
              placeholder="Search policies..."
              value={searchTerm}
              onChange={(event) => onSearch(event.target.value)}
              className="form-control"
            />
          </div>

          <div className="d-flex align-items-center gap-2 mb-2">
            <label className="form-label mb-0 text-dark fw-semibold">Year</label>
            <select
              className="form-select"
              style={{ width: "160px" }}
              value={selectedYear}
              onChange={(event) => onYearChange(event.target.value)}
            >
              <option value="">All Years</option>
              {yearOptions.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="text-center py-4 text-muted">Loading leave policies...</div>
        ) : filteredPolicies.length === 0 ? (
          <div className="text-center py-4 text-muted">No leave policies found for this selection.</div>
        ) : (
          <div className="table-responsive">
            <table className="table table-bordered table-hover align-middle">
              <thead className="table-dark">
                <tr>
                  <th>Sr No</th>
                  <th>Leave Type</th>
                  <th>Annual Quota</th>
                  <th>Year</th>
                  <th>Carry Forward</th>
                  <th style={{ width: "140px" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredPolicies.map((item, index) => (
                  <tr key={item.id}>
                    <td>{index + 1}</td>
                    <td>{item.leave_type}</td>
                    <td>{item.annual_quota}</td>
                    <td>{item.year}</td>
                    <td>{normalizeCarryForward(item.carry_forward) ? "Yes" : "No"}</td>
                    <td>
                      <div className="d-flex justify-content-end">
                        {canManage && <button className="btn btn-sm btn-primary" onClick={() => editLeavePolicy(item)}>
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

const normalizeCarryForward = (value) => {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value === 1;
  return String(value).toLowerCase() === "true";
};

export default LeavePolicyTable;