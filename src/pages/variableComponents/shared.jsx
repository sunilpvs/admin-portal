export const errorMessage = (error) =>
  error?.response?.data?.error || error?.response?.data?.message || error?.message || "Request failed. Please try again.";

export const monthPeriod = (month) => month ? `${month}-01` : "";

export const formatPeriod = (period) => {
  if (!period) return "—";
  const match = String(period).match(/^(\d{4})-(\d{2})(?:-\d{2})?$/);
  if (!match || Number(match[2]) < 1 || Number(match[2]) > 12) return String(period);
  return `${new Date(2000, Number(match[2]) - 1, 1).toLocaleString("en-IN", { month: "long" })}, ${match[1]}`;
};

export const formatDecimal = (value) => {
  if (value === null || value === undefined || value === "") return "—";
  const text = String(value);
  const match = text.match(/^(-?)(\d+)(?:\.(\d+))?$/);
  if (!match) return text;
  const fraction = (match[3] || "").padEnd(3, "0");
  const digits = `${match[2]}${fraction.slice(0, 2)}`.split("");
  if (fraction[2] >= "5") {
    let index = digits.length - 1;
    while (index >= 0 && digits[index] === "9") { digits[index] = "0"; index -= 1; }
    if (index < 0) digits.unshift("1");
    else digits[index] = String(Number(digits[index]) + 1);
  }
  const rounded = digits.join("");
  return `${match[1]}${rounded.slice(0, -2)}.${rounded.slice(-2)}`;
};

export const Modal = ({ title, onClose, children, size = "" }) => (
  <div className="modal d-block" tabIndex="-1" style={{ background: "rgba(0,0,0,0.5)", zIndex: 11001 }}>
    <div className={`modal-dialog modal-dialog-centered modal-dialog-scrollable ${size}`} role="dialog" aria-modal="true" aria-label={title}>
      <div className="modal-content text-dark">
        <div className="modal-header bg-light"><h5 className="modal-title fw-semibold">{title}</h5><button type="button" className="btn-close" aria-label="Close" onClick={onClose} /></div>
        {children}
      </div>
    </div>
  </div>
);

export const triggerDownload = ({ blob, filename }) => {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
};

