import { useLayoutEffect, useRef, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

/** Local views keep one clear, scrollable selection without resembling primary actions. */
export function VenueAdminSubnav<T extends string>({
  label,
  value,
  items,
  onChange,
  children,
}: {
  label: string;
  value: T;
  items: readonly { value: T; label: string; icon?: LucideIcon }[];
  onChange: (value: T) => void;
  children?: ReactNode;
}) {
  const list = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const bar = list.current;
    const current = bar?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!bar || !current || bar.scrollWidth <= bar.clientWidth) return;
    const reveal = () => {
      const parent = bar.getBoundingClientRect();
      const item = current.getBoundingClientRect();
      if (item.left < parent.left || item.right > parent.right) {
        bar.scrollLeft += item.left - parent.left - (parent.width - item.width) / 2;
      }
    };
    reveal();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(reveal);
    observer.observe(bar);
    return () => observer.disconnect();
  }, [value]);
  return (
    <div className="venue-admin-subnav-row">
      <nav ref={list} aria-label={label} className="venue-admin-subnav">
        {items.map((item) => (
          <button
            key={item.value}
            type="button"
            aria-current={item.value === value ? "page" : undefined}
            onClick={() => onChange(item.value)}
          >
            {item.icon && (
              <item.icon aria-hidden className="h-4 w-4 shrink-0" />
            )}
            {item.label}
          </button>
        ))}
      </nav>
      {children && (
        <div className="flex flex-wrap items-center gap-2">{children}</div>
      )}
    </div>
  );
}
