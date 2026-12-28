import { useReturnNavigation } from "@/hooks/useReturnNavigation";
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { Plus, Loader2, Shuffle, Edit, Trash2, CheckCircle2, Award, ListOrdered, ArrowLeft, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { CreateTeamDialog } from "@/components/tournament/CreateTeamDialog";
import { EditDivisionDialog } from "@/components/tournament/EditDivisionDialog";
import { BracketGenerationDialog } from "@/components/tournament/BracketGenerationDialog";
import { PoolPlayDialog } from "@/components/tournament/PoolPlayDialog";
import { PoolsPanel } from "@/components/tournament/PoolsPanel";
import { TeamsPanel } from "@/components/tournament/TeamsPanel";
import { MatchesPanel } from "@/components/tournament/MatchesPanel";
import { StandingsPanel } from "@/components/tournament/StandingsPanel";
import { ExportMenu } from "@/components/tournament/ExportMenu";
import { BracketView } from "@/components/tournament/BracketView";
import { ScoreEntryDialog } from "@/components/tournament/ScoreEntryDialog";
import { SeedingManager } from "@/components/tournament/seeding/SeedingManager";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Footer } from "@/components/Footer";
import { Logo } from "@/components/Logo";
import { generateRoundRobin } from "@/lib/tournaments/roundRobin";

interface Division {
  id: string;
  event_id: string;
  name: string;
  description: string | null;
  format: string;
  scoring_ruleset_id: string | null;
  max_teams: number | null;
  status: "draft" | "active" | "completed";
  pool_count: number | null;
  advancers_per_pool: number | null;
  tournaments_events: {
    name: string;
  };
}

