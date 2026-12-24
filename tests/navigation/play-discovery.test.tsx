import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { MemoryRouter, useLocation, useNavigate, type NavigateFunction } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import FindEvents from "@/pages/player/FindEvents";

const discover = vi.hoisted(() => vi.fn(() => ({ data: [], isLoading: false })));
vi.mock("@/hooks/useDiscoverEvents", () => ({ useDiscoverEvents: discover }));
vi.mock("@/components/events/UnifiedEventCard", () => ({ UnifiedEventCard: () => null }));

let view: ReactTestRenderer;
let navigate: NavigateFunction;
let params: URLSearchParams;

function Location() {
  navigate = useNavigate();
  params = new URLSearchParams(useLocation().search);
  return null;
}

function mount(path: string) {
  act(() => {
    view = create(
      <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Location /><FindEvents hideHeader />
      </MemoryRouter>,
    );
  });
}

function button(label: string) {
  return view.root.findAllByType("button").find((node) => node.children.includes(label))!;
}

afterEach(() => {
  act(() => view?.unmount());
  discover.mockClear();
});

it("combines play type and date and clears them together without losing other parameters", () => {
  mount("/player/play?source=home");
  act(() => button("Today").props.onClick());
  act(() => button("Open Play").props.onClick());
  expect(Object.fromEntries(params)).toEqual({ source: "home", when: "today", type: "open_play" });
  expect(discover).toHaveBeenLastCalledWith(expect.objectContaining({ eventType: "open_play", dateRange: "today" }));
  act(() => button("View all events").props.onClick());
  expect(Object.fromEntries(params)).toEqual({ source: "home" });
  expect(button("All").props["aria-pressed"]).toBe(true);
  expect(button("Any time").props["aria-pressed"]).toBe(true);
});

it("restores dates, type and search from a shared link and subsequent navigation", () => {
  mount("/player/play?when=this_week&type=clinic&q=all");
  expect(button("This week").props["aria-pressed"]).toBe(true);
  expect(button("Clinic").props["aria-pressed"]).toBe(true);
  expect(view.root.findByType("input").props.value).toBe("all");
  act(() => navigate("/player/play?when=this_month&type=round_robin&q=rally"));
  expect(button("This month").props["aria-pressed"]).toBe(true);
  expect(button("Round Robin").props["aria-pressed"]).toBe(true);
  expect(view.root.findByType("input").props.value).toBe("rally");
  act(() => button("Clear search").props.onClick());
  expect(Object.fromEntries(params)).toEqual({ when: "this_month", type: "round_robin" });
});
