import { PlayerEmptyState } from "@/components/layout/PlayerEmptyState";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RoundRobinButton as Button } from "@/components/round-robin/RoundRobinButton";
import { Badge } from "@/components/ui/badge";
import { Calendar, MapPin, Users, Clock, Trophy } from "lucide-react";
import { format, isPast, parseISO } from "date-fns";
import { roundRobinPath } from "@/lib/roundRobin/sharing";
import { Skeleton } from "@/components/ui/skeleton";
import { playerRoundRobinsKey } from "@/hooks/usePlayerRoundRobins";
import { RoundRobinEventDetailDialog } from "./RoundRobinEventDetailDialog";

export function AvailableRoundRobinEvents({ userId }: { userId: string }) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);

  const { data: events = [], refetch, isLoading, isError } = useQuery({
    queryKey: ['available-round-robin-events', userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('round_robin_events')
        .select('id, name, date, location, registration_deadline, max_players, organizer_id')
        .not('voided', 'is', true)
        .eq('is_published', true)
        .eq('registration_mode', 'open_registration')
        .or(`registration_deadline.is.null,registration_deadline.gt.${new Date().toISOString()}`)
        .in('status', ['draft', 'live'])
        .order('date', { ascending: true });

      if (error) throw error;

      const eventIds = (data ?? []).map((event) => event.id);
      const organizerIds = [...new Set((data ?? []).map((event) => event.organizer_id))];
      const [playersResult, organizersResult] = await Promise.all([
        eventIds.length > 0
          ? supabase
              .from('round_robin_players')
              .select('event_id, player_id, registration_status, active')
              .in('event_id', eventIds)
              .or('active.eq.true,registration_status.eq.waitlisted')
          : Promise.resolve({ data: [], error: null }),
        organizerIds.length > 0
          ? supabase
              .from('profiles_public')
              .select('id, full_name, display_name')
              .in('id', organizerIds)
          : Promise.resolve({ data: [], error: null }),
      ]);

      if (playersResult.error) throw playersResult.error;
      if (organizersResult.error) {
        console.error('Failed to load round-robin organizers', organizersResult.error);
      }

      const registrationsByEvent = new Map<string, typeof playersResult.data>();
      (playersResult.data ?? []).forEach((registration) => {
        const registrations = registrationsByEvent.get(registration.event_id) ?? [];
        registrations.push(registration);
        registrationsByEvent.set(registration.event_id, registrations);
      });
      const organizersById = new Map(
        (organizersResult.data ?? []).map((organizer) => [organizer.id, organizer]),
      );

      const enrichedEvents = (data ?? []).map((event) => {
        const registrations = registrationsByEvent.get(event.id) ?? [];
        const confirmed = registrations.filter((row) => row.active && (row.registration_status ?? 'confirmed') === 'confirmed').length;
        const waitlisted = registrations.filter((row) => row.registration_status === 'waitlisted').length;
        const myRegistration = registrations.find((row) => row.player_id === userId);
        const organizer = organizersById.get(event.organizer_id);

        return {
          ...event,
          confirmed_count: confirmed,
          waitlisted_count: waitlisted,
          is_registered: !!myRegistration,
          my_status: myRegistration?.registration_status,
          organizer_name: organizer?.display_name || organizer?.full_name || 'Organizer',
        };
      });

      return enrichedEvents;
    },
    staleTime: 0,
    enabled: !!userId
  });

  if (isLoading) return <Skeleton role="status" aria-label="Loading open events" className="h-32" />;
  if (isError) {
    return (
      <div role="alert" className="flex items-center justify-between gap-2">
        Couldn’t load open events.
        <Button variant="outline" onClick={() => void refetch()}>Retry</Button>
      </div>
    );
  }
  if (!events.length) {
    return (
      <PlayerEmptyState
        icon={Calendar}
        title="No events open for registration"
        description="Ask a host for an invite or set up your own round robin."
        action={<Button className="play-action" onClick={() => navigate("/round-robin/create")}>Host a round robin</Button>}
      />
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {events.map((event) => {
        const eventDate = parseISO(event.date + 'T00:00:00');
        const deadline = event.registration_deadline ? parseISO(event.registration_deadline) : null;
        const isFull = event.max_players !== null && event.confirmed_count >= event.max_players;

        return (
          <Card key={event.id} className="min-w-0">
            <CardHeader>
              <div className="flex items-start justify-between gap-2">
                <CardTitle className="text-lg">{event.name}</CardTitle>
                {event.is_registered && (
                  <Badge variant={event.my_status === 'confirmed' ? 'default' : 'secondary'}>
                    {event.my_status === 'confirmed' ? 'Registered' : 'Waitlisted'}
                  </Badge>
                )}
              </div>
              <div className="space-y-1 text-sm text-muted-foreground">
                <div className="flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5" />
                  <span>{format(eventDate, 'EEE, MMM d, yyyy')}</span>
                </div>
                {event.location && (
                  <div className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5" />
                    <span>{event.location}</span>
                  </div>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground flex items-center gap-1.5">
                    <Users className="h-4 w-4" />
                    Capacity
                  </span>
                  <span className="font-medium">
                    {event.confirmed_count}{event.max_players !== null ? ` / ${event.max_players}` : ""}
                    {event.waitlisted_count > 0 && (
                      <span className="text-muted-foreground ml-1">
                        (+{event.waitlisted_count} waitlist)
                      </span>
                    )}
                  </span>
                </div>
                
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground flex items-center gap-1.5">
                    <Clock className="h-4 w-4" />
                    Registration closes
                  </span>
                  <span className="text-xs">{deadline ? format(deadline, 'MMM d, h:mm a') : 'Open'}</span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground flex items-center gap-1.5">
                    <Trophy className="h-4 w-4" />
                    Organized by
                  </span>
                  <span className="text-xs">{event.organizer_name}</span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  onClick={() => setSelectedEventId(event.id)}
                >
                  View Details
                </Button>
                {!event.is_registered && (!deadline || !isPast(deadline)) && (
                  <Button
                    size="sm"
                    className="flex-1"
                    onClick={() => navigate(roundRobinPath(event.id))}
                  >
                    {isFull ? 'Join the Waitlist' : 'Register'}
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        );
      })}

      {/* Event Detail Modal */}
      {selectedEventId && (
        <RoundRobinEventDetailDialog
          eventId={selectedEventId}
          isOpen={!!selectedEventId}
          onClose={() => setSelectedEventId(null)}
          userId={userId}
          onJoinSuccess={() => {
            void client.invalidateQueries({ queryKey: playerRoundRobinsKey(userId) });
            void refetch();
          }}
        />
      )}
    </div>
  );
}
