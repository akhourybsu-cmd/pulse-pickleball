import { Link } from "react-router-dom";
import { Repeat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DashboardModuleSkeleton } from "@/components/layout/DashboardModuleSkeleton";
import { EventListError, PlayerEventList } from "@/components/round-robin/PlayerEventList";
import { usePlayerRoundRobins } from "@/hooks/usePlayerRoundRobins";

export function MyRoundRobinsCard({ userId }: { userId: string | undefined }) {
  const { data, isLoading: loading, isError, refetch } = usePlayerRoundRobins(userId);
  const entries = data?.active ?? [];

  if (loading) {
    return <DashboardModuleSkeleton count={2} rowHeight="h-16" showHeader={false} />;
  }

  if (isError && !entries.length) return <EventListError retry={refetch} />;
  if (entries.length === 0) {
    return (
      <div className="px-4 py-5 text-center">
        <div className="mx-auto h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center mb-3">
          <Repeat className="h-5 w-5 text-primary" />
        </div>
        <p className="text-sm font-medium text-foreground mb-1">
          No round robins yet
        </p>
        <p className="text-xs text-muted-foreground mb-4 max-w-xs mx-auto">
          Host one with your group, or join one with an invite code.
        </p>
        <div className="flex flex-col sm:flex-row gap-2 justify-center max-w-xs sm:max-w-none mx-auto">
          <Button asChild size="sm" className="play-action h-11">
            <Link to="/round-robin/create">Host a Round Robin</Link>
          </Button>
          <Button asChild size="sm" variant="outline" className="h-11">
            <Link to="/player/play">Browse open events</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <>
      {isError && <EventListError retry={refetch} />}
      <PlayerEventList entries={entries.slice(0, 4)} />
      {entries.length > 4 && (
        <Link to="/player/round-robins" className="flex min-h-11 items-center justify-center text-sm font-semibold hover:underline">
          See all {entries.length} →
        </Link>
      )}
    </>
  );
}
