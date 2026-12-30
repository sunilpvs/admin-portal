import { useContext, useEffect, useState } from "react";
import "bootstrap/dist/css/bootstrap.min.css";
import { toast } from "react-hot-toast";
import LeavePolicyForm from "./LeavePolicyForm";
import LeavePolicyTable from "./LeavePolicyTable";
import {
  getLeavePolicies,
  getLeavePoliciesByYear,
  addLeavePolicy,
  editLeavePolicy,
} from "../../services/hr/leavePolicyService";
import { getLeaveTypeCombo } from "../../services/hr/leaveTypeService";
import { AppContext } from "../../context/AppContext";

const normalizeCarryForward = (value) => {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value === 1;
  return String(value).toLowerCase() === "true";
};

const LeavePolicy = () => {
  const { can } = useContext(AppContext);
  const [leavePolicies, setLeavePolicies] = useState([]);
  const [leaveTypeOptions, setLeaveTypeOptions] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedYear, setSelectedYear] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingTypes, setLoadingTypes] = useState(false);
  const [openForm, setOpenForm] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [selectedPolicy, setSelectedPolicy] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadLeaveTypeOptions = async () => {
    setLoadingTypes(true);
    try {
      const response = await getLeaveTypeCombo();
      setLeaveTypeOptions(Array.isArray(response?.data) ? response.data : []);
    } catch (error) {
      toast.error(error?.response?.data?.error || "Failed to load leave type options.");
      setLeaveTypeOptions([]);
    } finally {
      setLoadingTypes(false);
    }
  };

  const loadLeavePolicies = async (year = selectedYear) => {
    setLoading(true);
    try {
      const response = year
        ? await getLeavePoliciesByYear(year)
        : await getLeavePolicies();

      setLeavePolicies(Array.isArray(response?.data) ? response.data : []);
    } catch (error) {
      const message = error?.response?.data?.error || "Failed to load leave policies.";
      toast.error(message);
      setLeavePolicies([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLeaveTypeOptions();
    loadLeavePolicies();
  }, []);

  useEffect(() => {
    loadLeavePolicies(selectedYear);
  }, [selectedYear]);

  const validatePolicy = (formData) => {
    const leaveTypeId = Number(formData?.leave_type_id);
    const annualQuota = Number(formData?.annual_quota);
    const year = Number(formData?.year);

    if (!leaveTypeId && leaveTypeId !== 0) {
      return "Please select a leave type.";
    }

    if (!leaveTypeOptions.some((option) => option.id === leaveTypeId)) {
      return "The selected leave type is no longer available. Please choose another option.";
    }

    if (!Number.isFinite(annualQuota) || annualQuota <= 0) {
      return "Annual quota must be a positive number.";
    }

    if (!Number.isFinite(year) || year <= 0) {
      return "Year must be a valid number.";
    }

    if (typeof formData?.carry_forward !== "boolean") {
      return "Carry forward must be true or false.";
    }

    return "";
  };

  const handleSubmit = async (formData) => {
    const payload = {
      leave_type_id: Number(formData?.leave_type_id),
      annual_quota: Number(formData?.annual_quota),
      year: Number(formData?.year),
      carry_forward: Boolean(formData?.carry_forward),
    };

    const validationMessage = validatePolicy(payload);
    if (validationMessage) {
      toast.error(validationMessage);
      return;
    }

    setIsSubmitting(true);

    try {
      let response;
      if (editMode) {
        response = await editLeavePolicy(selectedPolicy.id, payload);
      } else {
        response = await addLeavePolicy(payload);
      }

      toast.success(response?.message || (editMode ? "Leave policy updated successfully." : "Leave policy created successfully."));
      setOpenForm(false);
      setEditMode(false);
      setSelectedPolicy(null);
      await loadLeavePolicies(selectedYear);
    } catch (error) {
      const message = error?.response?.data?.error || "Failed to save leave policy.";
      toast.error(message);
      if (error?.response?.status === 404) {
        await loadLeaveTypeOptions();
        await loadLeavePolicies(selectedYear);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // const handleDelete = async (id) => {
  //   const policyToDelete = leavePolicies.find((item) => item.id === id);
  //   if (!policyToDelete) {
  //     toast.error("Leave policy not found.");
  //     return;
  //   }

  //   const confirmed = window.confirm(
  //     `Remove the ${policyToDelete.leave_type || "leave policy"} policy for ${policyToDelete.year}? This action cannot be undone.`
  //   );

  //   if (!confirmed) {
  //     return;
  //   }

  //   try {
  //     const response = await deleteLeavePolicy(id);
  //     toast.success(response?.message || "Leave policy deleted successfully.");
  //     await loadLeavePolicies(selectedYear);
  //   } catch (error) {
  //     const message = error?.response?.data?.error || "Failed to delete leave policy.";
  //     toast.error(message);
  //     if (error?.response?.status === 404) {
  //       await loadLeavePolicies(selectedYear);
  //     }
  //   }
  // };

  const handleEdit = (policy) => {
    const record = {
      ...policy,
      leave_type_id: policy.leave_type_id,
      carry_forward: normalizeCarryForward(policy.carry_forward),
    };

    setSelectedPolicy(record);
    setEditMode(true);
    setOpenForm(true);
  };

  const handleAdd = () => {
    setSelectedPolicy({
      leave_type_id: "",
      annual_quota: "",
      year: new Date().getFullYear(),
      carry_forward: false,
    });
    setEditMode(false);
    setOpenForm(true);
  };

  return (
    <div className="container mt-4">
      {can("leave.manage.all") && <button className="btn btn-primary float-end mb-3" onClick={handleAdd}>
        + Add Leave Policy
      </button>}

      <LeavePolicyTable
        leavePolicies={leavePolicies}
        // deleteLeavePolicy={handleDelete}
        editLeavePolicy={handleEdit}
        searchTerm={searchTerm}
        onSearch={setSearchTerm}
        selectedYear={selectedYear}
        onYearChange={setSelectedYear}
        loading={loading}
        canManage={can("leave.manage.all")}
      />

      {openForm && (
        <LeavePolicyForm
          data={selectedPolicy}
          add={handleSubmit}
          close={() => setOpenForm(false)}
          editMode={editMode}
          leaveTypeOptions={leaveTypeOptions}
          isLoading={loadingTypes}
          isSubmitting={isSubmitting}
        />
      )}
    </div>
  );
};

export default LeavePolicy;