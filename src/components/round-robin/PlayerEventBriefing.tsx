import { Activity, ArrowRight, Check, Coffee, Flag, Trophy } from "lucide-react";
import { RoundRobinButton as Button } from "@/components/round-robin/RoundRobinButton";

interface PlayerEventBriefingProps {
  status: string;
  round: number;
  totalRounds: number;
  court?: number;
  resting?: boolean;
  waitlisted?: boolean;
  outOfRotation?: boolean;
  completedMatch?: boolean;
  resolvedLabel?: string | null;
  team?: string[];
  opponents?: string[];
  score?: [number | null, number | null];
  next?: { round: number; court: number };
  hasSchedule?: boolean;
  pointsFor?: number;
  pointsAgainst?: number;
  wins?: number;
  gamesPlayed?: number;
  onExplore: (view: string, round?: number) => void;
}

function describeCourt(props: PlayerEventBriefingProps) {
  const { status, court, waitlisted, resting, outOfRotation, resolvedLabel, completedMatch, next, round, totalRounds } = props;
  if (status === "voided") return { icon: Flag, kicker: "Event update", title: "Event voided", instruction: "This event is no longer active." };
  if (status === "completed") return { icon: Trophy, kicker: "Final results", title: "That’s a wrap.", instruction: "See how everyone finished in the standings." };
  if (waitlisted) return { icon: Activity, kicker: "Registration", title: "You’re on the waitlist", instruction: "Wait for confirmation before heading to a court." };
  if (resolvedLabel) return { icon: Flag, kicker: "Court update", title: resolvedLabel, instruction: "This game won’t count toward the standings." };

  // A departing player can still be finishing the current game.
  if (court != null && !resting) {
    const title = `Court ${court}`;
    if (completedMatch) {
      const final = outOfRotation || round >= totalRounds;
      return { icon: Check, assigned: true, kicker: "Score saved", title,
        instruction: final ? "Your last game is in. Check your standings." : "Wait for your host to start the next round." };
    }
    if (status === "live") return { icon: Activity, assigned: true, kicker: "You’re up", title,
      instruction: outOfRotation ? "Finish this game on your current court. You’re off the rotation after this round." : "Head to your court. Your host records the score." };
    return { icon: Activity, assigned: true, kicker: "Opening assignment", title, instruction: "Wait for your host to start." };
  }
  if (outOfRotation) return { icon: Flag, kicker: "Roster update", title: "Off the rotation", instruction: "Your recorded games still count." };
  if (status !== "live") return { icon: Activity, kicker: "Before play", title: "See you on court.", instruction: "Your court appears here when the host prepares the schedule." };
  if (resting) return { icon: Coffee, kicker: "Rest round", title: "Take a breather.", instruction: next ? "Rest this round. Your next assignment is below." : "You’re resting this round." };
  if (next) return { icon: Activity, kicker: "Next assignment", title: `You play in Round ${next.round}`, instruction: "Wait for your host to start your round." };
  return { icon: Activity, kicker: "Court update", title: "Stay ready.", instruction: "Check the schedule for your court assignment." };
}

