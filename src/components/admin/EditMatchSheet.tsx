import { useState, useEffect } from "react";
import { useSingleAction } from "@/hooks/useSingleAction";
import { withAuthDeadline } from "@/lib/authDeadline";
import type { Json, Tables } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { PlayerSelector } from "@/components/round-robin/PlayerSelector";
import { toast } from "sonner";
import { Trash2, AlertTriangle } from "lucide-react";
import { z } from "zod";

// Narrow the ungenerated RPC here until the next Supabase type refresh.
const editor = supabase as unknown as {
  rpc(name: "admin_save_match_edit", args: {
    p_match_id: string; p_updated_at: string | null; p_original: string[]; p_players: string[]; p_fields: Json;
  }): PromiseLike<{ data: boolean; error: { code: string } | null }>;
};

const matchEditSchema = z.object({
  match_date: z.string().min(1, "Date is required"),
  team1_score: z.number().min(0, "Score must be non-negative"),
  team2_score: z.number().min(0, "Score must be non-negative"),
  team1_player1_id: z.string().uuid("Valid player required"),
  team1_player2_id: z.string().uuid("Valid player required"),
  team2_player1_id: z.string().uuid("Valid player required"),
  team2_player2_id: z.string().uuid("Valid player required"),
  match_type: z.enum(["ladder", "league", "playoffs", "casual"]),
});

interface EditMatchSheetProps {
  matchId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}

