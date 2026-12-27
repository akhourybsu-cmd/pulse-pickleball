import { countsTowardScore, resolvedMatchLabel } from "@/lib/roundRobin/standings";
import { ScoreAction } from "./ScoreAction";
import type { ScoreDraft } from "@/lib/roundRobin/scoreSubmission";
import { hasAssignedPlayers, restingPlayers } from '@/lib/roundRobin/scheduleDisplay';
import { useScopedTheme } from '@/components/ui/scoped-theme';
import { cn } from '@/lib/utils';
import { useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Activity, ArrowRight, Check, ChevronLeft, ChevronRight, Coffee, ListOrdered, Maximize2, X } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { RoundRobinButton as Button } from "@/components/round-robin/RoundRobinButton";
import { Input } from '@/components/ui/input';
import { nextScoringCourt, canScoreCommandMatch, commandRoundAction, commandSchedule, type CommandMatch } from '@/lib/roundRobin/commandCenter';
import './command-center.css';

type Mode = 'live' | 'next' | 'schedule';
interface Props {
  name: string;
  status: 'draft' | 'live' | 'completed' | 'voided';
  voided: boolean;
  currentRound: number;
  viewedRound?: number;
  totalRounds: number;
  canStart: boolean;
  matches: CommandMatch[];
  scores: Record<string, ScoreDraft>;
  savingScore: string | null;
  busy: boolean;
  loadError: string | null;
  onRefresh: () => Promise<void>;
  onScoreChange: (id: string, team: 'team1' | 'team2', value: string) => void;
  onSaveScore: (id: string) => Promise<void>;
  onStart: () => Promise<void>;
  onAdvance: () => Promise<void>;
  onComplete: () => Promise<void>;
}