export default function TournamentDivisionDetail() {
  const { divisionId } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [division, setDivision] = useState<Division | null>(null);
  const back = useReturnNavigation(division ? `/tournaments/${division.event_id}` : "/tournaments", "Tournament");
  const [isCreateTeamOpen, setIsCreateTeamOpen] = useState(false);
  const [isEditDivisionOpen, setIsEditDivisionOpen] = useState(false);
  const [isBracketDialogOpen, setIsBracketDialogOpen] = useState(false);
  const [isPoolDialogOpen, setIsPoolDialogOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [teamCount, setTeamCount] = useState(0);
  const [matches, setMatches] = useState<Array<React.ComponentProps<typeof BracketView>["matches"][number] & React.ComponentProps<typeof ScoreEntryDialog>["match"]>>([]);
  const [selectedMatch, setSelectedMatch] = useState<React.ComponentProps<typeof ScoreEntryDialog>["match"]>(null);
  const [isScoreEntryOpen, setIsScoreEntryOpen] = useState(false);

  const fetchDivision = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("tournaments_divisions")
      .select(`
        *,
        tournaments_events (name)
      `)
      .eq("id", divisionId)
      .single();

    if (error) {
      toast({
        title: "Error loading division",
        description: error.message,
        variant: "destructive",
      });
      navigate('/tournaments', { replace: true });
    } else {
      setDivision(data);
      
      // Fetch team count
      const { count } = await supabase
        .from("tournaments_teams")
        .select("*", { count: "exact", head: true })
        .eq("division_id", divisionId);
      setTeamCount(count || 0);
    }
    setLoading(false);
  }, [divisionId, navigate, toast]);

  const fetchMatches = useCallback(async () => {
    const { data } = await supabase
      .from("tournaments_matches")
      .select(`
        *,
        team1:tournaments_teams!tournaments_matches_team1_id_fkey(team_name, seed_number),
        team2:tournaments_teams!tournaments_matches_team2_id_fkey(team_name, seed_number),
        tournaments_divisions(tournaments_scoring_rulesets(games_to, win_by_2, best_of))
      `)
      .eq("division_id", divisionId)
      .order("round_number")
      .order("match_number");

    if (data) setMatches(data);
  }, [divisionId]);

  useEffect(() => {
    if (divisionId) {
      fetchDivision();
      fetchMatches();
    }
  }, [divisionId, fetchDivision, fetchMatches, refreshKey]);

  const handleUpdateDivision = async (updates: Partial<Division>) => {
    const { error } = await supabase
      .from("tournaments_divisions")
      .update(updates)
      .eq("id", divisionId);

    if (error) {
      toast({
        title: "Error updating division",
        description: error.message,
        variant: "destructive",
      });
      throw error;
    }

    toast({ title: "Division updated successfully" });
    fetchDivision();
  };

  const handleDeleteDivision = async () => {
    // Check if any matches are completed
    const { data: completedMatches } = await supabase
      .from("tournaments_matches")
      .select("id")
      .eq("division_id", divisionId)
      .eq("status", "completed")
      .limit(1);

    if (completedMatches && completedMatches.length > 0) {
      toast({
        title: "Cannot delete division",
        description: "Division has completed matches and cannot be deleted",
        variant: "destructive",
      });
      return;
    }

    const { error } = await supabase
      .from("tournaments_divisions")
      .delete()
      .eq("id", divisionId);

    if (error) {
      toast({
        title: "Error deleting division",
        description: error.message,
        variant: "destructive",
      });
      return;
    }

    toast({ title: "Division deleted successfully" });
    navigate(`/tournaments/${division?.event_id}`, { replace: true });
  };

  const handleActivateDivision = async () => {
    if (teamCount < 2) {
      toast({
        title: "Cannot activate division",
        description: "You need at least 2 teams to activate a division",
        variant: "destructive",
      });
      return;
    }

    await handleUpdateDivision({ status: "active" });
    toast({ title: "Division activated", description: "You can now generate matches" });
  };

  const handleCompleteDivision = async () => {
    // Check if all matches are completed
    const { data: incompleteMatches } = await supabase
      .from("tournaments_matches")
      .select("id")
      .eq("division_id", divisionId)
      .neq("status", "completed")
      .limit(1);

    if (incompleteMatches && incompleteMatches.length > 0) {
      toast({
        title: "Cannot complete division",
        description: "All matches must be completed before completing the division",
        variant: "destructive",
      });
      return;
    }

    await handleUpdateDivision({ status: "completed" });
    toast({ title: "Division completed", description: "Congratulations on completing this division!" });
  };

  const handleGenerateMatches = async () => {
    if (!divisionId || !division) return;

    if (division.status !== "active") {
      toast({
        title: "Cannot generate matches",
        description: "Division must be in 'active' status to generate matches",
        variant: "destructive",
      });
      return;
    }

    // Handle bracket generation for elimination formats
    if (division.format === "single_elimination" || division.format === "double_elimination") {
      setIsBracketDialogOpen(true);
      return;
    }

    // Pool play draws pools first; the bracket is generated later, from the
    // pool results. This used to fall through to the round-robin path below,
    // which ignored pools entirely.
    if (division.format === "pool_play") {
      setIsPoolDialogOpen(true);
      return;
    }

    setGenerating(true);

    // Get all teams in division
    const { data: teams, error: teamsError } = await supabase
      .from("tournaments_teams")
      .select("id, team_name, seed_number")
      .eq("division_id", divisionId)
      .order("seed_number");

    if (teamsError) {
      toast({
        title: "Error loading teams",
        description: teamsError.message,
        variant: "destructive",
      });
      setGenerating(false);
      return;
    }

    if (!teams || teams.length < 2) {
      toast({
        title: "Not enough teams",
        description: "You need at least 2 teams to generate matches",
        variant: "destructive",
      });
      setGenerating(false);
      return;
    }

    // Never silently erase played results — this used to delete every match in
    // the division unconditionally, so regenerating a live division wiped it.
    const { data: playedMatches } = await supabase
      .from("tournaments_matches")
      .select("id")
      .eq("division_id", divisionId)
      .eq("status", "completed")
      .limit(1);

    if (playedMatches && playedMatches.length > 0) {
      toast({
        title: "Cannot regenerate matches",
        description:
          "This division already has completed matches. Regenerating would erase those results.",
        variant: "destructive",
      });
      setGenerating(false);
      return;
    }

    // Delete existing (unplayed) matches
    await supabase
      .from("tournaments_matches")
      .delete()
      .eq("division_id", divisionId);

    // Round-robin schedule from the shared, unit-tested engine. It guarantees
    // every pair meets exactly once and no team is scheduled twice in a round
    // (the invariant the old inline copy re-checked by hand afterwards).
    const schedule = generateRoundRobin(teams.map((t) => t.id));
    const numRounds = schedule.rounds;
    const matches = schedule.matches.map((m) => ({
      division_id: divisionId,
      round_number: m.round,
      match_number: m.matchNumber,
      team1_id: m.teamA,
      team2_id: m.teamB,
      status: "scheduled",
    }));

    // Insert matches
    const { error: insertError } = await supabase
      .from("tournaments_matches")
      .insert(matches);

    if (insertError) {
      toast({
        title: "Error generating matches",
        description: insertError.message,
        variant: "destructive",
      });
    } else {
      toast({
        title: "Matches generated",
        description: `${matches.length} matches created across ${numRounds} rounds`,
      });
      setRefreshKey((prev) => prev + 1);
    }

    setGenerating(false);
  };

  const getStatusBadge = (status: string) => {
    const variants: Record<string, "default" | "secondary" | "outline"> = {
      draft: "outline",
      active: "default",
      completed: "secondary",
    };
    
    return (
      <Badge variant={variants[status] || "outline"}>
        {status}
      </Badge>
    );
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
      </div>
    );
  }

  if (!division) return null;

  const isElimination =
    division.format === "single_elimination" || division.format === "double_elimination";
  // Pool play ends in a bracket too, but only earns the tab once that stage
  // has actually been drawn from the pool results.
  const showsBracket =
    isElimination ||
    (division.format === "pool_play" && matches.some((m) => m.bracket !== null));

  return (
    <div className="min-h-screen bg-background">
      <nav className="bg-secondary border-b border-secondary-foreground/10 shadow-sm">
        <div className="w-full max-w-[1280px] mx-auto px-4 lg:px-6 py-5 flex items-center justify-between h-[72px]">
          <Link to={`/tournaments/${division.event_id}`} className="text-secondary-foreground hover:opacity-80 transition-opacity">
            <Logo className="h-[52px] sm:h-[65px] w-auto" />
          </Link>
          <ThemeToggle />
        </div>
      </nav>

      <div className="max-w-7xl mx-auto px-6 py-6 space-y-6">
        <Button
          variant="ghost"
          size="sm"
          onClick={back.goBack}
          className="text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to {back.label}
        </Button>

        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <h1 className="text-3xl md:text-4xl lg:text-5xl font-bold">{division.name}</h1>
            {getStatusBadge(division.status)}
          </div>
          {division.description && (
            <p className="text-lg text-muted-foreground">{division.description}</p>
          )}
          <p className="text-sm text-muted-foreground">{division.tournaments_events.name}</p>
        </div>

        <div className="flex items-start justify-between">
          <div className="flex flex-wrap gap-2">
            {division.status !== "completed" && (
              <>
                <Button onClick={() => setIsEditDivisionOpen(true)} variant="outline">
                  <Edit className="mr-2 h-4 w-4" />
                  Edit
                </Button>
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="destructive">
                      <Trash2 className="mr-2 h-4 w-4" />
                      Delete
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Delete Division?</AlertDialogTitle>
                      <AlertDialogDescription>
                        Are you sure? This cannot be undone. Divisions with completed matches cannot be deleted.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction onClick={handleDeleteDivision} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                        Delete Division
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </>
            )}
            {division.status === "draft" && (
              <Button onClick={handleActivateDivision} disabled={teamCount < 2} variant="default">
                <CheckCircle2 className="mr-2 h-4 w-4" />
                Activate Division
              </Button>
            )}
            {division.status === "active" && (
              <Button onClick={handleCompleteDivision} variant="default">
                <Award className="mr-2 h-4 w-4" />
                Complete Division
              </Button>
            )}
            <ExportMenu 
              divisionId={divisionId!} 
              divisionName={division.name} 
            />
            {division.status !== "completed" && (
              <Button onClick={() => setIsCreateTeamOpen(true)}>
                <Plus className="mr-2 h-4 w-4" />
                Add Team
              </Button>
            )}
            {division.status === "active" && (
              <Button onClick={handleGenerateMatches} disabled={generating} variant="secondary">
                {generating ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Shuffle className="mr-2 h-4 w-4" />
                )}
                {division.format === "round_robin"
                  ? "Generate Matches"
                  : division.format === "pool_play"
                    ? "Draw Pools"
                    : "Generate Bracket"}
              </Button>
            )}
          </div>
        </div>

        {division.status === "draft" && (
          <Alert className="mb-6">
            <AlertDescription>
              This division is in draft mode. Activate it to generate matches. You need at least 2 teams to activate.
            </AlertDescription>
          </Alert>
        )}

        <Tabs defaultValue="teams" className="w-full">
          <TabsList aria-label="Division sections" className="flex-wrap h-auto gap-1 bg-card/50 border border-border/50 p-1">
            <TabsTrigger value="teams" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">Teams</TabsTrigger>
            <TabsTrigger value="seeding" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              <ListOrdered className="h-4 w-4 mr-1" />
              Seeding
            </TabsTrigger>
            {division.format === "pool_play" && (
              <TabsTrigger value="pools" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                <Users className="h-4 w-4 mr-1" />
                Pools
              </TabsTrigger>
            )}
            <TabsTrigger value="matches" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">Matches</TabsTrigger>
            <TabsTrigger value="standings" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">Standings</TabsTrigger>
            {showsBracket && (
              <TabsTrigger value="bracket" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">Bracket</TabsTrigger>
            )}
          </TabsList>

          <TabsContent value="teams" className="mt-6">
            <TeamsPanel 
              divisionId={divisionId!} 
              refreshKey={refreshKey} 
              divisionStatus={division.status}
            />
          </TabsContent>

          <TabsContent value="seeding" className="mt-6">
            <SeedingManager 
              divisionId={divisionId!} 
              divisionName={division.name} 
            />
          </TabsContent>

          <TabsContent value="matches" className="mt-6">
            <MatchesPanel 
              divisionId={divisionId!} 
              refreshKey={refreshKey}
              divisionStatus={division.status}
            />
          </TabsContent>

          <TabsContent value="standings" className="mt-6">
            <StandingsPanel divisionId={divisionId!} refreshKey={refreshKey} />
          </TabsContent>

          {division.format === "pool_play" && (
            <TabsContent value="pools" className="mt-6">
              <PoolsPanel
                divisionId={divisionId!}
                advancersPerPool={division.advancers_per_pool ?? 2}
                refreshKey={refreshKey}
                onBracketGenerated={() => setRefreshKey((prev) => prev + 1)}
              />
            </TabsContent>
          )}

          {showsBracket && (
            <TabsContent value="bracket" className="mt-6">
              <BracketView
                // Pool play finishes in a single-elimination draw, so its
                // bracket stage renders on the same ladder — but only the
                // bracket matches, not the pool round robin beneath them.
                // Elimination divisions pass everything through, since draws
                // generated before the discriminator existed carry a NULL
                // bracket and would otherwise vanish.
                matches={
                  division.format === "pool_play"
                    ? matches.filter((m) => m.bracket !== null)
                    : matches
                }
                format={
                  division.format === "double_elimination"
                    ? "double_elimination"
                    : "single_elimination"
                }
                onMatchClick={(match) => {
                  const selected = matches.find((entry) => entry.id === match.id);
                  if (!selected?.team1 || !selected.team2) {
                    toast({ title: "Both teams must be assigned before scoring." });
                    return;
                  }
                  setSelectedMatch(selected);
                  setIsScoreEntryOpen(true);
                }}
              />
            </TabsContent>
          )}
        </Tabs>
      </div>

      <Footer />

      <CreateTeamDialog
        open={isCreateTeamOpen}
        onOpenChange={setIsCreateTeamOpen}
        divisionId={divisionId!}
        onSuccess={() => setRefreshKey((prev) => prev + 1)}
      />

      {division && (
        <EditDivisionDialog
          open={isEditDivisionOpen}
          onOpenChange={setIsEditDivisionOpen}
          division={division}
          onSave={handleUpdateDivision}
        />
      )}

      <PoolPlayDialog
        open={isPoolDialogOpen}
        onOpenChange={setIsPoolDialogOpen}
        divisionId={divisionId!}
        teamCount={teamCount}
        onSuccess={() => setRefreshKey((prev) => prev + 1)}
      />

      <BracketGenerationDialog
        open={isBracketDialogOpen}
        onOpenChange={setIsBracketDialogOpen}
        divisionId={divisionId!}
        teamCount={teamCount}
        onSuccess={() => {
          setIsBracketDialogOpen(false);
          setRefreshKey((prev) => prev + 1);
        }}
      />

      {selectedMatch && (
        <ScoreEntryDialog
          open={isScoreEntryOpen}
          onOpenChange={setIsScoreEntryOpen}
          match={selectedMatch}
          onSuccess={() => {
            fetchMatches();
            setIsScoreEntryOpen(false);
          }}
        />
      )}
    </div>
  );
}
