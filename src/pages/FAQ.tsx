import { useReturnNavigation } from "@/hooks/useReturnNavigation";
import { Link, NavLink } from "react-router-dom";
import { PlayerPageHeader } from "@/components/layout/PlayerPageHeader";
import {
  HelpCircle,
  TrendingUp,
  CalendarDays,
  Users,
  ArrowRight,
  ArrowLeft,
  Compass,
  MessageCircle,
  Settings,
  Trophy,
  Sparkles,
  MapPin,
} from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Logo } from "@/components/Logo";
import { PageSEO } from "@/components/seo/PageSEO";
import { isSkillAssessmentEnabled } from "@/lib/skill/featureFlag";
import { PLACEMENT_UI_ENABLED } from "@/lib/rating/placementStatus";

// Top FAQ entries used to power FAQPage JSON-LD for rich Q&A results.
// Short answers; full content lives in the page below.
const FAQ_SCHEMA_ITEMS: { q: string; a: string }[] = [
  { q: "What is PULSE?", a: "PULSE is the home for pickleball players. Track matches, earn a Pulse rating, join leagues and round robins, find events, and connect with your local community." },
  { q: "What's a Pulse Score?", a: "Your Pulse Score is a single rating that summarizes your pickleball skill based on the matches you record, who you played, and how the results went." },
  { q: "How does my rating change?", a: "Ratings update after each verified match. Beating higher-rated opponents moves you up faster; expected wins move you up a little." },
  { q: "How do I record a match?", a: "Open Play and select Record a match. Add both teams and enter the final score. Check the date and rating setting in Review, then submit." },
  { q: "What if someone isn't on PULSE yet?", a: "You can add them as a guest during match entry. Guest matches stay in your history without changing PULSE ratings. Guests can claim their profiles later." },
  { q: "How do I join a round robin?", a: "Open Play, then My round robins. Select Browse to register for an event, or use Join with code if you received an invitation." },
];

const FAQ_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ_SCHEMA_ITEMS.map((item) => ({
    "@type": "Question",
    name: item.q,
    acceptedAnswer: { "@type": "Answer", text: item.a },
  })),
};

// ---------- Reusable bits ----------

const SectionHeader = ({
  icon: Icon,
  title,
  subtitle,
  anchor,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  subtitle: string;
  anchor: string;
}) => (
  <div id={anchor} className="scroll-mt-24 md:scroll-mt-40">
    <div className="flex items-center gap-2">
      <Icon className="h-5 w-5 shrink-0 text-amber-800 dark:text-amber-300" />
      <h2 className="font-display text-xl font-bold leading-tight tracking-tight md:text-2xl">{title}</h2>
    </div>
    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{subtitle}</p>
  </div>
);

const FAQItem = ({
  value,
  icon: Icon,
  question,
  children,
}: {
  value: string;
  icon: React.ComponentType<{ className?: string }>;
  question: string;
  children: React.ReactNode;
}) => (
  <AccordionItem value={value} className="scroll-mt-20 border-border/70 md:scroll-mt-36">
    <AccordionTrigger className="gap-3 py-4 text-left hover:no-underline [&>svg]:text-muted-foreground">
      <span className="flex items-center gap-3 text-sm font-semibold leading-snug md:text-base">
        <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
        {question}
      </span>
    </AccordionTrigger>
    <AccordionContent className="space-y-3 text-sm leading-relaxed sm:pl-7 md:text-[15px]">
      {children}
    </AccordionContent>
  </AccordionItem>
);

// Inline path chip — renders the navigation breadcrumb you'd tap
const Path = ({ children }: { children: React.ReactNode }) => (
  <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-foreground/80">
    {children}
  </span>
);

const helpLink = "inline-flex min-h-11 items-center gap-1 font-semibold text-amber-900 hover:underline dark:text-amber-300";

const SECTIONS = [
  { id: "start", label: "Start here" },
  { id: "rating", label: "Pulse Score" },
  { id: "matches", label: "Matches" },
  { id: "play", label: "Round robins" },
  { id: "community", label: "Community" },
  { id: "account", label: "Account" },
];

