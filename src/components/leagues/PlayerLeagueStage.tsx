import "./playerLeague.css";

export function LeagueDateTile({ date }: { date: string | null }) {
  const parsed = date ? new Date(`${date}T12:00:00`) : null;
  return (
    <div className="league-date-tile" aria-hidden="true">
      <span>
        {parsed
          ? parsed.toLocaleDateString(undefined, { month: "short" })
          : "Date"}
      </span>
      <strong>{parsed ? parsed.getDate() : "TBA"}</strong>
    </div>
  );
}
