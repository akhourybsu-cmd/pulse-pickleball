import { useEffect, useState } from "react";

/**
 * PULSE activity bar — a bottom-anchored heartbeat/progress graphic that
 * signals "work is happening" for operations that take a beat (adding a
 * player, regenerating rounds, substituting, saving scores).
 *
 * Replaces the "silence then a stack of toasts" experience: the bar sweeps
 * while the task runs, then snaps to a full, brighter bar for a moment when
 * the task completes so the user sees the finish.
 */

type Phase = "running" | "done" | "error";

interface Task {
  id: number;
  label: string;
  phase: Phase;
  doneLabel?: string;
}

let seq = 0;
let tasks: Task[] = [];
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

export function useTasks(): Task[] {
  const [snapshot, setSnapshot] = useState<Task[]>(tasks);
  useEffect(() => {
    const l = () => setSnapshot([...tasks]);
    listeners.add(l);
    l();
    return () => {
      listeners.delete(l);
    };
  }, []);
  return snapshot;
}

/** Start a pulse task manually. Call the returned finisher when done. */
export function startPulseActivity(label: string) {
  const id = ++seq;
  tasks = [...tasks, { id, label, phase: "running" }];
  emit();
  let settled = false;
  const settle = (phase: Phase, doneLabel?: string) => {
    if (settled) return;
    settled = true;
    tasks = tasks.map((t) => (t.id === id ? { ...t, phase, doneLabel } : t));
    emit();
    setTimeout(() => {
      tasks = tasks.filter((t) => t.id !== id);
      emit();
    }, phase === "error" ? 1400 : 900);
  };
  return {
    done: (doneLabel?: string) => settle("done", doneLabel),
    fail: (doneLabel?: string) => settle("error", doneLabel),
  };
}

/**
 * Wrap an async operation with the pulse bar.
 * `doneLabel` is shown briefly on the completed bar.
 */
export async function withPulseActivity<T>(
  label: string,
  fn: () => Promise<T>,
  doneLabel?: string | ((result: T) => string),
): Promise<T> {
  const handle = startPulseActivity(label);
  try {
    const result = await fn();
    handle.done(typeof doneLabel === "function" ? doneLabel(result) : doneLabel);
    return result;
  } catch (e) {
    handle.fail();
    throw e;
  }
}
