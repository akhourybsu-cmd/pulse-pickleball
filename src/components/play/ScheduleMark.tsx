import { format } from "date-fns";

/** Live games use a doubles court. Future and past games show the local play date. */
export function ScheduleMark({ date, live, year }: { date: Date; live?: boolean; year?: boolean }) {
  if (live) return (
    <svg className="schedule-court" viewBox="0 0 56 40" fill="none" aria-hidden="true" focusable="false">
      <rect x="1" y="1" width="54" height="38" rx="9" fill="#144058" />
      <rect x="21" y="6" width="14" height="28" fill="#2d7e78" />
      <path d="M5 6H51V34H5ZM21 6V34M35 6V34M5 20H21M35 20H51" stroke="#d6f4f2" strokeOpacity=".69" />
      <path d="M28 4V36" stroke="white" strokeWidth="1.7" />
      <g fill="#ffdb64">
        <circle cx="16" cy="13" r="3" /><circle cx="11" cy="27" r="3" />
      </g>
      <g fill="#cbf6fa">
        <circle cx="42" cy="27" r="3" /><circle cx="45" cy="13" r="3" />
      </g>
    </svg>
  );
  return (
    <time className="schedule-date" dateTime={format(date, "yyyy-MM-dd")}>
      <span>{format(date, "MMM")}</span>
      <strong>{format(date, "d")}</strong>
      {year && <span>{format(date, "yyyy")}</span>}
    </time>
  );
}

export function RoundProgress({ current, total }: { current?: number | null; total?: number }) {
  if (!current || !total || !Number.isInteger(current) || !Number.isInteger(total)) return null;
  if (current < 1 || total < 2 || current > total || total > 20) return null;
  return (
    <span className="round-progress" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} data-stage={i + 1 === current ? "now" : i < current ? "past" : "next"} />
      ))}
    </span>
  );
}