export function OrganizerCommandCenter(props: Props) {
  const theme=useScopedTheme();
  const [open, setOpen] = useState(false);
  const [courtsByRound, setCourtsByRound] = useState<Record<number, string>>({});
  const [actionBusy, setActionBusy] = useState(false);
  const actionRef = useRef(false);
  async function runAction(action: () => Promise<void>) {
    if (props.busy || actionRef.current) return;
    actionRef.current = true;
    setActionBusy(true);
    try { await action(); }
    finally { actionRef.current = false; setActionBusy(false); }
  }
  return (
    <Dialog.Root open={open} onOpenChange={next => { if (!props.busy && !actionRef.current) setOpen(next); }}>
      <Dialog.Trigger asChild>
        <button type="button" className="rr-command-launch">
          <Maximize2 size={17} aria-hidden />
          Command center
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className={cn(theme?.className,"rr-command-overlay")} style={theme?.style} />
        <Dialog.Content className={cn(theme?.className,"rr-command")} style={theme?.style} onOpenAutoFocus={event => event.preventDefault()}>
          <CommandPanel {...props} onComplete={async () => {
            setOpen(false);
            await props.onComplete();
          }} busy={props.busy || actionBusy} runAction={runAction}
            courtsByRound={courtsByRound}
            onCourtChange={(round, id) => setCourtsByRound(prev => ({ ...prev, [round]: id }))}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function CommandPanel(props: Props & {
  runAction: (action: () => Promise<void>) => Promise<void>;
  courtsByRound: Record<number, string>;
  onCourtChange: (round: number, id: string) => void;
}) {
  const { name, status, voided, currentRound, totalRounds, scores, savingScore, busy, loadError } = props;
  const ended = voided || status === 'voided' || status === 'completed';
  const initialRound = props.viewedRound ?? currentRound;
  const [chosenMode, setMode] = useState<Mode>(ended || initialRound !== currentRound ? 'schedule' : 'live');
  const [browsedRound, setBrowsedRound] = useState(initialRound);
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const data = commandSchedule(props.matches, currentRound);
  const roundAction = commandRoundAction(data.rounds, currentRound, totalRounds);
  const showNext = !ended && status === 'live' && roundAction === "advance";
  const mode = chosenMode === 'next' && !showNext ? 'live' : chosenMode;
  const round = mode === 'live' ? currentRound : mode === 'next' ? data.nextRound
    : data.rounds.includes(browsedRound) ? browsedRound : data.rounds[0] ?? null;
  const roundIndex = round === null ? -1 : data.rounds.indexOf(round);
  const roundMatches = data.matches.filter(match => match.round_no === round);
  const courts = roundMatches.filter(match => !match.is_bye).sort((a, b) => a.court_no - b.court_no);
  const resting = restingPlayers(roundMatches).map(({ id, match, seat }) => {
    const team = seat.startsWith('a') ? match.team1 : match.team2;
    const teamSeats: (typeof seat)[] = seat.startsWith('a') ? ['a1', 'a2'] : ['b1', 'b2'];
    const index = teamSeats.filter(value => match[`${value}_player_id`] || match[`${value}_guest_id`]).indexOf(seat);
    return { id, name: team[index] ?? 'Player' };
  });
  const pages = courts.length + (resting.length > 0 ? 1 : 0);
  const selectedCourt = round === null ? undefined : props.courtsByRound[round];
  const selectedIndex = selectedCourt === 'rest' && resting.length ? courts.length : courts.findIndex(match => match.id === selectedCourt);
  const scoring = !ended && status === "live" && round === currentRound;
  const courtIndex = selectedIndex >= 0 ? selectedIndex : scoring ? Math.max(0, nextScoringCourt(courts, currentRound)) : 0;
  const nextCourt = scoring ? nextScoringCourt(courts, currentRound, courtIndex) : -1;
  const match = courts[courtIndex];
  const waiting = busy;
  const runAction = props.runAction;
  const canScore = !!match && canScoreCommandMatch(match, status, currentRound, voided);
  const result = !!match && countsTowardScore(match);

  useEffect(() => {
    if (tabsRef.current) tabsRef.current.scrollTop = 0;
  }, [mode, round, courtIndex]);

  useEffect(() => {
    closeRef.current?.focus();
    // Follow the visible area when a mobile score keyboard opens.
    const viewport = window.visualViewport;
    const resize = () => {
      const frame = panelRef.current?.parentElement;
      if (!frame || !viewport) return;
      const shrinking = viewport.height < frame.clientHeight;
      frame.style.height = `${viewport.height}px`;
      frame.style.top = `${viewport.offsetTop}px`;
      const focused = document.activeElement;
      if (shrinking && focused instanceof HTMLInputElement && frame.contains(focused)) {
        focused.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      }
    };
    resize();
    viewport?.addEventListener('resize', resize);
    viewport?.addEventListener('scroll', resize);
    return () => {
      viewport?.removeEventListener('resize', resize);
      viewport?.removeEventListener('scroll', resize);
    };
  }, []);

  function changeRound(value: number) { setBrowsedRound(value); }
  function changeCourt(index: number) {
    if (round !== null) props.onCourtChange(round, courts[index]?.id ?? 'rest');
  }

  const primaryAction = status === 'draft' ? props.onStart : roundAction === 'advance' ? props.onAdvance : props.onComplete;
  const primaryLabel = status === 'draft' ? 'Start event' : roundAction === 'advance' ? `Start round ${data.nextRound}` : roundAction === 'complete' ? 'Review results' : 'Check schedule';

  return (
    <div ref={panelRef} className="rr-command-frame">
      <fieldset disabled={waiting} aria-busy={waiting} className="contents">
      <header className="rr-command-header">
        <div><p><Activity size={14} /> PULSE <span>COMMAND CENTER</span></p><Dialog.Title title={name}>{name}</Dialog.Title></div>
        <Dialog.Close asChild><button ref={closeRef} className="rr-command-close" aria-label="Close command center"><X size={20} /><span>Close</span></button></Dialog.Close>
        <Dialog.Description className="sr-only">Browse courts and rounds, enter live scores, and move play forward. Browsing the schedule does not advance the event.</Dialog.Description>
      </header>
      <Tabs ref={tabsRef} className="rr-command-tabs" value={mode} onValueChange={value => setMode(value as Mode)}>
        <div className="rr-command-roundbar">
          {mode === 'schedule' ? (
            <div className="rr-command-picker">
              <button aria-label="Previous round" disabled={roundIndex <= 0} onClick={() => changeRound(data.rounds[roundIndex - 1])}><ChevronLeft /></button>
              <select aria-label="Choose round" value={round ?? ''} onChange={event => changeRound(Number(event.target.value))}>
                {!data.rounds.length && <option value="">No rounds</option>}
                {data.rounds.map(value => <option key={value} value={value}>Round {value}{value === currentRound && status === 'live' && !voided ? ' · Live' : ''}</option>)}
              </select>
              <button aria-label="Next round" disabled={roundIndex < 0 || roundIndex >= data.rounds.length - 1} onClick={() => changeRound(data.rounds[roundIndex + 1])}><ChevronRight /></button>
            </div>
          ) : <div className="rr-command-round-title"><span>{mode === 'next' ? 'NEXT UP' : ended ? 'EVENT CLOSED' : status === 'draft' ? 'READY TO PLAY' : 'ON COURT'}</span><strong>{round === null ? 'All rounds covered' : `Round ${round}`}</strong></div>}
          <span className="rr-command-state">{ended ? voided || status === 'voided' ? 'Voided' : 'Complete' : status === 'draft' ? 'Preview' : round === currentRound ? <><i /> Live</> : 'Preview'}</span>
        </div>
        {loadError && <div className="rr-command-error" role="status">Could not refresh. Retry before scoring.<button onClick={() => void runAction(props.onRefresh)}>{waiting ? 'Refreshing…' : 'Retry'}</button></div>}
        {!ended && status === 'live' && !roundAction && <div className="rr-command-error" role="status">The saved rounds don’t match the event settings. Close the command center and review the schedule before advancing.</div>}
        {(['live', 'next', 'schedule'] as const).map(value => (
          <TabsContent key={value} value={value} className="rr-command-panel" tabIndex={-1}>
            <div className="rr-command-stage" key={`${round}-${match?.id ?? 'rest'}`}>
              {match ? (
                <article className="rr-command-court" aria-label={`Round ${round}, Court ${match.court_no}`}>
                  <div className="rr-command-court-heading"><h2>Court {match.court_no}</h2><span aria-live="polite">{match.abandoned ? resolvedMatchLabel(match) : result ? <><Check size={14} /> Score saved</> : canScore ? 'Awaiting score' : ended ? 'No result' : !hasAssignedPlayers(match) ? 'Awaiting players' : 'Matchup'}</span></div>
                  <div className="rr-command-teams">
                    {([1, 2] as const).map(team => {
                      const names = team === 1 ? match.team1 : match.team2;
                      const score = team === 1 ? match.team1_score : match.team2_score;
                      const other = team === 1 ? match.team2_score : match.team1_score;
                      return <div key={team} className="rr-command-team" data-winner={result && score! > other!}>
                        <div><span className="rr-command-team-label">TEAM {team}</span>{names.map((player, index) => <p key={index}>{player}</p>)}</div>
                        {canScore ? <Input type="number" inputMode="numeric" min={0} max={99} placeholder="—" aria-label={`Court ${match.court_no}, team ${team} score`} value={scores[match.id]?.[team === 1 ? 'team1_score' : 'team2_score'] ?? ''} disabled={waiting || !!loadError} onChange={event => props.onScoreChange(match.id, team === 1 ? 'team1' : 'team2', event.target.value)} />
                          : <strong className="rr-command-score">{match.abandoned ? '—' : score ?? '—'}</strong>}
                      </div>;
                    })}
                    <span className="rr-command-versus" aria-hidden="true">VS</span>
                  </div>
                  <div className="rr-command-court-action">
                    {canScore ? <ScoreAction onChange={(team, value) => props.onScoreChange(match.id, team, value)} draft={scores[match.id]} disabled={waiting || !!loadError}
                      saving={savingScore === match.id} onSave={() => {
                        // Stay on this result so the host can verify it before moving on.
                        props.onCourtChange(currentRound, match.id);
                        void runAction(() => props.onSaveScore(match.id));
                      }} />
                      : <p>{match.abandoned ? 'This court is resolved. Its result is excluded from standings and player totals.' : result ? 'Result recorded. Browse the next court when ready.' : ended ? 'Event closed · schedule kept for reference.' : status === 'draft' ? 'Start the event when your players are ready.' : !hasAssignedPlayers(match) ? 'Fill all four spots before entering a result.' : round != null && round < currentRound ? 'No result recorded for this court.' : `Saved assignment · starts when round ${round} goes live.`}</p>}
                  </div>
                </article>
              ) : resting.length > 0 ? (
                <article className="rr-command-rest"><Coffee size={28} /><h2>Resting this round</h2><p>Check Schedule for their next assignment.</p><ul>{resting.map(player => <li key={player.id}>{player.name}</li>)}</ul></article>
              ) : <div className="rr-command-empty"><Check size={32} /><h2>{round === null ? ended ? 'Event closed' : 'No next round' : 'No courts scheduled'}</h2><p>{ended ? 'Explore saved rounds in Schedule.' : round === null ? 'You’re on the final saved round. Finish the current games when ready.' : 'Close the command center to manage your schedule.'}</p></div>}
            </div>
            {pages > 0 && <nav className="rr-command-court-nav" aria-label="Court navigation">
              <button aria-label="Previous court" disabled={courtIndex === 0} onClick={() => changeCourt(courtIndex - 1)}><ChevronLeft size={20} /></button>
              <select aria-label="Choose court or resting players" value={courtIndex} onChange={event => changeCourt(Number(event.target.value))}>
                {courts.map((court, index) => <option key={court.id} value={index}>Court {court.court_no}{court.abandoned ? ` · ${resolvedMatchLabel(court)}` : court.team1_score !== null && court.team2_score !== null ? ' · Scored' : ''} · {index + 1} of {pages}</option>)}
                {resting.length > 0 && <option value={courts.length}>Resting · {resting.length} players</option>}
              </select>
              <button aria-label="Next court" disabled={courtIndex >= pages - 1} onClick={() => changeCourt(courtIndex + 1)}><ChevronRight size={20} /></button>
            </nav>}
          </TabsContent>
        ))}
        <footer className="rr-command-footer">
          {!ended && <div className="rr-command-mission">
            <div aria-live="polite"><strong>{status === 'draft' ? props.canStart ? 'Your courts are ready' : 'Check roster and schedule' : `${data.progress.resolved} / ${data.progress.total} courts resolved`}</strong><small>{status === 'draft' ? `${totalRounds} rounds planned` : `Live round ${currentRound}`}</small></div>
            {round !== currentRound ? (
              <Button variant="outline" onClick={() => setMode('live')}>
                {status === 'draft' ? 'First round' : 'Back to live'}<Activity size={16} />
              </Button>
            ) : (status === 'draft' || data.progress.canClose) ? <Button disabled={waiting || !!loadError || !data.rounds.length || (status === 'draft' ? !props.canStart : !roundAction)} onClick={() => void runAction(primaryAction)}>{waiting ? 'Working…' : primaryLabel}<ArrowRight size={16} /></Button>
              : nextCourt >= 0 && !canScore ? <Button aria-label={`Next unscored court, court ${courts[nextCourt].court_no}`} onClick={() => changeCourt(nextCourt)}>
                Score court {courts[nextCourt].court_no}<ArrowRight size={16} />
              </Button>
              : <span className="rr-command-pending">{data.progress.pending} to go</span>}
          </div>}
          <TabsList className="rr-command-nav" aria-label="Command center views">
            <TabsTrigger value="live"><Activity size={18} /><span>{ended || status === 'draft' ? 'Courts' : 'Live courts'}</span></TabsTrigger>
            {showNext && <TabsTrigger value="next"><ArrowRight size={18} /><span>Next up</span></TabsTrigger>}
            <TabsTrigger value="schedule"><ListOrdered size={18} /><span>Schedule</span></TabsTrigger>
          </TabsList>
        </footer>
      </Tabs>
      </fieldset>
    </div>
  );
}
