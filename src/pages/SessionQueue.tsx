import { useReturnNavigation } from "@/hooks/useReturnNavigation";
import { useCourtSession } from "@/hooks/useCourtSession";
import { useSingleAction } from "@/hooks/useSingleAction";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Trophy } from "lucide-react";
import { Footer } from "@/components/Footer";
import { PageHeader } from "@/components/PageHeader";
import { WhosUpBoard } from "@/components/court/WhosUpBoard";
import { SessionQRCode } from "@/components/court/SessionQRCode";
import { QueueBoxSystem } from "@/components/court/QueueBoxSystem";

export default function SessionQueue() {
  const back = useReturnNavigation("/player/dashboard", "Home");
  const [searchParams] = useSearchParams();
  const { toast } = useToast();
  const { loading, board, refetch, failed, userId } = useCourtSession(searchParams.get("session"));
  const { run, busy } = useSingleAction();
  if (loading) {
    return <p className="grid min-h-dvh place-items-center" role="status">Loading session…</p>;
  }
  if (failed) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        <p role="alert">Couldn’t refresh the queue. Check your connection and try again.</p>
        <Button onClick={() => void refetch()}>Retry</Button>
        <Button variant="outline" onClick={back.goBack}>{back.label}</Button>
      </main>
    );
  }
  if (!board || !userId) {
    return (
      <div className="min-h-screen flex flex-col">
        <PageHeader userId={userId} />
        <div className="flex-1 flex items-center justify-center">
          <Card className="max-w-md">
            <CardHeader>
              <CardTitle>No Active Session</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground mb-4">
                There are no active sessions at the moment. Check back later or contact an admin.
              </p>
              <Button onClick={back.goBack} className="w-full">
                Back to {back.label}
              </Button>
            </CardContent>
          </Card>
        </div>
        <Footer />
      </div>
    );
  }

  const { session, checkIns, queueEntries, matchTickets } = board;
  const checkedIn = checkIns.find(row => row.player_id === userId);
  const entry = queueEntries.find(row => row.player_id === userId);

  function changeQueue(work: () => Promise<void>, title: string, description: string) {
    return run(async () => {
      try {
        await work();
        toast({ title, description });
      } catch (error) {
        toast({ title: "Couldn’t update the queue", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" });
      } finally {
        await refetch();
      }
    });
  }
  const handleCheckIn = () => changeQueue(async () => {
    const { error } = await supabase.from("check_ins").insert({
      session_id: session.id, player_id: userId, status: "active",
    });
    if (error) throw error;
  }, "Checked In!", "You're checked in to the session");

  const handleJoinBox = (box: number) => changeQueue(async () => {
    const { error } = await supabase.from("queue_entries").insert({
      session_id: session.id, player_id: userId, status: "waiting", box_number: box,
    });
    if (error) throw error;
  }, "Joined Box!", "You're now in Box " + box);

  async function leaveQueue() {
    if (!entry) return;
    const { error } = await supabase.from("queue_entries").delete()
      .eq("id", entry.id).eq("player_id", userId).eq("status", "waiting");
    if (error) throw error;
  }

  const handleCheckOut = () => changeQueue(async () => {
    // A failed queue removal must leave the player checked in and able to retry.
    await leaveQueue();
    const { error } = await supabase.from("check_ins").delete()
      .eq("id", checkedIn!.id).eq("player_id", userId);
    if (error) throw error;
  }, "Checked Out", "You've been removed from the session");

  const handleLeaveBox = () => changeQueue(leaveQueue, "Left Box", "You've been removed from the box");

  return (
    <div className="min-h-screen flex flex-col">
      <PageHeader userId={userId} />

      <div className="flex-1 container mx-auto px-4 py-8 space-y-6">
        {/* Session Header + Actions */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2 rounded-2xl border-2 shadow-lg">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Trophy className="h-5 w-5 text-primary" />
                {session.name}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-muted-foreground">Facility</p>
                  <p className="font-semibold">{session.courts?.name || "Court session"}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Courts</p>
                  <p className="font-semibold">{session.num_courts}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Start Time</p>
                  <p className="font-semibold">{session.start_time}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Checked In</p>
                  <p className="font-semibold">{checkIns.length}</p>
                </div>
              </div>
              
              {!checkedIn ? (
                <Button disabled={busy} onClick={handleCheckIn} className="w-full">
                  Check In
                </Button>
              ) : (
                <div className="space-y-2">
                  <div className="bg-primary/10 p-4 rounded-lg text-center">
                    <p className="text-sm font-medium text-primary">✓ Checked In</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {entry ? "You’re in the queue" : "Join a box below to get in queue"}
                    </p>
                  </div>
                  <Button 
                    disabled={busy} onClick={handleCheckOut}
                    variant="outline" 
                    className="w-full"
                  >
                    Check Out
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* QR Code */}
          {session.qr_join_url && (
            <SessionQRCode 
              joinUrl={session.qr_join_url} 
              sessionName={session.name} 
            />
          )}
        </div>

        {/* Who's Up Board */}
        <WhosUpBoard
          courtAssignments={matchTickets.map(ticket => ({
            court_number: ticket.court_number,
            status: ticket.status === 'live' ? 'live' : 'on-deck',
            players: [
              {
                id: ticket.team1_player1_id,
                ...ticket.team1_player1
              },
              {
                id: ticket.team1_player2_id,
                ...ticket.team1_player2
              },
              {
                id: ticket.team2_player1_id,
                ...ticket.team2_player1
              },
              {
                id: ticket.team2_player2_id,
                ...ticket.team2_player2
              },
            ]
          }))}
          waitingPlayers={queueEntries
            .filter(entry => entry.box_number === null)
            .map(entry => entry.profiles)}
          totalCourts={session.num_courts}
          currentUserId={userId}
        />

        {/* Box System - Only show if checked in */}
        {checkedIn && (!entry || entry.box_number !== null) && (
          <QueueBoxSystem
            busy={busy}
            sessionId={session.id}
            userId={userId}
            boxEntries={queueEntries.filter(entry => entry.box_number !== null)}
            onJoinBox={handleJoinBox}
            onLeaveBox={handleLeaveBox}
            numBoxes={12}
          />
        )}
      </div>
      <Footer />
    </div>
  );
}