export function PlayerEventBriefing(props: PlayerEventBriefingProps) {
  const { status, round, totalRounds, court, waitlisted, outOfRotation, completedMatch,
    score, team, opponents, wins = 0, gamesPlayed = 0, pointsFor, pointsAgainst, hasSchedule = true, onExplore } = props;
  const { icon: StateIcon, title, kicker, instruction, assigned } = describeCourt(props);
  const finished = status === "completed";
  const voided = status === "voided";
  const next = !finished && !voided && !outOfRotation && !waitlisted ? props.next : undefined;
  const scored = assigned && completedMatch && score?.[0] != null && score[1] != null;
  const result = scored && score[0] !== score[1] ? (score[0] > score[1] ? "Win" : "Loss") : null;
  const finalGame = assigned && completedMatch && (outOfRotation || round >= totalRounds);
  const showRecord = finished && gamesPlayed > 0;
  const showStandings = finished || (!voided && (finalGame || (outOfRotation && !assigned)));
  const target = showStandings ? "standings" : !hasSchedule ? "players" : "schedule";
  const roundLabel = voided ? "Voided" : finished ? "Event complete"
    : !hasSchedule || !totalRounds ? "Schedule pending" : `Round ${round} / ${totalRounds}`;
  const nextText = voided ? "Voided games don’t count toward your record."
    : waitlisted ? "Your assignment will appear once you’re confirmed."
    : outOfRotation || finalGame ? "No further games scheduled."
    : next ? `Round ${next.round} · Court ${next.court}`
    : status === "draft" ? "Check in with your host before play."
    : "Follow your host’s round announcements.";
  return (
    <section className="rr-player-mission" aria-label="Your event at a glance">
      <div className="rr-mission-topline">
        <span><Activity size={14} aria-hidden />Your PULSE</span>
        <span>{roundLabel}</span>
      </div>
      {status === "live" && totalRounds > 0 && hasSchedule && (
        <div className="rr-round-progress" aria-hidden>
          <span style={{ width: `${Math.min(100, Math.max(0, round / totalRounds * 100))}%` }} />
        </div>
      )}
      <div className="rr-mission-body" key={`${status}-${round}-${court}`}>
        <div className="rr-mission-heading" aria-live="polite" aria-atomic="true">
          <span className="rr-mission-kicker">{kicker}{result && ` · ${result}`}</span>
          <div className="rr-assignment-line">
            <h2>{title}</h2>
            {scored && (
              <div className="rr-court-result" aria-label="Game result" role="group">
                <span aria-label={`Your score ${score[0]}`}>{score[0]}</span>
                <span aria-hidden>–</span>
                <span aria-label={`Opponent score ${score[1]}`}>{score[1]}</span>
              </div>
            )}
          </div>
          <p>{instruction}</p>
        </div>
        {assigned ? (
          <div className="rr-match-court" aria-label="Your matchup">
            <div className="rr-court-team rr-court-team-you">
              <span className="rr-team-label">Your team</span>
              {team?.map((name, index) => <strong key={index}>{name}</strong>)}
            </div>
            <span className="rr-court-vs" aria-hidden>VS</span>
            <div className="rr-court-team">
              <span className="rr-team-label">Opponents</span>
              {opponents?.map((name, index) => <strong key={index}>{name}</strong>)}
            </div>
          </div>
        ) : showRecord ? (
          <div className="rr-mission-record">
            <Trophy size={32} strokeWidth={1.5} aria-hidden />
            <h3>Your record · {gamesPlayed} {gamesPlayed === 1 ? "game" : "games"}</h3>
            <dl>
              <div><dt>Wins</dt><dd>{wins}</dd></div>
              <div><dt>Losses</dt><dd>{gamesPlayed - wins}</dd></div>
              {pointsFor != null && pointsAgainst != null && (
                <div><dt>Point diff</dt><dd>{pointsFor > pointsAgainst ? "+" : ""}{pointsFor - pointsAgainst}</dd></div>
              )}
            </dl>
          </div>
        ) : (
          <div className="rr-mission-state" aria-hidden><div><StateIcon strokeWidth={1.2} /></div></div>
        )}
        {!finished && <div className="rr-mission-next">
          <span className="rr-mission-next-icon"><StateIcon size={18} aria-hidden /></span>
          <div className="min-w-0 flex-1">
            <span>{voided ? "Event record" : outOfRotation || finalGame ? "Your event" : "Up next"}</span>
            <p>{nextText}</p>
          </div>
          {next && (
            <button type="button" aria-label={`View round ${next.round}, court ${next.court}`}
              className="rr-open-next" onClick={() => onExplore("schedule", next.round)}>
              <ArrowRight size={18} aria-hidden />
            </button>
          )}
        </div>}
      </div>
      <div className="rr-mission-footer">
        {!voided && !finished && hasSchedule && !waitlisted && <span>{wins} {wins === 1 ? "win" : "wins"} · {gamesPlayed} played</span>}
        <Button variant={finished ? "default" : "ghost"} onClick={() => onExplore(target)}>
          {target === "standings" ? "View standings" : target === "players" ? "View players" : "Full schedule"}<ArrowRight size={16} aria-hidden />
        </Button>
      </div>
    </section>
  );
}
