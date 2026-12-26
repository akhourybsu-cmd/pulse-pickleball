import { useLocation, useNavigate } from "react-router-dom";
import type { LeagueSession } from "@/lib/leagues/types";

export function useLeagueSessionFilter(sessions: LeagueSession[]) {
  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(location.search);
  const id = params.get("session");
  const selected = sessions.find((session) => session.id === id);
  function select(sessionId?: string) {
    const next = new URLSearchParams(location.search);
    if (sessionId) next.set("session", sessionId);
    else next.delete("session");
    next.delete("review");
    navigate(
      { pathname: location.pathname, search: next.toString(), hash: location.hash },
      { replace: true, state: location.state, preventScrollReset: true }
    );
  }
  return { selected, select };
}
