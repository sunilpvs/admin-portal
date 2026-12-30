import PropTypes from "prop-types";
import { Box } from "@mui/material";
import Header from "../../components/Header";
import { formatDisplayDate, formatDateReferences } from "../../utils/dateFormat";
import "./DirectoryTable.css";

const display = (value) => formatDateReferences(value) || "—";

function ContactTable({
  contacts,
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
        title="Contacts"
        subtitle="Read-only contact directory / Super User contacts are excluded"
      />
      <section className="directory-table-card mt-4" aria-label="Contact directory">
        <div className="directory-table-toolbar">
          <div className="directory-table-search">
            <label className="directory-table-label" htmlFor="contact-search">Search</label>
            <input
              id="contact-search"
              type="search"
              className="form-control"
              placeholder="Name, email or mobile"
              value={searchTerm}
              onChange={(event) => onSearch(event.target.value)}
            />
          </div>
          <div>
            <label className="directory-table-label" htmlFor="contact-type">Contact type</label>
            <select
              id="contact-type"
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
            <label className="directory-table-label" htmlFor="contact-limit">Rows per page</label>
            <select
              id="contact-limit"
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
          <strong>{total}</strong> contacts
          {(searchTerm || contactType) && <span className="directory-filter-badge">Filtered</span>}
        </div>

        <div className="directory-table-scroll" aria-busy={loading}>
          <table className="table directory-table directory-table--contacts align-middle mb-0">
            <thead>
              <tr>
                <th>Name</th>
                <th>Gender</th>
                <th>Work Email</th>
                <th>Personal Email</th>
                <th>Mobile</th>
                <th>DOB</th>
                <th>Contact Type</th>
                <th>Status</th>
                <th>Entity</th>
                <th>Department</th>
                <th>Designation</th>
                <th>Location</th>
                <th>Joining Date</th>
                <th>Exit Date</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="14" className="directory-table-empty">
                    <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
                    Loading contacts...
                  </td>
                </tr>
              ) : contacts.length === 0 ? (
                <tr><td colSpan="14" className="directory-table-empty">No contacts match your filters.</td></tr>
              ) : (
                contacts.map((contact, index) => {
                  const fullName = `${contact.first_name || ""} ${contact.last_name || ""}`.trim();
                  const location = [contact.city, contact.state, contact.country, contact.pin]
                    .filter(Boolean)
                    .join(", ");

                  return (
                    <tr key={`${contact.email}-${index}`}>
                      <td className="directory-table-primary" title={fullName}>{display(fullName)}</td>
                      <td title={contact.gender || undefined}>{display(contact.gender)}</td>
                      <td title={contact.email || undefined}>{display(contact.email)}</td>
                      <td title={contact.personal_email || undefined}>{display(contact.personal_email)}</td>
                      <td>{display(contact.mobile)}</td>
                      <td>{formatDisplayDate(contact.dob)}</td>
                      <td title={contact.contact_type || undefined}>{display(contact.contact_type)}</td>
                      <td><span className={`directory-status directory-status--${String(contact.status).toLowerCase()}`}>{display(contact.status)}</span></td>
                      <td title={contact.entity || undefined}>{display(contact.entity)}</td>
                      <td title={contact.department || undefined}>{display(contact.department)}</td>
                      <td title={contact.designation || undefined}>{display(contact.designation)}</td>
                      <td title={location || undefined}>{location || "—"}</td>
                      <td>{formatDisplayDate(contact.join_date)}</td>
                      <td>{formatDisplayDate(contact.exit_date)}</td>
                    </tr>
                  );
                })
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

ContactTable.propTypes = {
  contacts: PropTypes.array.isRequired,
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

export default ContactTable;
