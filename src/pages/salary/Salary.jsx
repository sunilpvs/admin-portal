import { useCallback, useContext, useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import { saveAs } from "file-saver";
import "bootstrap/dist/css/bootstrap.min.css";

import SalaryTable from "./SalaryTable";
import SalaryForm from "./SalaryForm";
import SalaryHistoryModal from "./SalaryHistoryModal";
import SalaryImportModal from "./SalaryImportModal";

import {
  createSalaryRevision,
  getActiveSalaries,
  getActiveSalaryForEmployee,
  getSalaryHistory,
  downloadIncrementTemplate,
} from "../../services/hr/salaryService";
import { AppContext } from "../../context/AppContext";

const getErrorMessage = (error, fallback) => {
  const data = error?.response?.data;
  if (data?.error || data?.message) return data.error || data.message;
  if (data?.errors) {
    return typeof data.errors === "string" ? data.errors : JSON.stringify(data.errors);
  }
  return fallback;
};

const Salary = () => {
  const { can } = useContext(AppContext);
  const [salaries, setSalaries] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [activeSalary, setActiveSalary] = useState(null);
  const [revisionLoading, setRevisionLoading] = useState(false);

  const [importOpen, setImportOpen] = useState(false);
  const [isDownloadingTemplate, setIsDownloadingTemplate] = useState(false);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyEmployee, setHistoryEmployee] = useState(null);
  const [historySalaries, setHistorySalaries] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const fetchSalaries = useCallback(
    async (pageOverride, limitOverride) => {
      const activePage = pageOverride ?? page;
      const activeLimit = limitOverride ?? limit;

      setLoading(true);
      try {
        const response = await getActiveSalaries(activePage, activeLimit);
        setSalaries(response.salaries || []);
        setTotal(response.total || 0);
      } catch (error) {
        console.error("Failed to fetch salaries:", error);
        toast.error(getErrorMessage(error, "Failed to load salary records"));
      } finally {
        setLoading(false);
      }
    },
    [page, limit]
  );

  useEffect(() => {
    fetchSalaries();
  }, [fetchSalaries]);

  const handleCreateRevision = async (salary) => {
    setRevisionLoading(true);
    try {
      const response = await getActiveSalaryForEmployee(salary.employee_id);
      const currentSalary = response?.salary || response?.salaries?.[0] || response;
      if (!currentSalary) {
        toast.error("No active salary exists for this employee.");
        return;
      }
      setActiveSalary(currentSalary);
      setFormOpen(true);
    } catch (error) {
      console.error("Failed to load active salary:", error);
      toast.error(getErrorMessage(error, "Failed to load the employee's active salary"));
    } finally {
      setRevisionLoading(false);
    }
  };

  const closeForm = () => {
    setFormOpen(false);
    setActiveSalary(null);
  };

  const handleFormSubmit = async (payload) => {
    try {
      const result = await createSalaryRevision(payload);
      toast.success(result.message || "Salary record created successfully");
      closeForm();
      setPage(1);
      await fetchSalaries(1, limit);
      if (historyOpen && historyEmployee) {
        const history = await getSalaryHistory(historyEmployee.employee_id);
        setHistorySalaries(history.salaries || []);
      }
    } catch (error) {
      console.error("Failed to save salary record:", error);
      const message = getErrorMessage(error, "Failed to save salary record");
      if (error?.response?.status === 409) {
        toast.error(message);
        return;
      }
      toast.error(message);
    }
  };

  const handleHistory = async (salary) => {
    setHistoryOpen(true);
    setHistoryEmployee(salary);
    setHistorySalaries([]);
    setHistoryLoading(true);

    try {
      const response = await getSalaryHistory(salary.employee_id);
      setHistorySalaries(response.salaries || []);
    } catch (error) {
      console.error("Failed to fetch salary history:", error);
      toast.error(getErrorMessage(error, "Failed to load salary history"));
      setHistoryOpen(false);
    } finally {
      setHistoryLoading(false);
    }
  };

  const closeHistory = () => {
    setHistoryOpen(false);
    setHistoryEmployee(null);
    setHistorySalaries([]);
  };

  const handlePageChange = (newPage) => setPage(newPage);
  const handleLimitChange = (newLimit) => {
    setLimit(newLimit);
    setPage(1);
  };
  const handleSearchChange = (newSearch) => setSearchTerm(newSearch);

  const handleDownloadTemplate = async () => {
    if (isDownloadingTemplate) return;

    setIsDownloadingTemplate(true);
    const toastId = toast.loading("Downloading template...");
    try {
      const { blob, filename, contentType } = await downloadIncrementTemplate();
      saveAs(
        new Blob([blob], {
          type:
            contentType ||
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
        filename
      );
      toast.success("Template downloaded successfully", { id: toastId });
    } catch (error) {
      console.error("Template download failed:", error);
      toast.error(getErrorMessage(error, "Failed to download template."), { id: toastId });
    } finally {
      setIsDownloadingTemplate(false);
    }
  };

  return (
    <div className="container-fluid mt-4">
      <div className="row justify-content-center">
        <div className="col-md-12">
          <div className="d-flex justify-content-end gap-2 mt-4 flex-wrap">
            {can("salary.prepare") && <><button className="btn btn-outline-success" onClick={() => setImportOpen(true)}>
              Import Increments
            </button>
            <button
              className="btn btn-outline-secondary"
              onClick={handleDownloadTemplate}
              disabled={isDownloadingTemplate}
            >
              {isDownloadingTemplate ? "Downloading..." : "Download Template"}
            </button></>}
          </div>

          <SalaryTable
            salaries={salaries}
            total={total}
            currentPage={page}
            itemsPerPage={limit}
            loading={loading}
            searchTerm={searchTerm}
            onPageChange={handlePageChange}
            onLimitChange={handleLimitChange}
            onSearch={handleSearchChange}
            onHistory={handleHistory}
            onCreateRevision={handleCreateRevision}
            revisionLoading={revisionLoading}
            canCreateRevision={can("salary.prepare")}
          />

          {formOpen && (
            <SalaryForm
              activeSalary={activeSalary}
              onSubmit={handleFormSubmit}
              close={closeForm}
            />
          )}

          {importOpen && (
            <SalaryImportModal
              close={() => setImportOpen(false)}
              onImportComplete={() => fetchSalaries(1, limit)}
            />
          )}

          {historyOpen && (
            <SalaryHistoryModal
              loading={historyLoading}
              employee={historyEmployee}
              salaries={historySalaries}
              close={closeHistory}
            />
          )}
        </div>
      </div>
    </div>
  );
};

export default Salary;
