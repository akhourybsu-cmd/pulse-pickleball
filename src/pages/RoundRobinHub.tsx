import { useCallback, useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { 
  Plus, Calendar, Users, Trophy, LogOut, 
  CalendarCheck, Monitor, TrendingUp, UserPlus, Smartphone, Zap, ArrowRight, ChevronDown
} from "lucide-react";
import { toast } from "sonner";
import { format, parseISO } from "date-fns";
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
import { BackToDashboard } from "@/components/BackToDashboard";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AvailableRoundRobinEvents } from "@/components/round-robin/AvailableRoundRobinEvents";
import { RoundRobinFeatureCard } from "@/components/round-robin/RoundRobinFeatureCard";
import { Logo } from "@/components/Logo";
import { motion, useReducedMotion } from "framer-motion";
import CountUp from "react-countup";
import { fetchUserRoundRobinEvents } from "@/lib/roundRobin/userEvents";

interface RoundRobinEvent {
  id: string;
  name: string;
  date: string;
  status: string;
  current_round: number;
  num_rounds: number;
  num_courts: number;
  organizer_id: string;
}

interface Stats {
  eventsHosted: number;
  playersServed: number;
  courtsActive: number;
}

const FEATURES = [
  {
    icon: CalendarCheck,
    title: "Auto-Scheduling",
    description: "Intelligent court assignments that balance play time fairly across all participants."
  },
  {
    icon: Monitor,
    title: "Kiosk Mode",
    description: "Full-screen display for courts and live scoring—perfect for big-screen TVs."
  },
  {
    icon: Trophy,
    title: "Real-Time Leaderboards",
    description: "Watch standings update instantly as matches complete."
  },
  {
    icon: UserPlus,
    title: "Easy Registration",
    description: "Open registration with QR code check-in for seamless player management."
  },
  {
    icon: TrendingUp,
    title: "Rating Integration",
    description: "PULSE ratings update automatically after every match."
  },
  {
    icon: Smartphone,
    title: "Mobile Scoring",
    description: "Players can enter scores directly from their phones."
  }
];

