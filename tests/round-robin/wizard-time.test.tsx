import React, { useState } from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { expect, it } from "vitest";
import { DateTimeStep } from "@/components/round-robin/wizard/steps/DateTimeStep";
import { registrationTimingIssue, DEFAULT_DEADLINE, type DeadlinePreset } from "@/components/round-robin/wizard/hooks/useWizardSteps";

function PlannedEvent() {
  const [date, setDate] = useState("2027-01-18T10:00");
  const [time, setTime] = useState("10:00");
  const [deadline, setDeadline] = useState("2027-01-18T08:00");
  const [preset, setPreset] = useState<DeadlinePreset | null>(() => JSON.parse(JSON.stringify(DEFAULT_DEADLINE)));
  return (
    <DateTimeStep
      eventMode="open_registration"
      eventDate={date}
      onEventDateChange={setDate}
      startTime={time}
      onStartTimeChange={setTime}
      registrationDeadline={deadline}
      onRegistrationDeadlineChange={setDeadline}
      deadlinePreset={preset}
      onDeadlinePresetChange={setPreset}
    />
  );
}

it("moves registration presets with the start time and preserves a custom cutoff", () => {
  let view!: ReactTestRenderer;
  act(() => { view = create(<PlannedEvent />); });
  const input = (id: string) => view.root.findAllByType("input").find(node => node.props.id === id)!;
  const press = (label: string) => act(() => {
    view.root.findAllByType("button").find(node => node.children.includes(label))!.props.onClick();
  });
  const change = (id: string, value: string) => act(() => {
    input(id).props.onChange({ target: { value } });
  });
  try {
    // Reloading a draft retains values, but creates a new object instance.
    const preset = view.root.findAllByType("button").find(node => node.children.includes("2 hours before"));
    expect(preset?.props["aria-pressed"]).toBe(true);
    press("7 PM");
    expect(input("rr-deadline").props.value).toBe("2027-01-18T17:00");
    change("rr-start-time", "");
    expect(input("rr-deadline").props.value).toBe("");
    change("rr-start-time", "23:30");
    press("Day before");
    expect(input("rr-deadline").props.value).toBe("2027-01-17T23:30");
    change("rr-deadline", "2027-01-17T12:00");
    press("8 PM");
    expect(input("rr-deadline").props.value).toBe("2027-01-17T12:00");
  } finally {
    act(() => view.unmount());
  }
});

it("checks restored deadlines against the submitted local time and current clock", () => {
  const draft = { eventDate: "2028-02-29T19:00", startTime: "19:00", registrationDeadline: "2028-02-29T17:00" };
  const now = new Date("2028-02-29T16:59").getTime();
  expect(registrationTimingIssue(draft, now)).toBeNull();
  expect(registrationTimingIssue(draft, now + 60000)).toMatch(/passed/);
  expect(registrationTimingIssue({ ...draft, startTime: "18:00" }, now)).toMatch(/start time/);
  for (const registrationDeadline of ["", "invalid", "2028-02-30T11:00", "2028-02-29T19:00"]) {
    expect(registrationTimingIssue({ ...draft, registrationDeadline }, now)).toBeTruthy();
  }
});
