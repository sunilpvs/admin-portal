import { useCallback, useContext, useEffect, useRef, useState } from "react";

import EmployeeForm from "./EmployeeForm";
import EmployeeTable from "./EmployeeTable";
import EmployeeViewModal from "./EmployeeViewModal";
import EmployeeImportModal from "./EmployeeImportModal";

import "bootstrap/dist/css/bootstrap.min.css";
import { toast } from "react-hot-toast";


import { saveAs } from "file-saver";

import { AppContext } from "../../context/AppContext";
import { getDepartmentCombo } from "../../services/admin/departmentService";
import { getDesignationCombo } from "../../services/admin/designationService";
import { getEntityCombo } from "../../services/admin/entityService";
import { getOfficeLocationCombo } from "../../services/admin/officeLocationService";
import {
  addEmployee,
  deactivateEmployee,
  exportEmployees,
  getEmployeeById,
  getEmployees,
  updateEmployee,
  updateTdsApplicability,
} from "../../services/hr/employeeService";

const getInitialFormData = () => ({
  entityId: "",
  departmentId: "",
  designationId: "",
  firstName: "",
  lastName: "",
  gender: "",
  displayName: "",
  dob: "",
  personalEmail: "",
  mobileNo: "",
  employeeType: "Regular",
  joiningDate: new Date().toISOString().split("T")[0],
  exitDate: "",
  monthlyGross: "",
  add1: "",
  add2: "",
  countryId: "",
  stateId: "",
  cityId: "",
  pin: "",
  officeLocationId: "",
  uan: "",
  aadharNo: "",
  panNo: "",
  esiNo: "",
  bankName: "",
  accountNo: "",
  ifscCode: "",
  m365Required: false,
  officialEmail: "",
  domain: "",
  oldEmpCode: "",
  requiredPayslip: false,
  tdsApplicable: false,
});

const normalizeEmployeeType = (employeeType) => {
  if (String(employeeType || "").toLowerCase() === "contract") {
    return "Contract";
  }

  return "Regular";
};

const initialFilters = {
  entityId: "",
  departmentId: "",
  designationId: "",
  officeLocationId: "",
  status: "",
  attendanceMode: "",
  tdsApplicable: "",
  payrollEligible: "",
  payrollPeriod: "",
};

const normalizeCombo = (response, wrappedProperty) => {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.[wrappedProperty])) return response[wrappedProperty];
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.data?.[wrappedProperty])) {
    return response.data[wrappedProperty];
  }
  if (Array.isArray(response?.data?.data)) return response.data.data;
  return [];
};

const getRequestFilters = (filters) => ({
  ...(filters.departmentId ? { department_id: Number(filters.departmentId) } : {}),
  ...(filters.designationId ? { designation_id: Number(filters.designationId) } : {}),
  ...(filters.entityId ? { entity_id: Number(filters.entityId) } : {}),
  ...(filters.officeLocationId ? { office_location_id: Number(filters.officeLocationId) } : {}),
  ...(filters.status ? { status: filters.status } : {}),
  ...(filters.attendanceMode ? { attendance_mode: filters.attendanceMode } : {}),
  ...(filters.tdsApplicable !== "" ? { tds_applicable: filters.tdsApplicable } : {}),
  ...(filters.payrollEligible !== "" && filters.payrollPeriod
    ? {
        payroll_eligible: filters.payrollEligible,
        payroll_period: filters.payrollPeriod,
      }
    : {}),
});

