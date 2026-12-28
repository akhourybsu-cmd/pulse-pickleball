import { useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useCourtSession } from "@/hooks/useCourtSession";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Users, Clock, Trophy, Lock } from "lucide-react";

export default function Kiosk() {
  const [params] = useSearchParams();
  const id = params.get("session");
  const { board, denied, loading, failed, refetch } = useCourtSession(id, true);
  const [currentTime, setCurrentTime] = useState(new Date());
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (!id || failed || denied) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-5 p-6 text-center">
        <Lock className="h-16 w-16 text-primary" />
        <h1 className="text-2xl font-bold" role="alert">
          {!id ? "Choose a session first" : denied ? "Only the session organizer can open this kiosk" : "Couldn’t refresh the kiosk"}
        </h1>
        {failed && <button className="rounded-xl bg-primary px-6 py-3 text-primary-foreground" onClick={() => void refetch()}>Retry</button>}
        <Link className="p-3 underline" to={id ? "/session/queue?" + new URLSearchParams({ session: id }) : "/session/queue"}>
          Open session queue
        </Link>
      </main>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-muted-foreground">Loading kiosk...</p>
      </div>
    );
  }

  if (!board) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary/10 to-secondary/10">
        <div className="text-center">
          <Trophy className="w-24 h-24 mx-auto mb-4 text-primary" />
          <h1 className="text-2xl font-bold sm:text-4xl mb-2">No Active Session</h1>
          <p className="text-xl text-muted-foreground">Waiting for session to start...</p>
        </div>
      </div>
    );
  }

  const { session, matchTickets, queueEntries, checkIns } = board;
  const liveMatches = matchTickets.filter(t => t.status === "live");
  const onDeckMatches = matchTickets.filter(t => t.status === "on-deck");
  const getPlayerName = (player: { display_name: string | null; full_name: string }) =>
    player.display_name || player.full_name;

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary/5 to-secondary/10 p-4 [overflow-wrap:anywhere] sm:p-8">
      {/* Header */}
      <div className="mb-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold mb-2 sm:text-5xl">{session.name}</h1>
            <p className="text-2xl text-muted-foreground">{session.courts?.name || "Court session"}</p>
          </div>
          <div className="text-right">
            <div className="text-2xl font-bold sm:text-4xl">
              {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </div>
            <div className="text-xl text-muted-foreground flex items-center justify-end gap-2 mt-2">
              <Users className="w-6 h-6" />
              {checkIns.length} Players Checked In
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
        {/* Left Column - On Court */}
        <div className="xl:col-span-2 space-y-6">
          <div className="flex items-center gap-3 mb-4">
            <Trophy className="w-8 h-8 text-primary" />
            <h2 className="text-2xl font-bold sm:text-4xl">On Court</h2>
          </div>
          
          {liveMatches.length === 0 ? (
            <Card className="border-2">
              <CardContent className="p-6 text-center sm:p-12">
                <p className="text-2xl text-muted-foreground">No active matches</p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-6">
              {liveMatches.map((ticket) => (
                <Card key={ticket.id} className="border-4 border-primary shadow-lg">
                  <CardContent className="p-4 sm:p-8">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
                      <div className="flex items-center gap-3">
                        <div className="w-16 h-16 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-3xl font-bold">
                          {ticket.court_number}
                        </div>
                        <span className="text-3xl font-bold">Court {ticket.court_number}</span>
                      </div>
                      <Badge variant="default" className="text-xl px-6 py-2">
                        PLAYING
                      </Badge>
                    </div>
                    <div className="grid grid-cols-2 gap-3 sm:gap-8">
                      <div className="space-y-3">
                        <p className="text-xl font-semibold text-muted-foreground">Team 1</p>
                        <p className="text-base font-bold sm:text-2xl">{getPlayerName(ticket.team1_player1)}</p>
                        <p className="text-base font-bold sm:text-2xl">{getPlayerName(ticket.team1_player2)}</p>
                      </div>
                      <div className="space-y-3">
                        <p className="text-xl font-semibold text-muted-foreground">Team 2</p>
                        <p className="text-base font-bold sm:text-2xl">{getPlayerName(ticket.team2_player1)}</p>
                        <p className="text-base font-bold sm:text-2xl">{getPlayerName(ticket.team2_player2)}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {/* On Deck */}
          {onDeckMatches.length > 0 && (
            <div className="mt-8">
              <div className="flex items-center gap-3 mb-4">
                <Clock className="w-8 h-8 text-orange-500" />
                <h2 className="text-2xl font-bold sm:text-4xl">On Deck</h2>
              </div>
              <div className="space-y-4">
                {onDeckMatches.map((ticket) => (
                  <Card key={ticket.id} className="border-2 border-orange-500">
                    <CardContent className="p-6">
                      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                        <span className="text-2xl font-bold">Court {ticket.court_number}</span>
                        <Badge variant="secondary" className="text-lg px-4 py-1">
                          Next Up
                        </Badge>
                      </div>
                      <div className="grid grid-cols-2 gap-6 text-lg">
                        <div>
                          <p className="font-medium text-muted-foreground mb-2">Team 1</p>
                          <p>{getPlayerName(ticket.team1_player1)}</p>
                          <p>{getPlayerName(ticket.team1_player2)}</p>
                        </div>
                        <div>
                          <p className="font-medium text-muted-foreground mb-2">Team 2</p>
                          <p>{getPlayerName(ticket.team2_player1)}</p>
                          <p>{getPlayerName(ticket.team2_player2)}</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Column - Queue */}
        <div className="space-y-6">
          <div className="flex items-center gap-3 mb-4">
            <Users className="w-8 h-8 text-blue-500" />
            <h2 className="text-2xl font-bold sm:text-4xl">Queue</h2>
            <Badge variant="outline" className="text-2xl px-4 py-2 ml-auto">
              {queueEntries.length}
            </Badge>
          </div>

          <Card className="border-2">
            <CardContent className="p-6">
              {queueEntries.length === 0 ? (
                <p className="text-xl text-muted-foreground text-center py-8">
                  Queue is empty
                </p>
              ) : (
                <div className="space-y-3">
                  {queueEntries.slice(0, 12).map((entry, index) => (
                    <div
                      key={entry.id}
                      className={`flex items-center gap-4 p-4 rounded-lg ${
                        index < 4 ? 'bg-blue-50 dark:bg-blue-950/30' : 'bg-secondary/30'
                      }`}
                    >
                      <div className="w-12 h-12 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xl font-bold">
                        {index + 1}
                      </div>
                      <div className="flex-1">
                        <p className="text-xl font-semibold">
                          {entry.profiles.display_name || entry.profiles.full_name}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          Rating: {entry.profiles.current_rating?.toFixed(2) ?? "—"}
                        </p>
                      </div>
                    </div>
                  ))}
                  {queueEntries.length > 12 && (
                    <p className="text-center text-muted-foreground pt-4">
                      +{queueEntries.length - 12} more waiting
                    </p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
