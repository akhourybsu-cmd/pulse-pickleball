import { useState } from "react";
import { Plus, RotateCcw, Trophy } from "lucide-react";

const openingScore = [10, 9];
const teams = ["Your team", "Opponents"];

/** A short, local scoring demo. Points here never enter match history. */
export function ScoreDemo() {
  const [score, setScore] = useState(openingScore);
  const [ours, theirs] = score;
  const ended = Math.max(ours, theirs) >= 11 && Math.abs(ours - theirs) >= 2;
  const status = ended ? (ours > theirs ? "You win!" : "Opponents win") :
    ours === theirs ? "Tied · Win by 2" : "Game point";

  return (
    <div className="mkt-score-demo play-controls" role="group" aria-label="Try scoring a pickleball game">
      <div className="mkt-demo-heading">
        <span aria-live="polite" aria-atomic="true">
          {ended ? <Trophy size={16} aria-hidden /> : <span className="mkt-live-dot" aria-hidden />}
          {status}
          <span className="sr-only">. Your team {ours}, opponents {theirs}.</span>
        </span>
        <button type="button" onClick={() => setScore(openingScore)} aria-label="Reset score demo">
          <RotateCcw size={14} aria-hidden /> {ended ? "Play again" : "Reset"}
        </button>
      </div>
      <div className="mkt-demo-scores">
        {teams.map((team, index) => (
          <button
            type="button"
            key={team}
            aria-label={`Add a point for ${team.toLowerCase()}`}
            aria-disabled={ended}
            onClick={() => {
              if (!ended) setScore(score.map((points, side) => side === index ? points + 1 : points));
            }}
          >
            <span>{team}</span>
            <strong className="play-pop" key={score[index]}>{score[index]}</strong>
            {!ended && <Plus aria-hidden size={17} />}
          </button>
        ))}
      </div>
      <p>Scoring demo · {ended ? "Final score" : "Tap a team to add a point"}</p>
    </div>
  );
}
