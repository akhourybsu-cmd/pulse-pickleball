import "./playerLeague.css";

export function leagueSessionTime(time: string | null) {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d(?:\.\d+)?)?$/.exec(time ?? "");
  if (!match) return "Time to be announced";
  const [, hour, minute] = match;
  return new Date(2000, 0, 1, Number(hour), Number(minute)).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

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
