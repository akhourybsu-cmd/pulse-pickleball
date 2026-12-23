/** A court diagram for roster and rotation previews. Slots are grouped by team. */
export function DoublesCourt({ slots, className = "" }: { slots?: boolean[]; className?: string }) {
  return (
    <span className={`doubles-court ${className}`} aria-hidden="true">
      {[0, 1, 2, 3].map((index) => (
        <span key={index} data-empty={slots && !slots[index] ? "" : undefined} />
      ))}
    </span>
  );
}
