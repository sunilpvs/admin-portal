import { useRef, useState } from "react";
import PropTypes from "prop-types";
import { toast } from "react-hot-toast";
import { saveAs } from "file-saver";
import {
  downloadIncrementTemplate,
  importSalaryExcel,
} from "../../services/hr/salaryService";
import SalaryImportReport from "./SalaryImportReport";

const ACCEPTED_TYPES = [
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-excel",
];

const isExcelFile = (file) => {
  if (!file) return false;
  const extension = file.name.split(".").pop()?.toLowerCase();
  return (
    extension === "xlsx" ||
    extension === "xls" ||
    ACCEPTED_TYPES.includes(file.type)
  );
};

const getErrorMessage = (error, fallback) =>
  error?.response?.data?.message ||
  error?.response?.data?.error ||
  (error?.response?.data?.errors
    ? typeof error.response.data.errors === "string"
      ? error.response.data.errors
      : JSON.stringify(error.response.data.errors)
    : fallback);

const getImportRowErrors = (result) =>
  Object.values(result?.errors || {}).reduce(
    (rows, value) => (Array.isArray(value) ? rows.concat(value) : rows),
    []
  );

const SalaryImportModal = ({ close, onImportComplete }) => {
  const fileInputRef = useRef(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isDownloadingTemplate, setIsDownloadingTemplate] = useState(false);
  const [importResult, setImportResult] = useState(null);

  const title = "Import Increments";

  const handleDownloadTemplate = async () => {
    if (isDownloadingTemplate) return;

    setIsDownloadingTemplate(true);
    const toastId = toast.loading("Downloading template...");

    try {
      const { blob, filename, contentType } = await downloadIncrementTemplate();

      const file = new Blob([blob], {
        type:
          contentType ||
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });

      saveAs(file, filename);
      toast.success("Template downloaded successfully", { id: toastId });
    } catch (error) {
      console.error("Template download failed:", error);
      toast.error(getErrorMessage(error, "Failed to download template."), {
        id: toastId,
      });
    } finally {
      setIsDownloadingTemplate(false);
    }
  };

  const handleFileSelection = (file) => {
    if (!file) return;

    if (!isExcelFile(file)) {
      toast.error("Please upload a valid Excel file (.xlsx or .xls).");
      return;
    }

    setSelectedFile(file);
    setImportResult(null);
    toast.success(`File "${file.name}" ready for import.`);
  };

  const handleInputChange = (event) => {
    handleFileSelection(event.target.files?.[0]);
    event.target.value = "";
  };

  const handleDragOver = (event) => {
    event.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (event) => {
    event.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setIsDragging(false);
    handleFileSelection(event.dataTransfer.files?.[0]);
  };

  const handleRemoveFile = () => {
    setSelectedFile(null);
    setImportResult(null);
  };

  const handleImport = async () => {
    if (!selectedFile || isImporting) return;

    const formData = new FormData();
    formData.append("file", selectedFile);

    setIsImporting(true);
    setImportResult(null);

    try {
      const result = await importSalaryExcel(formData);

      setImportResult(result);
      const rowErrors = getImportRowErrors(result);
      if (rowErrors.length > 0) {
        const errorCount = rowErrors.length;
        toast.error(
          `${result.message || "Import completed."} ${errorCount} affected ${
            errorCount === 1 ? "row was" : "rows were"
          } skipped.`
        );
      } else {
        toast.success(result.message || "Data imported successfully.");
      }
      onImportComplete?.();
    } catch (error) {
      console.error("Salary import failed:", error);
      const message = getErrorMessage(error, "Failed to import data.");
      toast.error(message);
      setImportResult({ message, errors: {} });
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div
      className="modal d-block"
      tabIndex="-1"
      style={{ background: "rgba(0,0,0,0.5)" }}
    >
      <div className="modal-dialog modal-dialog-centered modal-lg">
        <div className="modal-content">
          <div className="modal-header bg-light">
            <h5 className="modal-title fw-semibold">{title}</h5>
            <button
              type="button"
              className="btn-close"
              onClick={close}
              disabled={isImporting}
            ></button>
          </div>

          <div className="modal-body">
            <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-3">
              <p className="text-muted mb-0">
                Upload the filled Excel template to bulk create salary increments.
                Supported formats: <strong>.xlsx</strong>, <strong>.xls</strong>
              </p>
              <button
                type="button"
                className="btn btn-outline-secondary btn-sm text-nowrap"
                onClick={handleDownloadTemplate}
                disabled={isDownloadingTemplate}
              >
                {isDownloadingTemplate ? "Downloading..." : "Download Template"}
              </button>
            </div>

            <div
              className={`border rounded-3 p-4 text-center ${
                isDragging ? "border-primary bg-primary bg-opacity-10" : "border-secondary"
              }`}
              style={{
                borderStyle: "dashed",
                cursor: isImporting ? "not-allowed" : "pointer",
                transition: "all 0.2s ease",
              }}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => !isImporting && fileInputRef.current?.click()}
            >
              <div className="mb-2">
                <span style={{ fontSize: "2rem" }}>📄</span>
              </div>
              <h6 className="mb-1">Drag &amp; drop your Excel file here</h6>
              <p className="text-muted mb-3">or</p>
              <button
                type="button"
                className="btn btn-outline-primary btn-sm"
                disabled={isImporting}
                onClick={(event) => {
                  event.stopPropagation();
                  fileInputRef.current?.click();
                }}
              >
                Browse from computer
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                hidden
                onChange={handleInputChange}
              />
            </div>

            {selectedFile && (
              <div className="alert alert-light border d-flex justify-content-between align-items-center mt-3 mb-0">
                <div>
                  <strong>{selectedFile.name}</strong>
                  <div className="text-muted small">
                    {(selectedFile.size / 1024).toFixed(1)} KB
                  </div>
                </div>
                {!isImporting && (
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-danger"
                    onClick={handleRemoveFile}
                  >
                    Remove
                  </button>
                )}
              </div>
            )}

            {isImporting && (
              <div className="mt-4">
                <div className="d-flex justify-content-between mb-2">
                  <span className="text-primary fw-semibold">Importing...</span>
                  <span className="text-muted small">Please wait</span>
                </div>
                <div className="progress" style={{ height: "8px" }}>
                  <div
                    className="progress-bar progress-bar-striped progress-bar-animated bg-primary"
                    role="progressbar"
                    style={{ width: "100%" }}
                  ></div>
                </div>
              </div>
            )}

            {importResult && !isImporting && (
              <SalaryImportReport
                message={importResult.message}
                errors={importResult.errors}
              />
            )}
          </div>

          <div className="modal-footer bg-light">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={close}
              disabled={isImporting}
            >
              {importResult ? "Close" : "Cancel"}
            </button>
            <button
              type="button"
              className={`btn ${selectedFile ? "btn-success" : "btn-outline-success"}`}
              onClick={handleImport}
              disabled={!selectedFile || isImporting}
            >
              Import
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

SalaryImportModal.propTypes = {
  close: PropTypes.func.isRequired,
  onImportComplete: PropTypes.func,
};

export default SalaryImportModal;