const getFormDataFromEmployee = (employee) => ({
  id: employee.id || employee.employee_id || "",
  emp_status: employee.emp_status,
  tdsApplicable: employee.tds_applicable === true || employee.tds_applicable === 1 || employee.tds_applicable === "1",
  entityId: employee.entity_id || employee.entityId || "",
  departmentId: employee.department_id || employee.departmentId || "",
  designationId: employee.designation_id || employee.designationId || "",
  firstName: employee.first_name || employee.firstName || "",
  lastName: employee.last_name || employee.lastName || "",
  gender: employee.gender || "",
  displayName: employee.display_name || employee.displayName || "",
  dob: employee.dob || "",
  personalEmail: employee.personal_email || employee.personalEmail || "",
  mobileNo: employee.mobile || employee.mobile_no || employee.mobileNo || "",
  employeeType: normalizeEmployeeType(employee.emp_type || employee.employeeType),
  joiningDate: employee.join_date || employee.joining_date || employee.joiningDate || "",
  exitDate: employee.exit_date || employee.exitDate || "",
  monthlyGross: employee.monthly_gross ?? "",
  add1: employee.add1 || "",
  add2: employee.add2 || "",
  countryId: employee.country_id || employee.countryId || "",
  stateId: employee.state_id || employee.stateId || "",
  cityId: employee.city_id || employee.cityId || "",
  pin: employee.pin || "",
  officeLocationId: employee.office_location_id || employee.officeLocationId || "",
  uan: employee.uan || "",
  aadharNo: employee.aadhar || employee.aadhar_no || "",
  panNo: employee.pan_no || employee.pan || "",
  esiNo:
    ["NA", "N/A"].includes(
      String(employee.esi_no || employee.esi || "").trim().toUpperCase()
    )
      ? ""
      : employee.esi_no || employee.esi || "",
  bankName: employee.bank_name || employee.bankName || "",
  accountNo: employee.bank_account_no || employee.accountNo || "",
  ifscCode: employee.ifsc_code || employee.ifscCode || "",
  m365Required:
    String(employee.m365 || "").toLowerCase() === "yes" ||
    employee.m365 === 1 ||
    employee.m365 === true,
  officialEmail: employee.email ? employee.email.split("@")[0] : "",
  domain: employee.email?.includes("@") ? employee.email.split("@")[1] : "",
  oldEmpCode: employee.old_emp_code || employee.oldEmpCode || "",
  requiredPayslip:
    employee.required_payslip === true ||
    employee.required_payslip === 1 ||
    String(employee.required_payslip || "").toLowerCase() === "yes",
});

