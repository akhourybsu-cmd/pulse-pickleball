import React, { useState } from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { MemoryRouter, Outlet, Route, Routes, useNavigate } from "react-router-dom";
import { afterEach, beforeEach, expect, it } from "vitest";
import { PageTransition, RouteMotionProvider } from "@/components/layout/PageTransition";

let view: ReactTestRenderer;
let navigate: ReturnType<typeof useNavigate>;
let refresh: () => void;
let instances: number;

function Screen() {
  const [id] = useState(() => ++instances);
  return <div data-instance={id} />;
}

function Harness() {
  navigate = useNavigate();
  const [, update] = useState(0);
  refresh = () => update((n) => n + 1);
  return (
    <RouteMotionProvider>
      <Routes>
        <Route path="/player" element={<PageTransition><Outlet /></PageTransition>}>
          <Route path="*" element={<Screen />} />
        </Route>
        <Route path="/round-robin/create" element={<PageTransition><Screen /></PageTransition>} />
      </Routes>
    </RouteMotionProvider>
  );
}

beforeEach(() => {
  instances = 0;
  act(() => {
    view = create(
      <MemoryRouter initialEntries={["/player/dashboard"]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Harness />
      </MemoryRouter>,
    );
  });
});

afterEach(() => { act(() => view.unmount()); });

function scene() {
  const pages = view.root.findAll((node) => node.props["data-page-motion"] !== undefined);
  expect(pages).toHaveLength(1);
  return pages[0];
}

it("keeps the same entrance and page state across refreshes, filters and hash changes", () => {
  expect(scene().props["data-page-motion"]).toBe("none");
  act(() => navigate("/player/matches"));
  const matches = scene();
  expect(matches.props["data-page-motion"]).toBe("primary-tab");
  expect(matches.props["data-direction"]).toBe(1);
  act(refresh);
  act(() => navigate("/player/matches?tab=pending#recent", { replace: true }));
  expect(scene()).toBe(matches);
  expect(scene().props["data-page-motion"]).toBe("primary-tab");
  expect(scene().props["data-direction"]).toBe(1);
  expect(instances).toBe(2);
  act(() => navigate("/player/dashboard"));
  expect(scene().props["data-direction"]).toBe(-1);
});

it("keeps the destination through rapid switches and a return from a separate route tree", () => {
  act(() => navigate("/player/profile"));
  act(() => navigate("/player/community"));
  expect(scene().props["data-direction"]).toBe(-1);
  act(() => navigate("/round-robin/create"));
  expect(scene().props["data-page-motion"]).toBe("open-setup");
  act(() => navigate(-1));
  expect(scene().props["data-page-motion"]).toBe("return");
  act(() => navigate("/player/matches/new"));
  expect(scene().props["data-page-motion"]).toBe("open-setup");
  act(() => navigate("/player/matches", { replace: true }));
  expect(scene().props["data-page-motion"]).toBe("return");
});