export function EditMatchSheet({ matchId, open, onOpenChange, onSaved }: EditMatchSheetProps) {
  const [loading, setLoading] = useState(true);
  const { busy: saving, run } = useSingleAction();
  const [attempt, setAttempt] = useState(0);
  const [voidDialogOpen, setVoidDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [voidReason, setVoidReason] = useState("");
  const [deleteReason, setDeleteReason] = useState("");
  
  // Match fields
  const [matchDate, setMatchDate] = useState("");
  const [team1Score, setTeam1Score] = useState(0);
  const [team2Score, setTeam2Score] = useState(0);
  const [matchType, setMatchType] = useState<"ladder" | "league" | "playoffs" | "casual">("league");
  const [courtId, setCourtId] = useState<string | null>(null);
  const [otherLocation, setOtherLocation] = useState("");
  const [eventId, setEventId] = useState<string | null>(null);
  const [roundNumber, setRoundNumber] = useState("");
  const [eventCourtNumber, setEventCourtNumber] = useState<number | null>(null);
  
  // Players
  const [team1Player1, setTeam1Player1] = useState("");
  const [team1Player2, setTeam1Player2] = useState("");
  const [team2Player1, setTeam2Player1] = useState("");
  const [team2Player2, setTeam2Player2] = useState("");
  
  const [original, setOriginal] = useState<{ updated: string | null; players: string[] } | null>(null);
  const [courts, setCourts] = useState<Pick<Tables<"courts">, "id" | "name">[]>([]);
  const [events, setEvents] = useState<Pick<Tables<"events">, "id" | "name">[]>([]);
  const [editHistory, setEditHistory] = useState<Array<
    Pick<Tables<"match_edits">, "id" | "edited_at" | "reason"> & { editor: string }
  >>([]);

  useEffect(() => {
    if (!open || !matchId) return;
    let active = true;
    setLoading(true);
    setOriginal(null);
    setEditHistory([]);
    void withAuthDeadline(async signal => {
      const [record, roster] = await Promise.all([
        supabase.from("matches").select("*").eq("id", matchId).abortSignal(signal).single(),
        supabase.from("match_participants").select("player_id, team").eq("match_id", matchId)
          .order("team").order("player_id").abortSignal(signal),
      ]);
      if (record.error || roster.error) throw record.error || roster.error;
      return { match: record.data, lineup: roster.data };
    }).then(({ match, lineup }) => {
      if (!active) return;
      setMatchDate(match.match_date);
      setTeam1Score(match.team1_score);
      setTeam2Score(match.team2_score);
      const kind = match.match_type || "league";
      if (kind === "ladder" || kind === "league" || kind === "playoffs" || kind === "casual") setMatchType(kind);
      setCourtId(match.court_id ?? (match.other_location ? "other" : null));
      setOtherLocation(match.other_location || "");
      setEventId(match.event_id);
      setRoundNumber(match.round_number || "");
      setEventCourtNumber(match.event_court_number);
      const first = lineup.filter(p => p.team === 1);
      const second = lineup.filter(p => p.team === 2);
      setTeam1Player1(first[0]?.player_id ?? "");
      setTeam1Player2(first[1]?.player_id ?? "");
      setTeam2Player1(second[0]?.player_id ?? "");
      setTeam2Player2(second[1]?.player_id ?? "");
      setOriginal({ updated: match.updated_at, players: lineup.map(p => p.player_id) });
    }).catch(() => {
      if (active) toast.error("Couldn’t load this match.");
    }).finally(() => { if (active) setLoading(false); });

    void Promise.all([
      supabase.from("courts").select("id, name").order("name"),
      supabase.from("events").select("id, name").order("event_date", { ascending: false }),
      supabase.from("match_edits").select("id, editor_id, edited_at, reason").eq("match_id", matchId)
        .order("edited_at", { ascending: false }).limit(5),
    ]).then(async ([courts, events, history]) => {
      if (!active) return;
      setCourts(courts.data ?? []);
      setEvents(events.data ?? []);
      if (!history.data?.length) return;
      const ids = [...new Set(history.data.map(edit => edit.editor_id))];
      const { data: editors } = await supabase.from("profiles_public")
        .select("id, display_name, full_name").in("id", ids);
      const names = new Map(editors?.map(player => [player.id, player.display_name || player.full_name]));
      if (active) setEditHistory(history.data.map(edit => ({
        ...edit, editor: names.get(edit.editor_id) || "Administrator",
      })));
    });
    return () => { active = false; };
  }, [open, matchId, attempt]);

  const handleSave = () => run(async () => {
    if (!original) return;
    const validation = matchEditSchema.safeParse({
      match_date: matchDate, team1_score: team1Score, team2_score: team2Score, match_type: matchType,
      team1_player1_id: team1Player1, team1_player2_id: team1Player2,
      team2_player1_id: team2Player1, team2_player2_id: team2Player2,
    });
    if (!validation.success) {
      toast.error(validation.error.errors[0].message);
      return;
    }
    const players = [team1Player1, team1Player2, team2Player1, team2Player2];
    if (original.players.length !== 4 || original.players.some(id => !id)) {
      toast.error("This editor needs four registered players. Check the original event or roster.");
      return;
    }
    if (new Set(players).size !== 4 || team1Score === team2Score) {
      toast.error("Select four different players and enter a winning score.");
      return;
    }
    try {
      const { data: reset, error } = await editor.rpc("admin_save_match_edit", {
        p_match_id: matchId, p_updated_at: original.updated, p_original: original.players, p_players: players,
        p_fields: {
          match_date: matchDate, team1_score: team1Score, team2_score: team2Score, match_type: matchType,
          court_id: courtId === "other" ? null : courtId,
          other_location: courtId === "other" ? otherLocation : null,
          event_id: eventId || null, round_number: roundNumber || null, event_court_number: eventCourtNumber,
        },
      });
      if (error) {
        toast.error(error.code === "40001" ? "The match changed. Reopen it to see the latest result."
          : error.code === "42501" ? "Your account can’t complete this edit. No changes were saved."
          : "Couldn’t save the edit. Reopen the match to check its status.");
        return;
      }
      toast.success(reset ? "Match updated. Verification cleared due to changes." : "Match updated");
      onSaved();
    } catch {
      toast.error("Connection interrupted. Reopen the match before trying again.");
    }
  });

  const handleVoid = async () => {
    if (!voidReason.trim()) {
      toast.error("Please provide a reason for voiding");
      return;
    }

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        toast.error("Not authenticated");
        return;
      }

      const { error } = await supabase
        .from("matches")
        .update({
          voided: true,
          void_reason: voidReason,
          voided_by: user.id,
          voided_at: new Date().toISOString(),
        })
        .eq("id", matchId);

      if (error) throw error;

      // Log to audit trail
      await supabase
        .from("match_edits")
        .insert({
          match_id: matchId,
          editor_id: user.id,
          changes: { voided: { from: false, to: true } },
          reason: voidReason,
        });

      // Trigger rating recalculation
      await supabase.rpc("recalculate_all_ratings_authenticated");

      toast.success("Match voided");
      setVoidDialogOpen(false);
      onSaved();
    } catch (error) {
      console.error("Error voiding match:", error);
      toast.error("Failed to void match. Please try again.");
    }
  };

  const handleDelete = async () => {
    if (!deleteReason.trim()) {
      toast.error("Please provide a reason for deletion");
      return;
    }

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        toast.error("Not authenticated");
        return;
      }

      // Log deletion before removing
      await supabase
        .from("match_edits")
        .insert({
          match_id: matchId,
          editor_id: user.id,
          changes: { deleted: true },
          reason: deleteReason,
        });

      const { error } = await supabase
        .from("matches")
        .delete()
        .eq("id", matchId);

      if (error) throw error;

      // Trigger rating recalculation
      await supabase.rpc("recalculate_all_ratings_authenticated");

      toast.success("Match deleted");
      setDeleteDialogOpen(false);
      onSaved();
    } catch (error) {
      console.error("Error deleting match:", error);
      toast.error("Failed to delete match. Please try again.");
    }
  };

  if (loading || !original) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="overflow-y-auto">
          <SheetTitle>Edit match</SheetTitle>
          <div className="flex flex-col justify-center items-center gap-4 h-full">
            {loading ? "Loading…" : <><p role="alert">Match details unavailable.</p>
              <Button onClick={() => setAttempt(n => n + 1)}>Retry</Button></>}
          </div>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="overflow-y-auto sm:max-w-[600px]">
          <SheetHeader>
            <SheetTitle>Edit Match</SheetTitle>
            <SheetDescription>
              Make changes to match details. Significant edits will reset verification status.
            </SheetDescription>
          </SheetHeader>

          <div className="space-y-6 py-6">
            {/* Date */}
            <div className="space-y-2">
              <Label htmlFor="match-date">Match Date</Label>
              <Input
                id="match-date"
                type="date"
                value={matchDate}
                onChange={(e) => setMatchDate(e.target.value)}
              />
            </div>

            {/* Match Type */}
            <div className="space-y-2">
              <Label htmlFor="match-type">Match Type</Label>
              <Select 
                value={matchType} 
                onValueChange={(v) => {
                  if (v === "ladder" || v === "league" || v === "playoffs" || v === "casual") {
                    setMatchType(v);
                  }
                }}
              >
                <SelectTrigger id="match-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ladder">Ladder</SelectItem>
                  <SelectItem value="league">League</SelectItem>
                  <SelectItem value="playoffs">Playoffs</SelectItem>
                  <SelectItem value="casual">Casual</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Venue */}
            <div className="space-y-2">
              <Label htmlFor="venue">Venue</Label>
              <Select 
                value={courtId || ""}
                onValueChange={(v) => {
                  if (v === "other") {
                    setCourtId("other");
                  } else {
                    setCourtId(v);
                    setOtherLocation("");
                  }
                }}
              >
                <SelectTrigger id="venue">
                  <SelectValue placeholder="Select venue" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="other">Other (custom location)</SelectItem>
                  {courts.map(court => (
                    <SelectItem key={court.id} value={court.id}>
                      {court.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              
              {courtId === "other" && (
                <Input
                  placeholder="Enter location name"
                  value={otherLocation}
                  onChange={(e) => setOtherLocation(e.target.value)}
                  className="mt-2"
                />
              )}
            </div>

            {/* Event (optional) */}
            <div className="space-y-2">
              <Label htmlFor="event">Event (optional)</Label>
              <Select value={eventId || "none"} onValueChange={(v) => setEventId(v === "none" ? null : v)}>
                <SelectTrigger id="event">
                  <SelectValue placeholder="Select event" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No event</SelectItem>
                  {events.map(event => (
                    <SelectItem key={event.id} value={event.id}>
                      {event.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {eventId && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="round">Round Number</Label>
                  <Input
                    id="round"
                    placeholder="e.g., 1, QF, SF"
                    value={roundNumber}
                    onChange={(e) => setRoundNumber(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="court-num">Court Number</Label>
                  <Input
                    id="court-num"
                    type="number"
                    min="1"
                    value={eventCourtNumber || ""}
                    onChange={(e) => setEventCourtNumber(e.target.value ? parseInt(e.target.value) : null)}
                  />
                </div>
              </>
            )}

            {/* Players */}
            <div className="space-y-4">
              <h3 className="font-semibold">Team 1</h3>
              <div className="space-y-2">
                <Label>Player 1</Label>
                <PlayerSelector
                  value={team1Player1}
                  excludePlayerIds={[team1Player2, team2Player1, team2Player2]}
                  onValueChange={setTeam1Player1}
                  placeholder="Search for player..."
                />
              </div>
              <div className="space-y-2">
                <Label>Player 2</Label>
                <PlayerSelector
                  value={team1Player2}
                  excludePlayerIds={[team1Player1, team2Player1, team2Player2]}
                  onValueChange={setTeam1Player2}
                  placeholder="Search for player..."
                />
              </div>
            </div>

            <div className="space-y-4">
              <h3 className="font-semibold">Team 2</h3>
              <div className="space-y-2">
                <Label>Player 1</Label>
                <PlayerSelector
                  value={team2Player1}
                  excludePlayerIds={[team1Player1, team1Player2, team2Player2]}
                  onValueChange={setTeam2Player1}
                  placeholder="Search for player..."
                />
              </div>
              <div className="space-y-2">
                <Label>Player 2</Label>
                <PlayerSelector
                  value={team2Player2}
                  excludePlayerIds={[team1Player1, team1Player2, team2Player1]}
                  onValueChange={setTeam2Player2}
                  placeholder="Search for player..."
                />
              </div>
            </div>

            {/* Scores */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="team1-score">Team 1 Score</Label>
                <Input
                  id="team1-score"
                  type="number"
                  min="0"
                  value={team1Score}
                  onChange={(e) => setTeam1Score(parseInt(e.target.value) || 0)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="team2-score">Team 2 Score</Label>
                <Input
                  id="team2-score"
                  type="number"
                  min="0"
                  value={team2Score}
                  onChange={(e) => setTeam2Score(parseInt(e.target.value) || 0)}
                />
              </div>
            </div>

            {/* Edit History */}
            {editHistory.length > 0 && (
              <div className="space-y-2">
                <h3 className="font-semibold text-sm">Recent Edits</h3>
                <div className="space-y-2 text-xs text-muted-foreground">
                  {editHistory.map((edit) => (
                    <div key={edit.id} className="border-l-2 border-muted pl-2">
                      <div>
                        {edit.editor} • {new Date(edit.edited_at).toLocaleDateString()}
                      </div>
                      {edit.reason && <div className="italic">{edit.reason}</div>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex flex-wrap gap-2 pt-4">
              <Button onClick={handleSave} disabled={saving} className="flex-1">
                Save Changes
              </Button>
              <Button
                variant="outline"
                onClick={() => setVoidDialogOpen(true)}
                disabled={saving}
              >
                <AlertTriangle className="w-4 h-4 mr-2" />
                Void
              </Button>
              <Button
                variant="destructive"
                aria-label="Delete match"
                onClick={() => setDeleteDialogOpen(true)}
                disabled={saving}
              >
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* Void Confirmation Dialog */}
      <AlertDialog open={voidDialogOpen} onOpenChange={setVoidDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Void this match?</AlertDialogTitle>
            <AlertDialogDescription>
              Voiding will keep the record visible but remove it from ratings and leaderboards.
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Textarea
            placeholder="Reason for voiding (required)"
            value={voidReason}
            onChange={(e) => setVoidReason(e.target.value)}
            className="my-4"
          />
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void run(handleVoid)} disabled={saving || !voidReason.trim()}>
              Void Match
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this match?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the match and all associated data.
              Ratings will be recalculated. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Textarea
            placeholder="Reason for deletion (required)"
            value={deleteReason}
            onChange={(e) => setDeleteReason(e.target.value)}
            className="my-4"
          />
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={() => void run(handleDelete)}
              disabled={saving || !deleteReason.trim()}
              className="bg-destructive text-destructive-foreground"
            >
              Delete Match
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
