import { useContext, useEffect, useState } from "react";
import "bootstrap/dist/css/bootstrap.min.css";
import { toast } from "react-hot-toast";
import LeaveTypeForm from "./LeaveTypeForm";
import LeaveTypeTable from "./LeaveTypeTable";
import {
  getLeaveTypes,
  addLeaveType,
  editLeaveType,
} from "../../services/hr/leaveTypeService";
import { AppContext } from "../../context/AppContext";

const VALID_NAME_REGEX = /^[A-Za-z0-9 ]+$/;

const LeaveType = () => {
  const { can } = useContext(AppContext);
  const [leaveTypes, setLeaveTypes] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(false);
  const [openForm, setOpenForm] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [selectedLeaveType, setSelectedLeaveType] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchLeaveTypes = async () => {
    setLoading(true);
    try {
      const response = await getLeaveTypes();
      setLeaveTypes(Array.isArray(response?.data) ? response.data : []);
    } catch (error) {
      const message = error?.response?.data?.error || "Failed to load leave types.";
      toast.error(message);
      setLeaveTypes([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLeaveTypes();
  }, []);

  const validateLeaveType = (name, description) => {
    const trimmedName = (name || "").trim();
    const trimmedDescription = (description || "").trim();

    if (!trimmedName) {
      return "Leave type name is required.";
    }

    if (!VALID_NAME_REGEX.test(trimmedName)) {
      return "Leave type name must contain only letters, digits, and spaces.";
    }

    if (!trimmedDescription) {
      return "Description is required.";
    }

    if (!VALID_NAME_REGEX.test(trimmedDescription)) {
      return "Description must contain only letters, digits, and spaces.";
    }

    return "";
  };

  const handleSubmit = async (formData) => {
    const payload = {
      leave_type_name: (formData?.leave_type_name || "").trim(),
      description: (formData?.description || "").trim(),
    };

    const validationMessage = validateLeaveType(payload.leave_type_name, payload.description);
    if (validationMessage) {
      toast.error(validationMessage);
      return;
    }

    setIsSubmitting(true);

    try {
      let response;
      if (editMode) {
        response = await editLeaveType(formData.id, payload);
      } else {
        response = await addLeaveType(payload);
      }

      toast.success(response?.message || (editMode ? "Leave type updated successfully." : "Leave type created successfully."));
      setOpenForm(false);
      setEditMode(false);
      setSelectedLeaveType(null);
      await fetchLeaveTypes();
    } catch (error) {
      const message = error?.response?.data?.error || "Failed to save leave type.";
      toast.error(message);
      if (error?.response?.status === 404) {
        await fetchLeaveTypes();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // const handleDelete = async (id) => {
  //   if (!window.confirm("This leave type may be referenced by leave policies. Do you want to continue?")) {
  //     return;
  //   }

  //   try {
  //     const response = await deleteLeaveType(id);
  //     toast.success(response?.message || "Leave type deleted successfully.");
  //     await fetchLeaveTypes();
  //   } catch (error) {
  //     const message = error?.response?.data?.error || "Failed to delete leave type.";
  //     toast.error(message);
  //     if (error?.response?.status === 404) {
  //       await fetchLeaveTypes();
  //     }
  //   }
  // };

  const handleEdit = (data) => {
    setSelectedLeaveType(data);
    setEditMode(true);
    setOpenForm(true);
  };

  const handleAdd = () => {
    setSelectedLeaveType({
      leave_type_name: "",
      description: "",
    });

    setEditMode(false);
    setOpenForm(true);
  };

  return (
    <div className="container mt-4">
      {can("leave.manage.all") && <button className="btn btn-primary float-end mb-3" onClick={handleAdd}>
        + Add Leave Type
      </button>}

      <LeaveTypeTable
        leaveTypes={leaveTypes}
        // deleteLeaveType={handleDelete}
        editLeaveType={handleEdit}
        searchTerm={searchTerm}
        onSearch={setSearchTerm}
        loading={loading}
        canManage={can("leave.manage.all")}
      />

      {openForm && (
        <LeaveTypeForm
          data={selectedLeaveType}
          add={handleSubmit}
          close={() => setOpenForm(false)}
          editMode={editMode}
          isSubmitting={isSubmitting}
        />
      )}
    </div>
  );
};

export default LeaveType;