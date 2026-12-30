import PropTypes from "prop-types";
import { Box } from "@mui/material";
import Header from "../../components/Header";
import { formatDateReferences } from "../../utils/dateFormat";
import "../contact/DirectoryTable.css";

const display = (value) => formatDateReferences(value) || "—";

function UserTable({
  users,
  contactTypes,
  contactType,
  onContactTypeChange,
  currentPage,
  itemsPerPage,
  total,
  loading,
  onPageChange,
  onLimitChange,
  onSearch,
  searchTerm,
}) {
  const totalPages = Math.max(1, Math.ceil(total / itemsPerPage));
  const firstItem = total === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1;
  const lastItem = Math.min(currentPage * itemsPerPage, total);

  return (
    <Box m="20px">
      <Header
        title="Users"
        subtitle="Read-only user directory / Super User accounts are excluded"
      />
      <section className="directory-table-card mt-4" aria-label="User directory">
        <div className="directory-table-toolbar">
          <div className="directory-table-search">
            <label className="directory-table-label" htmlFor="user-search">Search</label>
            <input
              id="user-search"
              type="search"
              className="form-control"
              placeholder="Name, username, email or mobile"
              value={searchTerm}
              onChange={(event) => onSearch(event.target.value)}
            />
          </div>
          <div>
            <label className="directory-table-label" htmlFor="user-contact-type">Contact type</label>
            <select
              id="user-contact-type"
              className="form-select"
              value={contactType}
              onChange={(event) => onContactTypeChange(event.target.value)}
            >
              <option value="">All contact types</option>
              {contactTypes.map((type) => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="directory-table-label" htmlFor="user-limit">Rows per page</label>
            <select
              id="user-limit"
              className="form-select"
              value={itemsPerPage}
              onChange={(event) => onLimitChange(Number(event.target.value))}
            >
              {[10, 20, 50, 100].map((limit) => (
                <option key={limit} value={limit}>{limit}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="directory-table-summary">
          <strong>{total}</strong> users
          {(searchTerm || contactType) && <span className="directory-filter-badge">Filtered</span>}
        </div>

        <div className="directory-table-scroll" aria-busy={loading}>
          <table className="table directory-table directory-table--users align-middle mb-0">
            <thead>
              <tr>
                <th>Contact</th>
                <th>Username</th>
                <th>Email</th>
                <th>Mobile</th>
                <th>Contact Type</th>
                <th>Entity</th>
                <th>Status</th>
                <th>Modules</th>
                <th>Roles</th>
                <th>Manager</th>
                <th>Manager Email</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="11" className="directory-table-empty">
                    <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
                    Loading users...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr><td colSpan="11" className="directory-table-empty">No users match your filters.</td></tr>
              ) : (
                users.map((user, index) => (
                  <tr key={`${user.email}-${index}`}>
                    <td className="directory-table-primary" title={user.contact_name || undefined}>{display(user.contact_name)}</td>
                    <td title={user.username || undefined}>{display(user.username)}</td>
                    <td title={user.email || undefined}>{display(user.email)}</td>
                    <td>{display(user.mobile)}</td>
                    <td title={user.contact_type || undefined}>{display(user.contact_type)}</td>
                    <td title={user.entity || undefined}>{display(user.entity)}</td>
                    <td><span className={`directory-status directory-status--${String(user.status).toLowerCase()}`}>{display(user.status)}</span></td>
                    <td title={user.modules || undefined}>{display(user.modules)}</td>
                    <td title={user.roles || undefined}>{display(user.roles)}</td>
                    <td title={user.manager || undefined}>{display(user.manager)}</td>
                    <td title={user.manager_email || undefined}>{display(user.manager_email)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="directory-table-footer">
          <span>Showing {firstItem}–{lastItem} of {total}</span>
          <div className="directory-table-pagination">
            <button
              type="button"
              className="btn btn-outline-secondary btn-sm"
              disabled={currentPage <= 1 || loading}
              onClick={() => onPageChange(currentPage - 1)}
            >
              Previous
            </button>
            <span>Page {currentPage} of {totalPages}</span>
            <button
              type="button"
              className="btn btn-outline-secondary btn-sm"
              disabled={currentPage >= totalPages || loading}
              onClick={() => onPageChange(currentPage + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </Box>
  );
}

UserTable.propTypes = {
  users: PropTypes.array.isRequired,
  contactTypes: PropTypes.array.isRequired,
  contactType: PropTypes.string.isRequired,
  onContactTypeChange: PropTypes.func.isRequired,
  currentPage: PropTypes.number.isRequired,
  itemsPerPage: PropTypes.number.isRequired,
  total: PropTypes.number.isRequired,
  loading: PropTypes.bool.isRequired,
  onPageChange: PropTypes.func.isRequired,
  onLimitChange: PropTypes.func.isRequired,
  onSearch: PropTypes.func.isRequired,
  searchTerm: PropTypes.string.isRequired,
};

export default UserTable;