export default function RoundRobinHub() {
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const [myEvents, setMyEvents] = useState<RoundRobinEvent[]>([]);
  const [participatingEvents, setParticipatingEvents] = useState<RoundRobinEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"my" | "participating" | "available">("my");
  const [leaveDialogOpen, setLeaveDialogOpen] = useState(false);
  const [selectedEventToLeave, setSelectedEventToLeave] = useState<RoundRobinEvent | null>(null);
  const [stats, setStats] = useState<Stats>({ eventsHosted: 0, playersServed: 0, courtsActive: 0 });
  const tabsRef = useRef<HTMLDivElement>(null);

  const fetchStats = async () => {
    try {
      const [eventsResult, playersResult, courtsResult] = await Promise.all([
        supabase
          .from("round_robin_events")
          .select("*", { count: "exact", head: true }),
        supabase
          .from("round_robin_players")
          .select("*", { count: "exact", head: true }),
        supabase
          .from("round_robin_events")
          .select("num_courts"),
      ]);
      
      const totalCourts = courtsResult.data?.reduce((acc, e) => acc + (e.num_courts || 0), 0) || 0;
      
      setStats({
        eventsHosted: eventsResult.count || 0,
        playersServed: playersResult.count || 0,
        courtsActive: totalCourts
      });
    } catch (error) {
      console.error("Failed to fetch stats:", error);
    }
  };

  const fetchEvents = useCallback(async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        navigate("/auth");
        return;
      }
      setUserId(user.id);

      const userEvents = await fetchUserRoundRobinEvents(user.id);
      const organized = userEvents
        .filter((entry) => entry.role === "host")
        .map((entry) => entry.event as unknown as RoundRobinEvent)
        .sort((a, b) => b.date.localeCompare(a.date));
      const participating = userEvents
        .filter((entry) => entry.role === "player")
        .map((entry) => entry.event as unknown as RoundRobinEvent)
        .sort((a, b) => b.date.localeCompare(a.date));

      setMyEvents(organized);
      setParticipatingEvents(participating);
    } catch (error) {
      toast.error("Failed to load events");
      console.error(error);
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    void fetchEvents();
    void fetchStats();
  }, [fetchEvents]);

  const scrollToTabs = () => {
    tabsRef.current?.scrollIntoView({ behavior: reduceMotion ? "instant" : "smooth", block: "start" });
  };

  const getStatusBadge = (status: string) => {
    const variants: Record<string, "default" | "secondary" | "outline"> = {
      draft: "outline",
      live: "default",
      completed: "secondary",
    };
    
    if (status === 'live') {
      return (
        <div className="flex items-center gap-2">
          <Badge variant="default" className="badge-pulse-glow">
            LIVE
          </Badge>
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
          </span>
        </div>
      );
    }
    
    return <Badge variant={variants[status] || "outline"}>{status.toUpperCase()}</Badge>;
  };

  const getCardBackgroundClass = (status: string) => {
    const baseClasses = "cursor-pointer hover:shadow-xl transition-all duration-300 h-full relative overflow-hidden group";
    
    switch(status) {
      case 'draft':
        return `${baseClasses} bg-gradient-to-br from-card to-card/95 border-border/60 hover:shadow-[0_8px_30px_rgb(0,0,0,0.12)]`;
      case 'live':
        return `${baseClasses} bg-gradient-to-br from-primary/5 via-card to-card/95 border-primary/30 hover:border-primary/50 hover:shadow-[0_8px_30px_rgba(169,207,70,0.25)]`;
      case 'completed':
        return `${baseClasses} bg-gradient-to-br from-card to-muted/30 border-border hover:shadow-[0_8px_30px_rgb(0,0,0,0.08)]`;
      default:
        return `${baseClasses} bg-gradient-to-br from-card to-card/95 border-border`;
    }
  };

  const handleLeaveEvent = async () => {
    if (!selectedEventToLeave || !userId) return;

    try {
      const { error } = await supabase
        .from('round_robin_players')
        .update({ active: false })
        .eq('event_id', selectedEventToLeave.id)
        .eq('player_id', userId);

      if (error) throw error;

      toast.success(`You have left ${selectedEventToLeave.name}`);
      setLeaveDialogOpen(false);
      setSelectedEventToLeave(null);
      fetchEvents();
    } catch (error) {
      console.error('Leave error:', error);
      toast.error('Failed to leave event');
    }
  };

  const EventCard = ({ event, isOrganizer }: { event: RoundRobinEvent; isOrganizer: boolean }) => (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      whileHover={{ y: -4, scale: event.status === 'live' ? 1.03 : 1.02 }}
    >
      <Card 
        variant={event.status === 'live' ? 'pulse-accent' : 'default'}
        className={getCardBackgroundClass(event.status)}
        onClick={() => navigate(`/round-robin/${event.id}`)}
      >
        {event.status === 'live' && (
          <div className="absolute inset-0 bg-gradient-to-br from-primary/10 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
        )}
        <CardHeader className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0">
              <CardTitle className="text-lg line-clamp-2 break-words">{event.name}</CardTitle>
              <CardDescription className="flex items-center gap-2 mt-2">
                <Calendar className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{format(parseISO(event.date + 'T00:00:00'), 'PP')}</span>
              </CardDescription>
            </div>
            {getStatusBadge(event.status)}
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="pt-3 border-t border-border/40"></div>
          <div className="flex gap-4 text-sm text-muted-foreground">
            <div className="flex items-center gap-1.5">
              <Trophy className="h-4 w-4 shrink-0" />
              <span className="truncate">Round {event.current_round}/{event.num_rounds}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Users className="h-4 w-4 shrink-0" />
              <span className="truncate">{event.num_courts} {event.num_courts === 1 ? "Court" : "Courts"}</span>
            </div>
          </div>
          {!isOrganizer && event.status === 'draft' ? (
            <div className="flex gap-2">
              <Button 
                variant="outline" 
                size="sm" 
                className="flex-1 hover:bg-primary hover:text-primary-foreground transition-colors"
                onClick={(e) => {
                  e.stopPropagation();
                  navigate(`/round-robin/${event.id}`);
                }}
              >
                View Event
              </Button>
              <Button 
                variant="ghost" 
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedEventToLeave(event);
                  setLeaveDialogOpen(true);
                }}
                className="hover:bg-destructive/10 hover:text-destructive"
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <Button 
              variant="outline" 
              size="sm" 
              className="w-full hover:bg-primary hover:text-primary-foreground transition-colors"
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/round-robin/${event.id}`);
              }}
            >
              {isOrganizer ? "Manage" : "View"} Event
            </Button>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading events...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Premium Hero Section */}
      <section className="relative overflow-hidden">
        {/* Background gradient */}
        <div className="absolute inset-0 bg-gradient-to-br from-secondary via-secondary/95 to-secondary" />
        
        {/* Animated glow orbs */}
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-primary/20 rounded-full blur-3xl motion-safe:animate-pulse" />
        <div className="absolute bottom-1/4 right-1/4 w-64 h-64 bg-primary/10 rounded-full blur-3xl motion-safe:animate-pulse" style={{ animationDelay: '1s' }} />
        
        {/* Top navigation */}
        <div className="relative z-20 border-b border-white/10">
          <div className="play-controls mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-4 sm:px-6">
            <BackToDashboard variant="light-on-dark" label="Dashboard" className="h-11 px-1 sm:px-3" />
            <Button asChild size="sm" className="play-action h-11">
              <Link to="/round-robin/create">
                <Plus className="h-4 w-4 mr-2" />
                Create Event
              </Link>
            </Button>
          </div>
        </div>

        {/* Hero content */}
        <div className="relative z-10 container max-w-7xl mx-auto px-5 pt-10 pb-20 sm:px-6 sm:pt-16 sm:pb-24 lg:pt-24 lg:pb-32">
          <div className="flex flex-col items-center text-center max-w-4xl mx-auto">
            {/* Keep the setup action visible on first paint. */}
            <div className="mb-6">
              <div className="relative">
                <div className="absolute inset-0 bg-primary/30 blur-2xl rounded-full scale-150" />
                <Logo className="h-16 lg:h-20 w-auto text-secondary-foreground relative z-10" />
              </div>
            </div>

            {/* Badge */}
            <div>
              <Badge variant="outline" className="border-primary/50 bg-primary/10 px-3 py-1.5 text-xs font-medium text-amber-200 mb-6 sm:px-4 sm:text-sm">
                <Zap className="h-3.5 w-3.5 mr-1.5" />
                Professional Tournament Management
              </Badge>
            </div>

            {/* Headlines */}
            <h1 className="text-4xl lg:text-6xl font-bold text-white tracking-tight mb-4">
              Host Professional{" "}
              <span className="text-primary">Round Robins</span>{" "}
              in Minutes
            </h1>

            <p className="text-lg lg:text-xl text-white/70 max-w-2xl mb-10">
              Automated scheduling, real-time leaderboards, and kiosk mode—built for serious play.
            </p>

            {/* CTA Buttons */}
            <div className="play-controls flex flex-col gap-4 sm:flex-row">
              <Button asChild size="lg" className="play-action h-12 px-6 text-base sm:px-8 sm:text-lg">
                <Link to="/round-robin/create">
                  <Plus className="h-5 w-5 mr-2" />
                  Create Round Robin
                </Link>
              </Button>
              <Button 
                onClick={scrollToTabs}
                variant="outline"
                size="lg"
                className="h-12 border-white/30 bg-white/5 px-6 text-base text-white hover:bg-white/10 hover:text-white sm:px-8 sm:text-lg"
              >
                Browse Events
                <ChevronDown className="h-5 w-5 ml-2" />
              </Button>
            </div>
          </div>
        </div>

        {/* Scroll indicator */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1, duration: 0.5 }}
          className="absolute bottom-8 left-1/2 -translate-x-1/2 text-white/40"
        >
          <ChevronDown className="h-6 w-6 motion-safe:animate-bounce" />
        </motion.div>
      </section>

      {/* Stats Strip */}
      <section className="relative z-20 -mt-8">
        <div className="container max-w-5xl mx-auto px-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="bg-card border border-border rounded-2xl shadow-xl p-6 lg:p-8"
          >
            <div className="grid grid-cols-3 gap-6 lg:gap-12">
              {[
                { label: "Events Hosted", value: stats.eventsHosted, suffix: "+" },
                { label: "Players Served", value: stats.playersServed, suffix: "+" },
                { label: "Courts Active", value: stats.courtsActive, suffix: "" }
              ].map((stat, index) => (
                <motion.div
                  key={stat.label}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.5, delay: index * 0.1 }}
                  className="text-center"
                >
                  <div className="text-3xl lg:text-4xl font-bold text-foreground mb-1" style={{ fontVariantNumeric: 'tabular-nums' }}>
                    <CountUp end={stat.value} duration={2} separator="," />
                    {stat.suffix}
                  </div>
                  <div className="text-sm text-muted-foreground">{stat.label}</div>
                </motion.div>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-20 lg:py-28">
        <div className="container max-w-7xl mx-auto px-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-14"
          >
            <Badge variant="outline" className="mb-4">
              <Trophy className="h-3.5 w-3.5 mr-1.5" />
              Powerful Features
            </Badge>
            <h2 className="text-3xl lg:text-4xl font-bold text-foreground mb-4">
              Everything You Need to Run{" "}
              <span className="text-primary">World-Class Events</span>
            </h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              From automated scheduling to real-time leaderboards, we've built the tools that organizers actually need.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map((feature, index) => (
              <RoundRobinFeatureCard
                key={feature.title}
                icon={feature.icon}
                title={feature.title}
                description={feature.description}
                index={index}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Events Section */}
      <section ref={tabsRef} className="py-16 lg:py-20 bg-muted/30 scroll-mt-8">
        <div className="container max-w-[1200px] mx-auto px-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-10"
          >
            <h2 className="text-2xl lg:text-3xl font-bold text-foreground mb-2">
              Your Events
            </h2>
            <p className="text-muted-foreground">
              Manage your round robins or discover new ones to join
            </p>
          </motion.div>

          <Tabs value={activeTab} onValueChange={(value) => {
            if (value === "my" || value === "participating" || value === "available") setActiveTab(value);
          }}>
            <div className="play-controls flex justify-center mb-8">
              <TabsList className="grid h-auto w-full grid-cols-3 gap-1 rounded-2xl border bg-card p-1 shadow-sm sm:w-auto">
                <TabsTrigger value="my" className="min-h-11 rounded-xl px-1 text-xs sm:px-5 sm:text-sm">
                  My Events ({myEvents.length})
                </TabsTrigger>
                <TabsTrigger value="participating" className="min-h-11 rounded-xl px-1 text-xs sm:px-5 sm:text-sm">
                  <span className="sm:hidden">Playing ({participatingEvents.length})</span>
                  <span className="hidden sm:inline">Participating ({participatingEvents.length})</span>
                </TabsTrigger>
                <TabsTrigger value="available" className="min-h-11 rounded-xl px-1 text-xs sm:px-5 sm:text-sm">
                  Browse<span className="hidden sm:inline">&nbsp;Events</span>
                </TabsTrigger>
              </TabsList>
            </div>

            <TabsContent value="my">
              <motion.div
                initial={reduceMotion ? false : { opacity: 0.6, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
              >
                {myEvents.length === 0 ? (
                  <div className="flex justify-center py-12">
                    <Card className="max-w-[520px] w-full bg-card border-border rounded-2xl shadow-lg">
                      <CardContent className="flex flex-col items-center text-center py-12 px-6 gap-4">
                        <div className="h-20 w-20 rounded-2xl bg-primary/10 flex items-center justify-center">
                          <Trophy className="h-10 w-10 text-primary" />
                        </div>
                        <div className="space-y-2">
                          <h3 className="text-xl font-semibold text-foreground">No events yet</h3>
                          <p className="text-muted-foreground text-sm">
                            Create your first Round Robin and invite players from your court.
                          </p>
                        </div>
                        <Button asChild size="lg" className="play-action mt-2 h-11">
                          <Link to="/round-robin/create">
                            <Plus className="h-4 w-4 mr-2" />
                            Create Your First Event
                          </Link>
                        </Button>
                      </CardContent>
                    </Card>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {myEvents.map((event, index) => (
                      <motion.div
                        key={event.id}
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.3, delay: index * 0.05 }}
                      >
                        <EventCard event={event} isOrganizer={true} />
                      </motion.div>
                    ))}
                  </div>
                )}
              </motion.div>
            </TabsContent>

            <TabsContent value="participating">
              <motion.div
                initial={reduceMotion ? false : { opacity: 0.6, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
              >
                {participatingEvents.length === 0 ? (
                  <div className="flex justify-center py-12">
                    <Card className="max-w-[520px] w-full bg-card border-border rounded-2xl shadow-lg">
                      <CardContent className="flex flex-col items-center text-center py-12 px-6 gap-4">
                        <div className="h-20 w-20 rounded-2xl bg-primary/10 flex items-center justify-center">
                          <Users className="h-10 w-10 text-primary" />
                        </div>
                        <div className="space-y-2">
                          <h3 className="text-xl font-semibold text-foreground">No events yet</h3>
                          <p className="text-muted-foreground text-sm">
                            You're not participating in any events yet. Check back soon!
                          </p>
                        </div>
                        <Button 
                          onClick={() => setActiveTab("available")}
                          variant="outline"
                          size="lg"
                          className="mt-2"
                        >
                          Browse Available Events
                          <ArrowRight className="h-4 w-4 ml-2" />
                        </Button>
                      </CardContent>
                    </Card>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {participatingEvents.map((event, index) => (
                      <motion.div
                        key={event.id}
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.3, delay: index * 0.05 }}
                      >
                        <EventCard event={event} isOrganizer={false} />
                      </motion.div>
                    ))}
                  </div>
                )}
              </motion.div>
            </TabsContent>

            <TabsContent value="available">
              <motion.div
                initial={reduceMotion ? false : { opacity: 0.6, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
              >
                <AvailableRoundRobinEvents userId={userId} />
              </motion.div>
            </TabsContent>
          </Tabs>
        </div>
      </section>

      {/* Bottom CTA Banner */}
      <section className="py-20 lg:py-24 relative overflow-hidden">
        {/* Background */}
        <div className="absolute inset-0 bg-gradient-to-br from-secondary via-secondary/95 to-secondary" />
        <div className="absolute top-0 left-1/3 w-96 h-96 bg-primary/15 rounded-full blur-3xl" />
        <div className="absolute bottom-0 right-1/4 w-64 h-64 bg-primary/10 rounded-full blur-3xl" />

        <div className="relative z-10 container max-w-4xl mx-auto px-6 text-center">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <h2 className="text-3xl lg:text-5xl font-bold text-white mb-4">
              Ready to Host Your First{" "}
              <span className="text-primary">Round Robin</span>?
            </h2>
            <p className="text-lg text-white/70 mb-10 max-w-xl mx-auto">
              Set up in under 2 minutes. No spreadsheets required.
            </p>
            <Button asChild size="lg" className="play-action h-12 px-6 text-base sm:px-8 sm:text-lg">
              <Link to="/round-robin/create">
                <Plus className="h-5 w-5 mr-2" />
                Get Started Now
                <ArrowRight className="h-5 w-5 ml-2" />
              </Link>
            </Button>
          </motion.div>
        </div>
      </section>

      {/* Floating Action Button */}
      <Link
        to="/round-robin/create"
        className="play-action fixed bottom-[calc(2rem+env(safe-area-inset-bottom))] right-8 z-50 hidden h-14 w-14 place-items-center rounded-full focus-visible:outline-offset-4 sm:grid"
        aria-label="Create Event"
      >
        <Plus className="h-6 w-6" aria-hidden />
      </Link>

      {/* Leave Event Dialog */}
      <AlertDialog open={leaveDialogOpen} onOpenChange={setLeaveDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave Event</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to leave "{selectedEventToLeave?.name}"? You can rejoin before the registration deadline if you change your mind.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setSelectedEventToLeave(null)}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleLeaveEvent}>
              Leave Event
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
