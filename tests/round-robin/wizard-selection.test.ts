import { describe, expect, it } from "vitest";
import {
  hasNamedRoster, wizardEventDetails, wizardSchedule, type WizardFormData,
} from "../../src/components/round-robin/wizard/hooks/useWizardSteps";

const draft: WizardFormData = {
  eventName: "Friday lights", eventMode: "immediate", format: "open",
  eventDate: "2027-07-09T23:30", startTime: "23:30", registrationDeadline: "2027-07-09T20:00",
  locationId: "", locationLabel: " Riverside ", cityLabel: " Boston, MA ", cityPlaceId: "",
  playerInputMethod: "add", playerCount: 12, maxPlayers: 16,
  selectedPlayers: ["Jo", "Alex", "Sam", "Kelly"].map(id => ({ id, full_name: id, display_name: id })),
  courtCount: 2, gamesPerPlayer: 4, equalGames: true,
  isPublished: false, isInviteOnly: false, groupVisibility: "personal", groupId: null,
  ratingEligible: true, ratingType: "league", notes: "", allowGuests: false,
};

describe("round robin review and creation", () => {
  it("uses the selected roster only while picking named players", () => {
    expect(hasNamedRoster(draft)).toBe(true);
    expect(wizardSchedule(draft)).toMatchObject({ playerCount: 4, projectedRounds: 4 });
    const byCount = { ...draft, playerInputMethod: "count" as const };
    expect(hasNamedRoster(byCount)).toBe(false);
    expect(wizardSchedule(byCount)).toEqual({ playerCount: 12, creationPlan: null, projectedRounds: 6 });
    const registration = { ...draft, eventMode: "open_registration" as const };
    expect(hasNamedRoster(registration)).toBe(false);
    expect(wizardSchedule(registration)).toEqual({ playerCount: 16, creationPlan: null, projectedRounds: 8 });
  });

  it("keeps the local calendar day, chosen time and complete location", () => {
    const today = new Date(2027, 6, 8, 23, 55);
    expect(wizardEventDetails(draft, today)).toEqual({
      date: "2027-07-08", start_time: "23:30", location: "Riverside · Boston, MA",
    });
    expect(wizardEventDetails({ ...draft, eventMode: "open_registration" }, today)).toEqual({
      date: "2027-07-09", start_time: "23:30", location: "Riverside · Boston, MA",
    });
  });
});
