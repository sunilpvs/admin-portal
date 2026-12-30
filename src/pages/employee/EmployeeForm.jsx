import { useContext, useEffect, useRef, useState } from "react";
import PropTypes from "prop-types";
import { toast } from "react-hot-toast";

import { getCountryCombo } from "../../services/admin/countryService";
import { getStateCombo } from "../../services/admin/stateService";
import { getCityCombo } from "../../services/admin/cityService";
import { getEntityCombo, getDomainsCombo } from "../../services/admin/entityService";
import { getDepartmentCombo } from "../../services/admin/departmentService";
import { getDesignationCombo } from "../../services/admin/designationService";
import { getOfficeLocationCombo } from "../../services/admin/officeLocationService";
import {
  checkDuplicateEmail,
} from "../../services/hr/employeeService";
import { AppContext } from "../../context/AppContext";


const normalizeCombo = (response) => {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.data)) return response.data;
  return [];
};

const normalizeDomains = (response) => {
  const domainList =
    response?.domain_names ||
    response?.data?.domain_names ||
    (Array.isArray(response) ? response : []);

  if (!Array.isArray(domainList)) return [];

  return domainList
    .map((item) => {
      if (typeof item === "string") return item;
      return item?.domain_name || item?.domain || "";
    })
    .filter(Boolean);
};

const normalizeEmployeeType = (employeeType) => {
  if (String(employeeType || "").toLowerCase() === "contract") {
    return "Contract";
  }

  return "Regular";
};

const isActiveEmployee = (status) =>
  status === 1 ||
  status === true ||
  String(status || "").trim().toLowerCase() === "1" ||
  String(status || "").trim().toLowerCase() === "active";

