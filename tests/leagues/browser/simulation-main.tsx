import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Routes, Route, useLocation, useNavigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "sonner";
import { PulseActivityBar } from "@/components/ui/pulse-activity";
import { ScrollManager } from "@/components/ScrollManager";
import AdminLeagueDetail from "@/pages/admin/AdminLeagueDetail";
import PlayerLeagueDetail from "@/pages/player/PlayerLeagueDetail";
import PlayerLeagues from "@/pages/player/PlayerLeagues";
import JoinLeagueByCode from "@/pages/player/JoinLeagueByCode";
import { QaAuth } from "./simulation-client";
import { ThemeProvider, useTheme } from "next-themes";
import "@/index.css";
const weekly = new URLSearchParams(window.location.search).has("weekly");
const organizerTab = weekly ? "sessions" : "ladder";
const client = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});
function Preview({
  state,
}: {
  state: { league: string; users: { id: string; name: string }[] };
}) {
  const [user, setUser] = useState(state.users[0].id);
  const [dark, setDark] = useState(false);
  const { setTheme } = useTheme();
  useEffect(() => {
    setTheme(dark ? 'dark' : 'light');
  }, [dark, setTheme]);
  const navigate = useNavigate();
  const location = useLocation();
  return (
    <QaAuth user={user}>
      <div data-qa-controls className="flex flex-wrap gap-2 bg-slate-900 p-3 text-xs text-white">
        <strong className="w-full">
          ISOLATED SIMULATION · real league rules · fictional players
        </strong>
        <button
          className="rounded border p-2"
          onClick={() => navigate("/player/leagues")}
        >
          League hub
        </button>
        <button
          className="rounded border p-2"
          onClick={() => setDark((value) => !value)}
          aria-pressed={dark}
        >
          Dark theme
        </button>
        <select
          aria-label="Simulated player"
          className="rounded border bg-slate-900 p-2"
          value={user}
          onChange={(event) => {
            const next = event.target.value;
            const index = state.users.findIndex((player) => player.id === next);
            client.clear();
            setUser(next);
            navigate(`/player/leagues/${state.league}${index < 2 ? `/manage?tab=${organizerTab}` : ""}`);
          }}
        >
          {state.users.map((player) => <option key={player.id} value={player.id}>{player.name}</option>)}
        </select>
        <output className="sr-only" data-testid="league-path">{location.pathname}{location.search}{location.hash}</output>
      </div>
      <ScrollManager />
      <Routes>
        <Route path="/player/leagues" element={<PlayerLeagues />} />
        <Route
          path="/player/leagues/join/:code"
          element={<JoinLeagueByCode />}
        />
        <Route
          path="/player/leagues/:leagueId/manage"
          element={<AdminLeagueDetail />}
        />
        <Route
          path="/player/leagues/:leagueId"
          element={<PlayerLeagueDetail />}
        />
      </Routes>
      <Toaster />
      <PulseActivityBar />
    </QaAuth>
  );
}
fetch("/__league-sim")
  .then((res) => res.json())
  .then((data) => ({ ...data, league: weekly ? data.weeklyLeague : data.league }))
  .then((state) =>
    createRoot(document.getElementById("root")!).render(
      <QueryClientProvider client={client}>
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
        <TooltipProvider>
          <MemoryRouter
            initialEntries={[
              `/player/leagues/${state.league}/manage?tab=${organizerTab}`,
            ]}
          >
            <Preview state={state} />
          </MemoryRouter>
        </TooltipProvider>
        </ThemeProvider>
      </QueryClientProvider>
    )
  );
