import { useCallback, useEffect, useState } from "react";
import { toast } from "react-hot-toast";

import SalaryComponentsTable from "./SalaryComponentsTable";
import SalaryComponentsHistoryModal from "./SalaryComponentsHistoryModal";
import SalaryComponentsAuditModal from "./SalaryComponentsAuditModal";
import {
  getActiveSalaryComponent,
  getSalaryComponentHistory,
  getSalaryComponents,
} from "../../services/hr/salaryComponentService";

const getErrorMessage = (error, fallback) => {
  const data = error?.response?.data;
  if (data?.error || data?.message) return data.error || data.message;
  if (data?.errors) {
    return typeof data.errors === "string" ? data.errors : JSON.stringify(data.errors);
  }
  return fallback;
};

const SalaryComponents = () => {
  const [components, setComponents] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(false);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyEmployee, setHistoryEmployee] = useState(null);
  const [historyComponents, setHistoryComponents] = useState([]);
  const [activeComponent, setActiveComponent] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [auditEmployee, setAuditEmployee] = useState(null);

  const fetchComponents = useCallback(
    async (pageOverride, limitOverride) => {
      const activePage = pageOverride ?? page;
      const activeLimit = limitOverride ?? limit;

      setLoading(true);
      try {
        const response = await getSalaryComponents(activePage, activeLimit);
        setComponents(response.salary_components || []);
        setTotal(response.total || 0);
      } catch (error) {
        console.error("Failed to fetch salary components:", error);
        toast.error(getErrorMessage(error, "Failed to load salary components"));
      } finally {
        setLoading(false);
      }
    },
    [page, limit]
  );

  useEffect(() => {
    fetchComponents();
  }, [fetchComponents]);

  const handleHistory = async (component) => {
    setHistoryOpen(true);
    setHistoryEmployee(component);
    setHistoryComponents([]);
    setActiveComponent(null);
    setHistoryLoading(true);

    try {
      const [historyResponse, activeResponse] = await Promise.all([
        getSalaryComponentHistory(component.employee_id),
        getActiveSalaryComponent(component.employee_id),
      ]);
      setHistoryComponents(historyResponse.salary_components || []);
      setActiveComponent(activeResponse);
    } catch (error) {
      console.error("Failed to fetch salary component history:", error);
      toast.error(getErrorMessage(error, "Failed to load salary component history"));
      setHistoryOpen(false);
    } finally {
      setHistoryLoading(false);
    }
  };

  const closeHistory = () => {
    setHistoryOpen(false);
    setHistoryEmployee(null);
    setHistoryComponents([]);
    setActiveComponent(null);
  };

  const closeAudit = () => setAuditEmployee(null);

  return (
    <div className="container-fluid mt-4">
      <div className="row justify-content-center">
        <div className="col-md-12">
          <div className="alert alert-info mt-4 mb-0" role="note">
            These salary components are used to calculate salaries and generate
            employee payslips based on attendance.
          </div>

          <SalaryComponentsTable
            components={components}
            total={total}
            currentPage={page}
            itemsPerPage={limit}
            loading={loading}
            searchTerm={searchTerm}
            onPageChange={setPage}
            onLimitChange={(newLimit) => {
              setLimit(newLimit);
              setPage(1);
            }}
            onSearch={setSearchTerm}
            onHistory={handleHistory}
            onAuditHistory={setAuditEmployee}
          />

          {historyOpen && (
            <SalaryComponentsHistoryModal
              loading={historyLoading}
              employee={historyEmployee}
              components={historyComponents}
              activeComponent={activeComponent}
              close={closeHistory}
            />
          )}

          {auditEmployee && (
            <SalaryComponentsAuditModal
              employee={auditEmployee}
              close={closeAudit}
            />
          )}
        </div>
      </div>
    </div>
  );
};

export default SalaryComponents;
