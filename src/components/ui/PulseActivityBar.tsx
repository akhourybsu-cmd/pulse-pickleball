import { cn } from "@/lib/utils";
import { useTasks } from "./pulse-activity";

/** Mount once near the app root. */
export function PulseActivityBar() {
  const all = useTasks();
  const task = all[all.length - 1];

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[70] flex justify-center px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      {task && (
          <div
            key={task.id}
            className="pulse-activity-enter w-full max-w-sm rounded-2xl border border-border/70 bg-background/85 px-4 py-3 shadow-lg backdrop-blur-xl"
            role="status"
            aria-live="polite"
          >
            <div className="flex items-center gap-2.5">
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  task.phase === "error" ? "bg-destructive" : "bg-primary",
                  task.phase === "running" && "animate-pulse",
                )}
                aria-hidden
              />
              <span className="min-w-0 flex-1 truncate text-[13px] font-semibold tracking-tight">
                {task.phase === "error"
                  ? "Something went wrong"
                  : task.phase === "done"
                    ? task.doneLabel ?? "Done"
                    : task.label}
              </span>
            </div>

            {/* Heartbeat track */}
            <div className="relative mt-2.5 h-1.5 overflow-hidden rounded-full bg-muted">
              {task.phase === "running" ? (
                <div className="pulse-activity-sweep absolute inset-y-0 w-1/2 rounded-full bg-gradient-to-r from-transparent via-primary to-transparent" />
              ) : (
                <div
                  className={cn(
                    "pulse-activity-complete absolute inset-y-0 left-0 rounded-full",
                    task.phase === "error" ? "bg-destructive" : "bg-primary",
                  )}
                />
              )}
            </div>
          </div>
      )}
    </div>
  );
}
