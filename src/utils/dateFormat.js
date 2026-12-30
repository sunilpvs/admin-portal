const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::\d{2})?)?/;
const MONTH_PATTERN = /^(\d{4})-(\d{2})/;

const validDateParts = (year, month, day) => {
  const numericYear = Number(year);
  const numericMonth = Number(month);
  const numericDay = Number(day);
  return (
    numericMonth >= 1 &&
    numericMonth <= 12 &&
    numericDay >= 1 &&
    numericDay <= new Date(numericYear, numericMonth, 0).getDate()
  );
};

const formatTimeParts = (hourValue, minuteValue) => {
  const hour = Number(hourValue);
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return "";
  const minute = Number(minuteValue);
  if (!Number.isInteger(minute) || minute < 0 || minute > 59) return "";
  const meridiem = hour >= 12 ? "PM" : "AM";
  const displayHour = String(hour % 12 || 12).padStart(2, "0");
  return `${displayHour}:${String(minute).padStart(2, "0")} ${meridiem}`;
};

export const formatDisplayDate = (value) => {
  if (!value) return "—";
  const match = DATE_PATTERN.exec(String(value));
  if (!match || !validDateParts(match[1], match[2], match[3])) return String(value);
  return `${match[3]}-${match[2]}-${match[1]}`;
};

export const formatDisplayTime = (value) => {
  if (!value) return "—";
  const match = String(value).match(/^(\d{1,2}):(\d{2})(?::\d{2})?/);
  return match ? formatTimeParts(match[1], match[2]) || String(value) : String(value);
};

export const formatDisplayDateTime = (value, options = {}) => {
  if (!value) return "—";

  if (options.timeZone) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) {
      const parts = Object.fromEntries(
        new Intl.DateTimeFormat("en-US", {
          timeZone: options.timeZone,
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        })
          .formatToParts(date)
          .filter((part) => part.type !== "literal")
          .map((part) => [part.type, part.value])
      );
      return `${parts.day}-${parts.month}-${parts.year} ${parts.hour}:${parts.minute} ${parts.dayPeriod}`;
    }
  }

  const match = DATE_PATTERN.exec(String(value));
  if (!match || !validDateParts(match[1], match[2], match[3])) return String(value);
  const date = `${match[3]}-${match[2]}-${match[1]}`;
  const time = match[4] !== undefined ? formatTimeParts(match[4], match[5]) : "";
  return time ? `${date} ${time}` : date;
};

export const formatDisplayMonth = (value) => {
  if (!value) return "—";
  const match = MONTH_PATTERN.exec(String(value));
  if (!match || Number(match[2]) < 1 || Number(match[2]) > 12) return String(value);
  const month = new Intl.DateTimeFormat("en-IN", { month: "long" }).format(
    new Date(2000, Number(match[2]) - 1, 1)
  );
  return `${month} ${match[1]}`;
};

export const formatDateReferences = (value) =>
  typeof value === "string"
    ? value.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (_, year, month, day) =>
        validDateParts(year, month, day) ? `${day}-${month}-${year}` : `${year}-${month}-${day}`
      )
    : value;