const EmployeeForm = ({ data, add, close, userData, editMode, onDeactivate, saving, saveError }) => {
  const appContext = useContext(AppContext);
  const can = appContext?.can || (() => true);
  const today = new Date().toISOString().split("T")[0];

  const [formData, setFormData] = useState({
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
    joiningDate: today,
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
  });

  const [states, setStates] = useState([]);
  const [countries, setCountries] = useState([]);
  const [entities, setEntities] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [cities, setCities] = useState([]);
  const [officeLocations, setOfficeLocations] = useState([]);
  const [domains, setDomains] = useState([]);

  const [emailCheckStatus, setEmailCheckStatus] = useState(null);
  const [isCheckingEmail, setIsCheckingEmail] = useState(false);
  const [initialOfficialEmail, setInitialOfficialEmail] = useState("");
  const initialTdsApplicable = data?.tdsApplicable === true || data?.tds_applicable === true ||
    data?.tds_applicable === 1 || data?.tds_applicable === "1";
  const [tdsApplicable, setTdsApplicable] = useState(initialTdsApplicable);
  const [savedTdsApplicable, setSavedTdsApplicable] = useState(initialTdsApplicable);
  const [tdsReason, setTdsReason] = useState("");
  const [formReady, setFormReady] = useState(false);
  const initialFormData = useRef(null);

  useEffect(() => {
    if (data) {
      const officialEmail = data.email || "";
      setInitialOfficialEmail(officialEmail);
      const initialData = {
        entityId: data.entityId || data.entity_id || "",
        departmentId: data.departmentId || data.department_id || "",
        designationId: data.designationId || data.designation_id || "",
        firstName: data.firstName || data.first_name || "",
        lastName: data.lastName || data.last_name || "",
        gender: data.gender || "",
        displayName:
          data.displayName ||
          `${data.firstName || ""} ${data.lastName || ""}`.trim(),
        dob: data.dob || "",
        personalEmail: data.personalEmail || data.personal_email || "",
        mobileNo: data.mobileNo || data.mobile || "",
        employeeType: normalizeEmployeeType(data.employeeType || data.emp_type),
        joiningDate: data.joiningDate || data.join_date || data.joining_date || today,
        exitDate: data.exitDate || "",
        monthlyGross: data.monthlyGross ?? data.monthly_gross ?? "",
        add1: data.add1 || "",
        add2: data.add2 || "",
        countryId: data.countryId || data.country_id || "",
        stateId: data.stateId || data.state_id || "",
        cityId: data.cityId || data.city_id || "",
        pin: data.pin || "",
        officeLocationId: data.officeLocationId || data.office_location_id || "",
        uan: data.uan || "",
        aadharNo: data.aadharNo || data.aadhar || "",
        panNo: data.panNo || data.pan_no || data.pan || "",
        esiNo:
          ["NA", "N/A"].includes(
            String(data.esiNo || data.esi_no || data.esi || "")
              .trim()
              .toUpperCase()
          )
            ? ""
            : data.esiNo || data.esi_no || data.esi || "",
        bankName: data.bankName || data.bank_name || "",
        accountNo: data.accountNo || data.bank_account_no || "",
        ifscCode: data.ifscCode || data.ifsc_code || "",
        m365Required:
          data.m365Required ||
          String(data.m365 || "").toLowerCase() === "yes" ||
          data.m365 === 1,
        officialEmail: data.officialEmail || (data.email ? data.email.split("@")[0] : ""),
        domain: data.domain || (data.email?.includes("@") ? data.email.split("@")[1] : ""),
        oldEmpCode: data.oldEmpCode || data.old_emp_code || "",
        requiredPayslip:
          data.requiredPayslip === true ||
          data.requiredPayslip === 1 ||
          String(data.required_payslip ?? data.requiredPayslip ?? "").toLowerCase() === "yes",
      };
      initialFormData.current = initialData;
      setFormData(initialData);
      setFormReady(true);
    }

    fetchDropdowns();
  }, [data]);

  const fetchDropdowns = async () => {
    try {
      const [
        entityResponse,
        departmentData,
        designationData,
        stateData,
        countryData,
        cityData,
        officeLocationData,
        domainsData,
      ] = await Promise.all([
        getEntityCombo(["id", "entity_name"]),
        getDepartmentCombo(),
        getDesignationCombo(),
        getStateCombo(["id", "state"]),
        getCountryCombo(["id", "country"]),
        getCityCombo(["id", "city"]),
        getOfficeLocationCombo(),
        getDomainsCombo(),
      ]);

      setEntities(normalizeCombo(entityResponse.data.entities));
      setDepartments(normalizeCombo(departmentData));
      setDesignations(normalizeCombo(designationData));
      setStates(normalizeCombo(stateData.data));
      setCountries(normalizeCombo(countryData.data));
      setCities(normalizeCombo(cityData.data));
      setOfficeLocations(normalizeCombo(officeLocationData.data));
      setDomains(normalizeDomains(domainsData.data));
    } catch (error) {
      console.error("Failed to load dropdowns:", error);
      toast.error("Failed to load dropdowns");
    }
  };

  const getFullOfficialEmail = (localPart, domain) => {
    const trimmedLocal = (localPart || "").trim();
    const trimmedDomain = (domain || "").trim();
    if (!trimmedLocal || !trimmedDomain) return "";
    return `${trimmedLocal}@${trimmedDomain}`.toLowerCase();
  };

  const handleOfficialEmailCheck = async (localPart, domain) => {
    const fullEmail = getFullOfficialEmail(localPart, domain);

    if (!fullEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fullEmail)) {
      setEmailCheckStatus(null);
      return;
    }

    setIsCheckingEmail(true);
    try {
      const result = await checkDuplicateEmail(fullEmail);
      setEmailCheckStatus(result.exists ? "exists" : "available");
    } catch (error) {
      console.error("Failed to check email:", error);
      setEmailCheckStatus(null);
    } finally {
      setIsCheckingEmail(false);
    }
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;

    setFormData((prev) => {
      const updated = {
        ...prev,
        [name]: type === "checkbox" ? checked : value,
      };

      if (name === "firstName" || name === "lastName") {
        const firstName = name === "firstName" ? value : prev.firstName || "";
        const lastName = name === "lastName" ? value : prev.lastName || "";
        updated.displayName = `${firstName} ${lastName}`.trim();
      }

      if (name === "m365Required" && !checked) {
        updated.officialEmail = "";
        updated.domain = "";
        setEmailCheckStatus(null);
      }

      return updated;
    });

    if (name === "domain") {
      handleOfficialEmailCheck(formData.officialEmail, value);
    }
  };

  const handleOfficialEmailKeyUp = (e) => {
    const localPart = e.target.value;
    handleOfficialEmailCheck(localPart, formData.domain);
  };

  const isSubmitDisabled =
    formData.m365Required &&
    (emailCheckStatus === "exists" || isCheckingEmail);

  const handleSubmit = async (e) => {
    e.preventDefault();

    const tdsChanged = editMode && tdsApplicable !== savedTdsApplicable;
    if (tdsChanged && !tdsReason.trim()) {
      toast.error("A reason is required to change TDS applicability");
      return;
    }

    if (formData.employeeType === "Contract" && !formData.exitDate) {
      toast.error("Exit Date is required for Contract employees");
      return;
    }

    if (
      formData.employeeType === "Contract" &&
      formData.exitDate <= formData.joiningDate
    ) {
      toast.error("Exit Date must be greater than Joining Date");
      return;
    }

    if (
      formData.personalEmail &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.personalEmail)
    ) {
      toast.error("Please enter a valid personal email address");
      return;
    }

    if (!editMode && !/^\d+(\.\d{1,2})?$/.test(formData.monthlyGross)) {
      toast.error("Monthly Gross is required and may have up to 2 decimal places");
      return;
    }

    if (formData.m365Required && !formData.domain) {
      toast.error("Please select a domain for the Official Email");
      return;
    }

    const officialEmail = formData.m365Required
      ? getFullOfficialEmail(formData.officialEmail, formData.domain)
      : formData.personalEmail;

    if (
      formData.m365Required &&
      emailCheckStatus === "exists" &&
      officialEmail !== initialOfficialEmail
    ) {
      toast.error("Official email already exists");
      return;
    }

    if (formData.uan && !/^\d{1,14}$/.test(formData.uan)) {
      toast.error("UAN must contain only numbers and maximum 14 digits");
      return;
    }

    if (formData.esiNo && !/^\d{1,15}$/.test(formData.esiNo)) {
      toast.error("ESI No. must contain only numbers and maximum 15 digits");
      return;
    }

    if (formData.mobileNo && !/^\d{10}$/.test(formData.mobileNo)) {
      toast.error("Mobile Number must contain exactly 10 digits");
      return;
    }

    if (formData.aadharNo && !/^\d{12}$/.test(formData.aadharNo)) {
      toast.error("Aadhar Number must contain exactly 12 digits");
      return;
    }

    const payload = {
      f_name: formData.firstName.trim(),
      l_name: formData.lastName.trim(),
      gender: formData.gender,
      dob: formData.dob,
      mobile: formData.mobileNo,
      email: officialEmail,
      city: parseInt(formData.cityId, 10),
      state: parseInt(formData.stateId, 10),
      pin: formData.pin,
      office_location_id: parseInt(formData.officeLocationId, 10),
      country: parseInt(formData.countryId, 10),
      add1: formData.add1,
      add2: formData.add2,
      personal_email: formData.personalEmail,
      join_date: formData.joiningDate,
      exit_date: formData.employeeType === "Contract" ? formData.exitDate : null,
      emp_type: formData.employeeType,
      emp_status: 1,
      entity_id: parseInt(formData.entityId, 10),
      department_id: parseInt(formData.departmentId, 10),
      designation_id: parseInt(formData.designationId, 10),
      image: null,
      uan: formData.uan,
      aadhar: formData.aadharNo,
      pan_no: formData.panNo,
      esi_no: formData.esiNo,
      bank_name: formData.bankName,
      bank_account_no: formData.accountNo,
      ifsc_code: formData.ifscCode,
      m365: formData.m365Required ? "yes" : "no",
      old_emp_code: formData.oldEmpCode,
      required_payslip: formData.requiredPayslip,
      created_by: userData?.id || userData?.user_id || 1,
      module: "Human Resource Management",
      username: userData?.user_name || userData?.username || "admin",
    };

    if (!editMode) {
      payload.monthly_gross = Number(formData.monthlyGross);
    }

    const result = await add(payload, {
      applicable: tdsApplicable,
      changed: tdsChanged,
      reason: tdsReason.trim(),
      employeeChanged: editMode && JSON.stringify(formData) !== JSON.stringify(initialFormData.current),
    });
    if (result?.tdsSaved) {
      setSavedTdsApplicable(tdsApplicable);
    }
  };

  return (
    <div
      className="modal d-block"
      tabIndex="-1"
      style={{
        position: "fixed",
        top: 0,
        left: "150px",
        right: 0,
        bottom: 0,
        background: "rgba(0, 0, 0, 0.5)",
        zIndex: 1050,
        overflowY: "auto",
      }}
    >
      <div
        className="modal-dialog modal-xl"
        style={{
          width: "calc(100% - 40px)",
          margin: "30px auto",
        }}
      >
        <div
          className="modal-content"
          style={{
            borderRadius: "8px",
            overflow: "hidden",
          }}
        >
          <form onSubmit={handleSubmit}>
            <div className="modal-header d-flex align-items-center">
              <h5 className="modal-title mb-0">
                {editMode ? "Edit Employee" : "Create Employee"}
              </h5>
              <div className="d-flex align-items-center gap-2 ms-auto">
                {editMode && onDeactivate && isActiveEmployee(data?.emp_status) && (
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-danger"
                    onClick={() => onDeactivate(data?.id)}
                    disabled={saving}
                  >
                    Deactivate Employee
                  </button>
                )}
                <button type="button" className="btn-close" onClick={close} disabled={saving} />
              </div>
            </div>

            <fieldset disabled={saving || !formReady}>
            <div
              className="modal-body"
              style={{
                maxHeight: "calc(100vh - 180px)",
                overflowY: "auto",
                padding: "24px",
              }}
            >
              <h5 className="border-bottom pb-2 mb-3">Contact Details</h5>
              {saveError && <div className="alert alert-danger" role="alert">{saveError}</div>}

              <div className="row">
                <div className="col-md-4 mb-3">
                  <label className="form-label">Entity</label>
                  <select
                    name="entityId"
                    value={formData.entityId}
                    onChange={handleChange}
                    className="form-select"
                  >
                    <option value="">Select Entity</option>
                    {entities.map((entity) => (
                      <option key={entity.id} value={entity.id}>
                        {entity.entity_name || entity.entity}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-md-4 mb-3">
                  <label className="form-label">Department</label>
                  <select
                    name="departmentId"
                    value={formData.departmentId}
                    onChange={handleChange}
                    className="form-select"
                  >
                    <option value="">Select Department</option>
                    {departments.map((department) => (
                      <option key={department.id} value={department.id}>
                        {department.name || department.department}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-md-4 mb-3">
                  <label className="form-label">Designation</label>
                  <select
                    name="designationId"
                    value={formData.designationId}
                    onChange={handleChange}
                    className="form-select"
                  >
                    <option value="">Select Designation</option>
                    {designations.map((designation) => (
                      <option key={designation.id} value={designation.id}>
                        {designation.name || designation.designation}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-md-4 mb-3">
                  <label className="form-label">First Name</label>
                  <input
                    type="text"
                    name="firstName"
                    value={formData.firstName}
                    onChange={handleChange}
                    className="form-control"
                  />
                </div>

                <div className="col-md-4 mb-3">
                  <label className="form-label">Last Name</label>
                  <input
                    type="text"
                    name="lastName"
                    value={formData.lastName}
                    onChange={handleChange}
                    className="form-control"
                  />
                </div>

                <div className="col-md-4 mb-3">
                  <label className="form-label">Display Name</label>
                  <input
                    type="text"
                    name="displayName"
                    value={formData.displayName}
                    className="form-control"
                    readOnly
                  />
                </div>

                <div className="col-md-4 mb-3">
                  <label className="form-label" htmlFor="employeeGender">Gender</label>
                  <select
                    id="employeeGender"
                    name="gender"
                    value={formData.gender}
                    onChange={handleChange}
                    className="form-select"
                    required
                  >
                    <option value="">Select Gender</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                  </select>
                </div>

                <div className="col-md-4 mb-3">
                  <label className="form-label">Date of Birth</label>
                  <input
                    type="date"
                    name="dob"
                    value={formData.dob}
                    onChange={handleChange}
                    className="form-control"
                  />
                </div>

                <div className="col-md-4 mb-3">
                  <label className="form-label">Personal Email</label>
                  <input
                    type="email"
                    name="personalEmail"
                    value={formData.personalEmail}
                    onChange={handleChange}
                    className="form-control"
                  />
                </div>

                <div className="col-md-4 mb-3">
                  <label className="form-label">Mobile No.</label>
                  <input
                    type="text"
                    name="mobileNo"
                    value={formData.mobileNo || ""}
                    onChange={(e) => {
                      const value = e.target.value.replace(/\D/g, "").slice(0, 12);
                      setFormData((prev) => ({
                        ...prev,
                        mobileNo: value,
                      }));
                    }}
                    className="form-control"
                    maxLength={12}
                  />
                </div>

                <div className="col-md-4 mb-3">
                  <label className="form-label">Employee Type</label>
                  <select
                    name="employeeType"
                    value={formData.employeeType}
                    onChange={handleChange}
                    className="form-select"
                  >
                    <option value="Regular">Regular</option>
                    <option value="Contract">Contract</option>
                  </select>
                </div>

                <div className="col-md-4 mb-3">
                  <label className="form-label">Joining Date</label>
                  <input
                    type="date"
                    name="joiningDate"
                    value={formData.joiningDate}
                    onChange={handleChange}
                    className="form-control"
                  />
                </div>

                <div className="col-md-4 mb-3">
                  <label className="form-label">
                    Exit Date
                  </label>
                  <input
                    type="date"
                    name="exitDate"
                    value={formData.exitDate}
                    onChange={handleChange}
                    className="form-control"
                    min={formData.joiningDate}
                    disabled={formData.employeeType !== "Contract"}
                  />
                </div>

                <div className="col-md-4 mb-3">
                  <label className="form-label">Old Employee Code</label>
                  <input
                    type="text"
                    name="oldEmpCode"
                    value={formData.oldEmpCode}
                    onChange={handleChange}
                    className="form-control"
                  />
                </div>

                <div className="col-md-4 mb-3">
                  <label className="form-label" htmlFor="tdsApplicable">TDS Applicable</label>
                  <select
                    id="tdsApplicable"
                    className="form-select"
                    value={tdsApplicable ? "Yes" : "No"}
                    onChange={(e) => setTdsApplicable(e.target.value === "Yes")}
                    disabled={!can("tds.manage")}
                  >
                    <option value="Yes">Yes</option>
                    <option value="No">No</option>
                  </select>
                  <div className="form-text">
                    Changes take effect in the current payroll month unless it is locked, then the next month. Existing TDS history is retained.
                  </div>
                  {!editMode && tdsApplicable && (
                    <div className="form-text text-warning">
                      New employees default to No. After creation, open this employee to update TDS applicability separately.
                    </div>
                  )}
                </div>

                {can("tds.manage") && editMode && tdsApplicable !== savedTdsApplicable && (
                  <div className="col-md-4 mb-3">
                    <label className="form-label" htmlFor="tdsReason">TDS applicability reason (required)</label>
                    <textarea
                      id="tdsReason"
                      className="form-control"
                      value={tdsReason}
                      onChange={(e) => setTdsReason(e.target.value)}
                    />
                  </div>
                )}

                <div className="col-md-4 mb-3">
                  <label className="form-label">Payslip Required?</label>
                  <select
                    name="requiredPayslip"
                    value={formData.requiredPayslip ? "Yes" : "No"}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        requiredPayslip: e.target.value === "Yes",
                      }))
                    }
                    className="form-select"
                  >
                    <option value="Yes">Yes</option>
                    <option value="No">No</option>
                  </select>
                </div>

                <div className="col-md-4 mb-3 d-flex align-items-end">
                  <div className="form-check mb-2">
                    <input
                      type="checkbox"
                      className="form-check-input"
                      id="m365Required"
                      name="m365Required"
                      checked={formData.m365Required || false}
                      onChange={handleChange}
                    />
                    <label className="form-check-label" htmlFor="m365Required">
                      M365 ID Required?
                    </label>
                  </div>
                </div>

                {formData.m365Required && (
                  <div className="col-md-4 mb-3">
                    <label className="form-label">Official Email</label>
                    <div className="input-group">
                      <input
                        type="text"
                        name="officialEmail"
                        value={formData.officialEmail || ""}
                        onChange={handleChange}
                        onKeyUp={handleOfficialEmailKeyUp}
                        className={`form-control ${
                          emailCheckStatus === "exists"
                            ? "is-invalid"
                            : emailCheckStatus === "available"
                              ? "is-valid"
                              : ""
                        }`}
                        placeholder="firstname.lastname"
                      />
                      <span className="input-group-text">@</span>
                      <select
                        name="domain"
                        value={formData.domain || ""}
                        onChange={handleChange}
                        className="form-select"
                        style={{ maxWidth: "180px" }}
                      >
                        <option value="">Domains</option>
                        {domains.map((domain, index) => (
                          <option key={domain || index} value={domain}>
                            {domain}
                          </option>
                        ))}
                      </select>
                    </div>
                    {isCheckingEmail && (
                      <small className="text-muted">Checking email availability...</small>
                    )}
                    {!isCheckingEmail && emailCheckStatus === "available" && (
                      <small className="text-success">Email is available</small>
                    )}
                    {!isCheckingEmail && emailCheckStatus === "exists" && (
                      <small className="text-danger">
                        Email already exists
                      </small>
                    )}
                  </div>
                )}
              </div>

              <h5 className="border-bottom pb-2 mb-3 mt-4">
                Communication Address Details
              </h5>

              <div className="row">
                <div className="col-md-4 mb-3">
                  <label className="form-label">Address 1</label>
                  <input
                    type="text"
                    name="add1"
                    value={formData.add1}
                    onChange={handleChange}
                    className="form-control"
                  />
                </div>

                <div className="col-md-4 mb-3">
                  <label className="form-label">Address 2</label>
                  <input
                    type="text"
                    name="add2"
                    value={formData.add2}
                    onChange={handleChange}
                    className="form-control"
                  />
                </div>

                <div className="col-md-4 mb-3">
                  <label className="form-label">Country</label>
                  <select
                    name="countryId"
                    value={formData.countryId}
                    onChange={handleChange}
                    className="form-select"
                  >
                    <option value="">Select Country</option>
                    {countries.map((country) => (
                      <option key={country.id} value={country.id}>
                        {country.country}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-md-4 mb-3">
                  <label className="form-label">State</label>
                  <select
                    name="stateId"
                    value={formData.stateId}
                    onChange={handleChange}
                    className="form-select"
                  >
                    <option value="">Select State</option>
                    {states.map((state) => (
                      <option key={state.id} value={state.id}>
                        {state.state}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-md-4 mb-3">
                  <label className="form-label">City</label>
                  <select
                    name="cityId"
                    value={formData.cityId}
                    onChange={handleChange}
                    className="form-select"
                  >
                    <option value="">Select City</option>
                    {cities.map((city) => (
                      <option key={city.id} value={city.id}>
                        {city.city}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-md-4 mb-3">
                  <label className="form-label">PIN</label>
                  <input
                    type="text"
                    name="pin"
                    value={formData.pin}
                    onChange={handleChange}
                    className="form-control"
                  />
                </div>

                <div className="col-md-4 mb-3">
                  <label className="form-label">Office Location</label>
                  <select
                    name="officeLocationId"
                    value={formData.officeLocationId || ""}
                    onChange={handleChange}
                    className="form-select"
                  >
                    <option value="">Select Office Location</option>
                    {officeLocations.map((officeLocation) => (
                      <option key={officeLocation.id} value={officeLocation.id}>
                        {officeLocation.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <h5 className="border-bottom pb-2 mb-3 mt-4">Salary Details</h5>

              <div className="row">
                <div className="col-md-4 mb-3">
                  <label className="form-label">Monthly Gross</label>
                  <input
                    type="text"
                    name="monthlyGross"
                    value={formData.monthlyGross}
                    onChange={(e) => {
                      const value = e.target.value;
                      if (/^\d*(\.\d{0,2})?$/.test(value)) {
                        setFormData((prev) => ({ ...prev, monthlyGross: value }));
                      }
                    }}
                    className="form-control"
                    inputMode="decimal"
                    placeholder="0.00"
                    pattern="^\d+(\.\d{1,2})?$"
                    required={!editMode}
                    readOnly={editMode}
                  />
                  {!editMode && (
                    <div className="form-text">Enter a value with up to 2 decimal places.</div>
                  )}
                </div>
              </div>

              <h5 className="border-bottom pb-2 mb-3 mt-4">
                Identity & Financial Details
              </h5>

              <div className="row">
                <div className="col-md-4 mb-3">
                  <label className="form-label">Aadhar No.</label>
                  <input
                    type="text"
                    name="aadharNo"
                    value={formData.aadharNo || ""}
                    onChange={(e) => {
                      const value = e.target.value.replace(/\D/g, "").slice(0, 16);
                      setFormData((prev) => ({
                        ...prev,
                        aadharNo: value,
                      }));
                    }}
                    className="form-control"
                    maxLength={16}
                  />
                </div>

                <div className="col-md-4 mb-3">
                  <label className="form-label">UAN</label>
                  <input
                    type="text"
                    name="uan"
                    value={formData.uan || ""}
                    onChange={(e) => {
                      const value = e.target.value.replace(/\D/g, "").slice(0, 14);
                      setFormData((prev) => ({
                        ...prev,
                        uan: value,
                      }));
                    }}
                    className="form-control"
                    placeholder="Enter UAN"
                    maxLength={14}
                  />
                </div>

                <div className="col-md-4 mb-3">
                  <label className="form-label">PAN No</label>
                  <input
                    type="text"
                    name="panNo"
                    value={formData.panNo}
                    onChange={handleChange}
                    className="form-control"
                  />
                </div>

                <div className="col-md-4 mb-3">
                  <label className="form-label">ESI No.</label>
                  <input
                    type="text"
                    name="esiNo"
                    value={formData.esiNo || ""}
                    onChange={(e) => {
                      const value = e.target.value.replace(/\D/g, "").slice(0, 15);
                      setFormData((prev) => ({
                        ...prev,
                        esiNo: value,
                      }));
                    }}
                    className="form-control"
                    placeholder="Enter ESI Number"
                    maxLength={15}
                  />
                </div>
              </div>

              <h5 className="border-bottom pb-2 mb-3 mt-4">Bank Account Details</h5>

              <div className="row">
                <div className="col-md-4 mb-3">
                  <label className="form-label">Bank Name</label>
                  <input
                    type="text"
                    name="bankName"
                    value={formData.bankName}
                    onChange={handleChange}
                    className="form-control"
                  />
                </div>

                <div className="col-md-4 mb-3">
                  <label className="form-label">Account No</label>
                  <input
                    type="text"
                    name="accountNo"
                    value={formData.accountNo}
                    onChange={handleChange}
                    className="form-control"
                  />
                </div>

                <div className="col-md-4 mb-3">
                  <label className="form-label">IFSC Code</label>
                  <input
                    type="text"
                    name="ifscCode"
                    value={formData.ifscCode}
                    onChange={handleChange}
                    className="form-control"
                  />
                </div>
              </div>
            </div>

            <div className="modal-footer">
              <button
                type="submit"
                className="btn btn-success"
                disabled={isSubmitDisabled || saving}
              >
                {editMode ? "Update" : "Save"}
              </button>

              <button type="button" className="btn btn-secondary" onClick={close}>
                Cancel
              </button>
            </div>
            </fieldset>
          </form>
        </div>
      </div>
    </div>
  );
};

EmployeeForm.propTypes = {
  data: PropTypes.object,
  add: PropTypes.func.isRequired,
  close: PropTypes.func.isRequired,
  userData: PropTypes.object,
  editMode: PropTypes.bool,
  onDeactivate: PropTypes.func,
  saving: PropTypes.bool,
  saveError: PropTypes.string,
};

export default EmployeeForm;