const Employee = () => {
  const appContext = useContext(AppContext);
  const userData = appContext?.userData;
  const can = appContext?.can || (() => true);

  const [employees, setEmployees] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [searchTerm, setSearchTerm] = useState("");
  const [filters, setFilters] = useState(initialFilters);
  const [appliedFilters, setAppliedFilters] = useState({});
  const [filterOptions, setFilterOptions] = useState({
    entities: [],
    departments: [],
    designations: [],
    officeLocations: [],
  });
  const [filterOptionsLoading, setFilterOptionsLoading] = useState(true);
  const [filterError, setFilterError] = useState("");
  const [loading, setLoading] = useState(false);

  const [openForm, setOpenForm] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [editMode, setEditMode] = useState(false);
  const [openImportModal, setOpenImportModal] = useState(false);

  const [openViewModal, setOpenViewModal] = useState(false);
  const [viewEmployee, setViewEmployee] = useState(null);
  const [viewLoading, setViewLoading] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [outstandingAdvances, setOutstandingAdvances] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [editLoading, setEditLoading] = useState(false);
  const lastSavedPayload = useRef(null);
  const editRequest = useRef(0);
  const filterOptionsRequest = useRef(null);
  const employeeRequest = useRef(0);

  const fetchEmployees = useCallback(async (pageOverride, limitOverride) => {
    const activePage = pageOverride ?? page;
    const activeLimit = limitOverride ?? limit;
    const request = ++employeeRequest.current;

    setLoading(true);
    setFilterError("");
    try {
      const response = await getEmployees(
        activePage,
        activeLimit,
        getRequestFilters(filters)
      );
      if (request !== employeeRequest.current) return;
      setEmployees(response.employees || []);
      setTotal(response.total || 0);
      setAppliedFilters(response.applied_filters || {});
    } catch (error) {
      if (request !== employeeRequest.current) return;
      console.error("Failed to fetch employees:", error);
      setEmployees([]);
      setTotal(0);
      setAppliedFilters({});
      if (error?.response?.status === 400) {
        setFilterError(
          error.response.data?.error ||
          error.response.data?.message ||
          "The selected filters are invalid."
        );
      } else {
        toast.error("Failed to load employees");
      }
    } finally {
      if (request === employeeRequest.current) setLoading(false);
    }
  }, [page, limit, filters]);

  useEffect(() => {
    fetchEmployees();
  }, [fetchEmployees]);

  useEffect(() => {
    let active = true;

    if (!filterOptionsRequest.current) {
      filterOptionsRequest.current = Promise.all([
        getEntityCombo(["id", "entity_name"]),
        getDepartmentCombo(),
        getDesignationCombo(),
        getOfficeLocationCombo(),
      ]);
    }

    filterOptionsRequest.current
      .then(([entityResponse, departmentResponse, designationResponse, officeResponse]) => {
        if (!active) return;
        setFilterOptions({
          entities: normalizeCombo(entityResponse, "entities"),
          departments: normalizeCombo(departmentResponse, "departments"),
          designations: normalizeCombo(designationResponse, "designations"),
          officeLocations: normalizeCombo(officeResponse, "office_locations"),
        });
      })
      .catch((error) => {
        if (!active) return;
        console.error("Failed to load employee filters:", error);
        toast.error("Failed to load employee filters");
      })
      .finally(() => {
        if (active) setFilterOptionsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (payload, tds) => {
    setSaving(true);
    setSaveError("");
    const errorMessage = (error) =>
      error?.response?.data?.error || error?.response?.data?.message || "Request failed";

    try {
      if (!editMode) {
        try {
          const result = await addEmployee(payload);
          toast.success(result.message || "Employee record added successfully");
          if (tds.applicable) {
            toast("New employees default to No. Open the new employee and update TDS applicability separately.", { duration: 10000 });
          }
          setOpenForm(false);
          setSelectedEmployee(null);
          setPage(1);
          await fetchEmployees(1, limit);
        } catch (error) {
          const message = `Employee creation failed: ${errorMessage(error)}`;
          setSaveError(message);
          toast.error(message);
        }
        return;
      }

      const serializedPayload = JSON.stringify(payload);
      let employeeError = null;
      let tdsError = null;
      let tdsSaved = false;
      const employeeUpdateNeeded = tds.employeeChanged || lastSavedPayload.current !== null || !tds.changed;
      if (employeeUpdateNeeded && lastSavedPayload.current !== serializedPayload) {
        try {
          await updateEmployee(selectedEmployee.id, payload);
          lastSavedPayload.current = serializedPayload;
        } catch (error) {
          employeeError = errorMessage(error);
        }
      }
      if (tds.changed) {
        try {
          await updateTdsApplicability(selectedEmployee.id, tds.applicable, tds.reason);
          tdsSaved = true;
        } catch (error) {
          tdsError = errorMessage(error);
        }
      }
      if (employeeError || tdsError) {
        const messages = [];
        if (employeeUpdateNeeded) {
          messages.push(employeeError ? `Employee update failed: ${employeeError}` : "Employee details saved.");
        }
        if (tds.changed) {
          messages.push(tdsError ? `TDS applicability update failed: ${tdsError}` : "TDS applicability saved.");
        }
        messages.push("Your entries are preserved. Correct the error and retry.");
        const message = messages.join(" ");
        setSaveError(message);
        toast.error(message);
        return { tdsSaved };
      }

      toast.success(employeeUpdateNeeded ? "Employee record updated successfully" : "TDS applicability updated successfully");
      setOpenForm(false);
      setSelectedEmployee(null);
      setEditMode(false);
      setPage(1);
      await fetchEmployees(1, limit);
      return { tdsSaved };
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async (id) => {
    const exitDate = window.prompt(
      "Enter the employee exit date (YYYY-MM-DD):",
      selectedEmployee?.exitDate ||
        selectedEmployee?.exit_date ||
        new Date().toISOString().slice(0, 10)
    );
    if (!exitDate) {
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(exitDate.trim())) {
      toast.error("Exit date must use YYYY-MM-DD format");
      return;
    }
    if (!window.confirm(`Deactivate this employee effective ${exitDate.trim()}?`)) {
      return;
    }

    try {
      const result = await deactivateEmployee(id, exitDate.trim());
      toast.success(result.message || "Employee deactivated successfully");
      setOpenForm(false);
      setSelectedEmployee(null);
      setEditMode(false);
      setPage(1);
      await fetchEmployees(1, limit);
    } catch (error) {
      console.error("Failed to deactivate employee:", error);
      if (error?.response?.status === 409) {
        setOutstandingAdvances({
          message:
            error.response.data.error ||
            "Employee has outstanding offboarding requirements.",
          advances: error.response.data.outstanding_advances || [],
          tds: error.response.data.tds_reconciliation || null,
        });
        return;
      }
      const message =
        error?.response?.data?.error ||
        error?.response?.data?.message ||
        "Failed to deactivate employee";
      toast.error(message);
    }
  };

  const handleAdd = () => {
    editRequest.current += 1;
    setEditLoading(false);
    lastSavedPayload.current = null;
    setSaveError("");
    setSelectedEmployee(getInitialFormData());
    setEditMode(false);
    setOpenForm(true);
  };

  const handleEdit = async (id) => {
    const employee = employees.find(
      (item) => String(item.id || item.employee_id) === String(id)
    );

    if (!employee) {
      toast.error("Employee details not found");
      return;
    }

    const request = ++editRequest.current;
    setEditLoading(true);
    try {
      const employeeDetails = await getEmployeeById(id);
      if (request !== editRequest.current) return;
      if (!employeeDetails || ![true, false, 1, 0, "1", "0"].includes(employeeDetails.tds_applicable)) {
        toast.error("Employee details or TDS applicability could not be loaded.");
        return;
      }
      lastSavedPayload.current = null;
      setSaveError("");
      setSelectedEmployee(getFormDataFromEmployee({
        ...employeeDetails,
        emp_status: employeeDetails.emp_status ?? employee.emp_status,
      }));
      setEditMode(true);
      setOpenForm(true);
    } catch (error) {
      if (request !== editRequest.current) return;
      console.error("Failed to fetch employee details for editing:", error);
      toast.error(error?.response?.data?.error || "Failed to load employee details");
    } finally {
      if (request === editRequest.current) setEditLoading(false);
    }
  };

  const handleView = async (id) => {
    setOpenViewModal(true);
    setViewEmployee(null);
    setViewLoading(true);

    try {
      const employee = await getEmployeeById(id);
      setViewEmployee(employee || null);
    } catch (error) {
      console.error("Failed to fetch employee details:", error);
      toast.error("Failed to load employee details");
      setOpenViewModal(false);
    } finally {
      setViewLoading(false);
    }
  };

  const handlePageChange = (newPage) => {
    setPage(newPage);
  };

  const handleLimitChange = (newLimit) => {
    setLimit(newLimit);
    setPage(1);
  };

  const handleSearchChange = (newSearch) => {
    setSearchTerm(newSearch);
    setPage(1);
  };

  const handleFilterChange = (name, value) => {
    setFilters((current) => {
      const next = { ...current, [name]: value };
      if (name === "payrollPeriod" && !value) {
        next.payrollEligible = "";
      }
      return next;
    });
    setPage(1);
  };

  const handleClearFilters = () => {
    setFilters(initialFilters);
    setPage(1);
  };

  const closeForm = () => {
    editRequest.current += 1;
    lastSavedPayload.current = null;
    setSaveError("");
    setOpenForm(false);
    setSelectedEmployee(null);
    setEditMode(false);
  };

  const closeViewModal = () => {
    setOpenViewModal(false);
    setViewEmployee(null);
  };

  const handleExport = async () => {
    if (isExporting) return;

    setIsExporting(true);
    try {
      const { blob, filename, contentType } = await exportEmployees();
      const file = new Blob([blob], {
        type:
          contentType ||
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      saveAs(file, filename);
    } catch (error) {
      console.error("Failed to export employees:", error);
      toast.error("Failed to export employees");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="container-fluid mt-4">
      <div className="row justify-content-center">
        <div className="col-md-12">
          <div className="d-flex justify-content-end gap-2 mt-4 flex-wrap">
            {editLoading && <span role="status">Loading employee details...</span>}
            {can("employee.manage.all") && <><button
              className="btn btn-outline-success"
              onClick={() => setOpenImportModal(true)}
            >
              Import Employees
            </button>
            <button
              className="btn btn-primary"
              onClick={handleAdd}
            >
              + Create Employee
            </button></>}
          </div>

          <EmployeeTable
            employees={employees}
            total={total}
            currentPage={page}
            itemsPerPage={limit}
            loading={loading}
            onPageChange={handlePageChange}
            onLimitChange={handleLimitChange}
            onSearch={handleSearchChange}
            searchTerm={searchTerm}
            filters={filters}
            filterOptions={filterOptions}
            filterOptionsLoading={filterOptionsLoading}
            appliedFilters={appliedFilters}
            filterError={filterError}
            onFilterChange={handleFilterChange}
            onClearFilters={handleClearFilters}
            onView={handleView}
            onEdit={handleEdit}
            onExport={handleExport}
            isExporting={isExporting}
          />

          {openForm && (
            <EmployeeForm
              data={selectedEmployee}
              add={handleSubmit}
              close={closeForm}
              userData={userData}
              editMode={editMode}
              onDeactivate={handleDeactivate}
              saving={saving}
              saveError={saveError}
            />
          )}

          {openImportModal && (
            <EmployeeImportModal
              close={() => setOpenImportModal(false)}
              onImportComplete={() => fetchEmployees(1, limit)}
            />
          )}

          {openViewModal && (
            <EmployeeViewModal
              employee={viewEmployee}
              loading={viewLoading}
              close={closeViewModal}
            />
          )}

          {outstandingAdvances && (
            <div
              className="modal d-block"
              tabIndex="-1"
              style={{ background: "rgba(0,0,0,0.5)", zIndex: 1055 }}
            >
              <div className="modal-dialog modal-dialog-centered">
                <div className="modal-content">
                  <div className="modal-header bg-light">
                    <h5 className="modal-title text-danger">
                      Employee Not Deactivated
                    </h5>
                    <button
                      type="button"
                      className="btn-close"
                      onClick={() => setOutstandingAdvances(null)}
                    />
                  </div>
                  <div className="modal-body">
                    <p className="fw-semibold">
                      {outstandingAdvances.message}
                    </p>
                    {outstandingAdvances.tds && (
                      <div className="alert alert-warning">
                        <strong>TDS reconciliation required:</strong>{" "}
                        {outstandingAdvances.tds.message}
                        {outstandingAdvances.tds.exit_period && (
                          <> Through {outstandingAdvances.tds.exit_period}.</>
                        )}
                      </div>
                    )}
                    {outstandingAdvances.advances.length > 0 && (
                    <div className="table-responsive">
                      <table className="table table-bordered table-sm">
                        <thead className="table-light">
                          <tr>
                            <th>Reference</th>
                            <th>Status</th>
                            <th>Principal</th>
                            <th>Balance</th>
                            <th>Advance Date</th>
                          </tr>
                        </thead>
                        <tbody>
                          {outstandingAdvances.advances.map((advance) => (
                            <tr key={advance.id}>
                              <td>{advance.advance_ref}</td>
                              <td>{advance.status}</td>
                              <td>{advance.original_principal}</td>
                              <td>{advance.balance}</td>
                              <td>{advance.advance_date}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    )}
                  </div>
                  <div className="modal-footer bg-light">
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => setOutstandingAdvances(null)}
                    >
                      Close
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Employee;