const FAQ = () => {
  const back = useReturnNavigation("/player/dashboard", "Home");

  return (
    <div className="min-h-screen bg-background">
      <PageSEO
        title="FAQ — How PULSE works"
        description="Answers about Pulse ratings, recording matches, joining round robins, hosting events, and connecting with your pickleball community on PULSE."
        path="/faq"
        jsonLd={FAQ_JSON_LD}
      />
      <header className="sticky top-0 z-50 bg-[var(--pulse-ink)] text-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:h-[72px]">
          <div className="flex items-center gap-2 min-w-0">
            <Button
              variant="ghost"
              size="icon"
              onClick={back.goBack}
              className="-ml-2 rounded-full text-white hover:bg-white/10 hover:text-white"
              aria-label="Go back"
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <NavLink
              to="/player/dashboard"
              className="text-white hover:opacity-90 transition-opacity"
              aria-label="Go to dashboard"
            >
              <Logo compact className="h-10 w-auto" />
            </NavLink>
          </div>
          <div className="menu-theme">
            <ThemeToggle />
          </div>
        </div>
      </header>

      <div className="bg-[var(--pulse-ink)]">
        <div className="mx-auto max-w-5xl [&>.player-hero]:rounded-none [&>.player-hero]:shadow-none">
          <PlayerPageHeader icon={HelpCircle} title="Help Center">
            <p className="mt-2 text-sm text-white/85">Find a game, post a score or get your crew on court.</p>
          </PlayerPageHeader>
        </div>
      </div>

      <nav aria-label="Help topics" className="border-b border-border/60 bg-background/95 backdrop-blur md:sticky md:top-[72px] md:z-40">
        <div className="mx-auto grid max-w-3xl grid-cols-3 gap-1.5 px-4 py-3 md:grid-cols-6">
          {SECTIONS.map((s) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              className="pulse-press flex min-h-11 items-center justify-center rounded-full bg-muted/80 px-1 text-center text-xs font-semibold hover:bg-primary/20"
            >
              {s.label}
            </a>
          ))}
        </div>
      </nav>

      <main className="mx-auto max-w-3xl space-y-9 px-4 py-6">
        {/* 1. Getting Started */}
        <section className="space-y-4">
          <SectionHeader
            anchor="start"
            icon={Compass}
            title="Getting Started"
            subtitle="The 60-second tour of how PULSE is laid out."
          />
          <Accordion type="single" collapsible className="border-t border-border/70">
            <FAQItem value="what-is" icon={Sparkles} question="What is PULSE?">
              <p>
                PULSE is your pickleball home base. Log your matches, build a
                community rating (your Pulse Score), host and join round robins,
                and stay connected with the players you care about — all in one
                place built specifically for pickleball.
              </p>
            </FAQItem>

            <FAQItem value="navigation" icon={Compass} question="How do I get around the app?">
              <p>Use the bottom bar on a phone or the top bar on desktop.</p>
              <ul className="space-y-1">
                <li><strong>Home</strong> shows your next games and recent results.</li>
                <li><strong>Matches</strong> shows your history and scores to verify.</li>
                <li><strong>Leagues</strong> has league schedules, scores and standings.</li>
                <li><strong>Social</strong> keeps chats, friends and requests together.</li>
                <li><strong>Community</strong> connects you with pickleball groups.</li>
                <li><strong>Profile</strong> has your activity, guests and settings.</li>
              </ul>
              <p>Open the gold <Path>Play</Path> menu at the top to record a match, find players, join a game or host a round robin.</p>
            </FAQItem>

            {isSkillAssessmentEnabled() && <FAQItem value="assessment" icon={Sparkles} question="How do I save or share a free skill assessment?">
              <p>Read your full doubles analysis before signing up. This provisional level is separate from your match rating.</p>
              <p>Select <strong>Save analysis</strong>, then create an account or sign in. Finish in the same browser within 7 days. If your email opens elsewhere, return to the original browser and sign in there.</p>
              <p>Choose <strong>Share card</strong> to share a picture of your results. Use <strong>Invite a partner</strong> for a link without any results. Your individual answers stay private.</p>
              <p><Link to="/skill-assessment?source=help" className={helpLink}>Open free assessment <ArrowRight className="h-3 w-3" /></Link></p>
              <p><Link to="/player/self-assessment?mode=view" className={helpLink}>View saved assessments <ArrowRight className="h-3 w-3" /></Link></p>
            </FAQItem>}

            <FAQItem value="setup-profile" icon={Settings} question="How do I set up my profile?">
              <p>
                Tap <Path>Profile</Path> → <Path>Edit Profile</Path>. First and last
                name are required so other players can find and tag you. Add a
                photo and your skill level to make matchmaking and event invites
                work better.
              </p>
              <p>
                <Link to="/player/profile/edit" className={helpLink}>
                  Edit your profile now <ArrowRight className="h-3 w-3" />
                </Link>
              </p>
            </FAQItem>

            <FAQItem value="theme" icon={Settings} question="Light or dark theme?">
              <p>
                Tap the sun or moon at the top of the page to switch themes. PULSE remembers your choice on this device.
              </p>
            </FAQItem>
          </Accordion>
        </section>

        {/* 2. Pulse Score */}
        <section className="space-y-4">
          <SectionHeader
            anchor="rating"
            icon={TrendingUp}
            title="Your Pulse Score"
            subtitle="A community rating built around your local games — not a national ranking."
          />
          <Accordion type="single" collapsible className="border-t border-border/70">
            <FAQItem value="what-is-pulse" icon={Sparkles} question="What's a Pulse Score?">
              <p>
                Your Pulse Score is a number — usually somewhere between 2.0 and 4.5 —
                that reflects how you're playing right now in your community. It moves
                up when you win, down when you lose, and the size of the move depends
                on who you played and how decisive the match was.
              </p>
              <p className="text-muted-foreground">
                Everyone starts at <strong>3.00</strong>. It's not a national ranking — it's
                a snapshot of your local play.
              </p>
            </FAQItem>

            <FAQItem value="simple" icon={TrendingUp} question="How does my rating change?">
              <div className="bg-muted p-4 rounded-lg space-y-2">
                <p>✅ <strong>Beat a higher-rated team?</strong> Your rating jumps up.</p>
                <p>✅ <strong>Beat a lower-rated team?</strong> Small bump up.</p>
                <p>❌ <strong>Lose to a lower-rated team?</strong> Bigger drop.</p>
                <p>❌ <strong>Lose to a higher-rated team?</strong> Small drop.</p>
                <p>📊 <strong>Score matters:</strong> 11–4 moves the needle more than 11–9.</p>
                <p>🆕 <strong>New player?</strong> Under 8 matches, your rating moves a bit faster so you find your level.</p>
              </div>
            </FAQItem>

            <FAQItem value="when" icon={CalendarDays} question="When are ratings calculated?">
              <p>
                Ratings <strong>freeze every Monday at 00:00</strong>. Every match you play
                that week uses your Monday number. The new rating takes effect the
                following Monday.
              </p>
              <p className="text-muted-foreground">
                If you record a match from a past week, the system recalculates from
                that week forward so the history stays consistent.
              </p>
            </FAQItem>

            {PLACEMENT_UI_ENABLED && (
              <FAQItem value="placement" icon={Sparkles} question="What are placement matches?">
                <p>
                  Your <strong>first 5 matches place you</strong>. Instead of slowly
                  drifting from your self-rating, we read your results against your
                  opponents and set your true starting level fast.
                </p>
                <p className="text-muted-foreground">
                  While you're being placed, the number you see is a{" "}
                  <strong>preliminary estimate</strong> and updates each match. On your
                  5th match it locks in as your real PULSE rating — from then on it
                  moves match to match like everyone else's.
                </p>
              </FAQItem>
            )}

            <FAQItem value="provisional" icon={Sparkles} question="What does 'Provisional' mean?">
              <p>
                You're <strong>Provisional</strong> until you've completed 8 matches.
                During that time your rating adjusts about 7% faster so you climb
                (or settle) into your real level quickly. The label disappears on
                your 8th match.
              </p>
            </FAQItem>

            <FAQItem value="math" icon={TrendingUp} question="Show me the math (for the curious)">
              <p>The system runs this for each match:</p>
              <ol className="list-decimal list-inside ml-2 space-y-1">
                <li>Average each team's rating (Player 1 + Player 2) ÷ 2</li>
                <li>Predict each team's win probability from those averages</li>
                <li>Pick a K-factor by match type: Casual 0.0275 · Ladder 0.055 · League 0.075 · Playoffs 0.095</li>
                <li>Apply a 7% provisional bonus if you have fewer than 8 matches</li>
                <li>Multiply by a margin-of-victory factor (capped at a 4-point gap)</li>
                <li><span className="font-mono text-xs bg-muted px-2 py-1 rounded">Δ = K × MoV × (Result − Expected)</span></li>
              </ol>
              <p className="text-muted-foreground">
                Both winners get +Δ, both losers get −Δ. Upsets and blowouts move
                ratings the most.
              </p>
            </FAQItem>
          </Accordion>
        </section>

        {/* 3. Matches */}
        <section className="space-y-4">
          <SectionHeader
            anchor="matches"
            icon={CalendarDays}
            title="Recording & Managing Matches"
            subtitle="Log results, review your history, and resolve disputes."
          />
          <Accordion type="single" collapsible className="border-t border-border/70">
            <FAQItem value="record" icon={CalendarDays} question="How do I record a match?">
              <ol className="list-decimal list-inside ml-2 space-y-1">
                <li>Open <Path>Play</Path> → <Path>Record a match</Path>.</li>
                <li>Add two players to each team. Use <strong>Add Guest</strong> in a player slot for someone without a PULSE account.</li>
                <li>Choose the winning team and enter the final score.</li>
                <li>Check the date and choose a city or town if you want to include a location.</li>
                <li>Review the teams, score, and rating setting, then submit.</li>
              </ol>
              <p className="text-muted-foreground">
                If you played, the saved match opens after you submit. Registered opponents can confirm
                the result. Eligible matches update ratings after verification.
              </p>
              <p>
                <Link to="/player/matches/new" className={helpLink}>
                  Record a match now <ArrowRight className="h-3 w-3" />
                </Link>
              </p>
            </FAQItem>

            <FAQItem value="guest" icon={Users} question="What if someone isn't on PULSE yet?">
              <p>
                When you pick players, tap <strong>Add Guest</strong> and enter their name
                or reuse a saved guest. Guest matches stay in your history without changing
                PULSE ratings. When a guest joins PULSE, their history can be linked to their account.
              </p>
            </FAQItem>

            <FAQItem value="history" icon={CalendarDays} question="Where do I see my match history?">
              <p>
                Open the <Path>Matches</Path> tab. You'll see every match with the
                date, opponents, score, match type, and how it moved your rating.
                Filter by tab to see <strong>Pending</strong> matches awaiting your verification.
              </p>
              <p>
                <Link to="/player/matches" className={helpLink}>
                  Open Match History <ArrowRight className="h-3 w-3" />
                </Link>
              </p>
            </FAQItem>

            <FAQItem value="verify" icon={HelpCircle} question="How do I verify or contest a match?">
              <p>
                When another player records a match you were in, you get a
                notification and the match appears under <Path>Matches</Path> → <Path>Pending</Path>.
              </p>
              <ul className="list-disc list-inside ml-2 space-y-1">
                <li>If the score is correct, tap <strong>Verify</strong>.</li>
                <li>If something's wrong, tap <strong>Contest</strong> and explain the issue.</li>
              </ul>
              <p className="text-muted-foreground">
                Contested matches go to an organizer or admin to review and correct.
              </p>
            </FAQItem>
          </Accordion>
        </section>

        {/* 4. Play / Round Robins */}
        <section className="space-y-4">
          <SectionHeader
            anchor="play"
            icon={Trophy}
            title="Round Robins"
            subtitle="Host your own session or join one organized by a friend."
          />
          <Accordion type="single" collapsible className="border-t border-border/70">
            <FAQItem value="play-hub" icon={Trophy} question="Where can I find a game?">
              <p>
                Open <Path>Play</Path> → <Path>Find play</Path>. Filter by date and choose a format like Open Play or Round Robin.
                Your upcoming games appear above the filters on a phone.
              </p>
              <p>
                <Link to="/player/play" className={helpLink}>
                  Find play <ArrowRight className="h-3 w-3" />
                </Link>
              </p>
            </FAQItem>

            <FAQItem value="rr-join" icon={Users} question="How do I join a round robin?">
              <ol className="list-decimal list-inside ml-2 space-y-1">
                <li>Open <Path>Play</Path> → <Path>My round robins</Path>.</li>
                <li>Use <strong>Join with code</strong> for an invite or open <strong>Browse</strong> to see public games.</li>
                <li>Choose a game and tap <strong>Register</strong> or join the waitlist if it’s full.</li>
                <li>Check the event for your court and partner once the organizer publishes the rounds.</li>
              </ol>
              <Link to="/player/round-robins" className={helpLink}>My round robins <ArrowRight className="h-3 w-3" /></Link>
            </FAQItem>

            <FAQItem value="rr-create" icon={CalendarDays} question="How do I host my own round robin?">
              <ol className="list-decimal list-inside ml-2 space-y-1">
                <li>Open <Path>Play</Path> → <strong>Host a round robin</strong></li>
                <li>Set name, date, time, location, and number of courts</li>
                <li>Choose self-registration or invite players manually</li>
                <li>Share the event link — players can register directly from it</li>
              </ol>
              <p className="text-muted-foreground">
                The schedule generator handles partner rotation, opponent variety,
                and court assignments for you. You can regenerate or hand-tweak any
                round.
              </p>
              <Link to="/round-robin/create" className={helpLink}>Host a round robin <ArrowRight className="h-3 w-3" /></Link>
            </FAQItem>

            <FAQItem value="kiosk" icon={TrendingUp} question="What is Kiosk Mode?">
              <p>
                Kiosk Mode is a full-screen display for a tablet or TV at your
                round robin. Open any event you organize and tap <strong>Open Kiosk</strong>.
              </p>
              <ul className="list-disc list-inside ml-2 space-y-1">
                <li>Live schedule with current and upcoming matches</li>
                <li>Court assignments updating as rounds finish</li>
                <li>Score entry protected by an organizer PIN</li>
                <li>Standings board for players to follow along</li>
              </ul>
            </FAQItem>
          </Accordion>
        </section>

        {/* 5. Community */}
        <section className="space-y-4">
          <SectionHeader
            anchor="community"
            icon={MessageCircle}
            title="Community & Social"
            subtitle="Find local players, join a group and set up your next game."
          />
          <Accordion type="single" collapsible className="border-t border-border/70">
            <FAQItem value="hub" icon={Users} question="What's in the Community tab?">
              <p>Open <Path>Joined</Path> for your private groups, posts and upcoming games. Use <Path>Find a venue</Path> for places to play.</p>
              <p>
                <Link to="/player/community" className={helpLink}>
                  Open Community <ArrowRight className="h-3 w-3" />
                </Link>
              </p>
            </FAQItem>

            <FAQItem value="groups" icon={Users} question="How do I join or create a group?">
              <p>
                Open an invitation link, scan the group’s QR code or choose <Path>Community</Path> → <Path>Join with code</Path>. Some groups require organizer approval.
              </p>
              <p>
                Choose <strong>Create community</strong> to start your own group.
              </p>
            </FAQItem>

            <FAQItem value="group-notifs" icon={Sparkles} question="Can I customize notifications per group?">
              <p>
                Open your community, then select <Path>Community options (…)</Path> → <Path>Notifications</Path>.
                You can mute the community or choose alerts for announcements, posts and replies, events, and chat.
              </p>
            </FAQItem>

            <FAQItem value="lfg" icon={MapPin} question="How does Looking for Game (LFG) work?">
              <ol className="list-decimal list-inside ml-2 space-y-1">
                <li>Open a community where you can post and start a new post.</li>
                <li>Choose <strong>Find players</strong> if the community allows it.</li>
                <li>Add the court, date, time and number of open spots so other players know when and where to join.</li>
              </ol>
            </FAQItem>

            <FAQItem value="friends" icon={Users} question="How do I add friends?">
              <p>
                Open <Path>Play</Path> → <Path>Find players</Path>. Search by name or exact handle, then open a profile to send a friend request.
                Check <Path>Social</Path> → <Path>Friends</Path> → <Path>Requests</Path> to review sent and received requests.
              </p>
              <p>
                <Link to="/player/friends" className={helpLink}>
                  Manage friends <ArrowRight className="h-3 w-3" />
                </Link>
              </p>
            </FAQItem>

            <FAQItem value="circles" icon={MessageCircle} question="Can I invite someone who isn’t a friend yet?">
              <p>Open <Path>Social</Path> → <Path>New circle</Path> to create a group chat. Share the Circle’s invite link or QR code. Players can join without sending a friend request first.</p>
            </FAQItem>

            <FAQItem value="dm" icon={MessageCircle} question="How do I send a direct message?">
              <p>
                Open <Path>Social</Path> → <Path>Friends</Path> and tap the chat bubble beside a friend’s name.
                Return to <Path>Social</Path> → <Path>Chats</Path> to continue the conversation.
              </p>
              <Link to="/player/messages" className={helpLink}>Open chats <ArrowRight className="h-3 w-3" /></Link>
            </FAQItem>
          </Accordion>
        </section>

        {/* 6. Account */}
        <section className="space-y-4">
          <SectionHeader
            anchor="account"
            icon={Settings}
            title="Account, Notifications & Privacy"
            subtitle="Make PULSE work the way you want."
          />
          <Accordion type="single" collapsible className="border-t border-border/70">
            <FAQItem value="notifications" icon={Sparkles} question="How do I manage notifications?">
              <p>
                Tap the bell at the top to see recent activity. To choose your alerts, open <Path>Profile</Path> → <Path>Notifications &amp; privacy</Path>.
                Check your device settings if push notifications don’t arrive.
              </p>
            </FAQItem>

            <FAQItem value="privacy" icon={Settings} question="Who can see my profile and matches?">
              <p>
                Other players can see your display name, avatar, current Pulse
                Score, and match history. Personal info (email, phone) is private
                and only used for your account.
              </p>
              <p>
                To block someone, open their profile → menu (⋯) → <strong>Block</strong>.
                They won't be able to message you or see your activity.
              </p>
            </FAQItem>

            <FAQItem value="biometric" icon={Settings} question="Can I sign in with Face ID / fingerprint?">
              <p>
                Yes. On a supported device, open <Path>Profile</Path> → <Path>Sign-in &amp; security</Path>{" "}
                and turn on <strong>Biometric Sign-In</strong>. Next time you launch
                the app, just look at it or tap the sensor.
              </p>
            </FAQItem>

            <FAQItem value="signout" icon={Settings} question="How do I sign out?">
              <p>
                Open <Path>Profile</Path>, scroll to the bottom, and tap{" "}
                <strong>Sign Out</strong>.
              </p>
            </FAQItem>
          </Accordion>
        </section>

        {/* Footer note */}
        <div className="text-center text-sm text-muted-foreground pt-4">
          Didn't find what you were looking for? Email us at{" "}
          <a
            href="mailto:support@pulsepb.com"
            className="inline-flex min-h-11 items-center font-semibold text-amber-900 hover:underline dark:text-amber-300"
          >
            support@pulsepb.com
          </a>
          .
        </div>
      </main>
    </div>
  );
};

export default FAQ;
