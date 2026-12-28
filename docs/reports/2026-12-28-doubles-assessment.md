# PULSE doubles assessment, version 4

The assessment helps a doubles player pick a practice target, discuss suitable games with an organizer and compare a prediction against play. Its scale runs from 1.5 to 4.5. It does not change match ratings or certify eligibility for an event.

## What informs the questions

- [USA Pickleball’s skill matrix](https://usapickleball.org/docs/levels/Player-Skill-Level-Matrix.pdf) describes progress in areas such as the serve, return, groundstrokes, dinks, third shots, volleys and strategy. PULSE breaks these down into 16 skills. The skill guide links each one to teaching material.
- [USA Pickleball’s 3.5 assessment sheet](https://usapickleball.org/docs/levels/Skill-Assessment-for-3.5.pdf) asks a rating team to observe specific behaviors on a 0–3 scale. PULSE uses its own questions and asks about successes in ten similar situations. A matching number on the two scales does not imply the same evaluation.
- [Lozano and colleagues, 2025](https://ideas.repec.org/a/taf/rpanxx/v25y2025i5p868-880.html) analyzed 6,839 shots in eight professional men’s doubles matches. They studied shot types, locations and outcomes. In that sample 60.5% of rallies lasted 3–10 shots. This gives context for asking about individual actions and sequences within a point. It cannot validate the question weights, thresholds, or scale for recreational players.

## Counting and interpretation

A player can estimate from recent doubles games or ask a partner to tally the next ten comparable chances. A three-shot sequence counts once per qualifying rally, with all three shots needed for success. Zero means every attempt failed. Unsure means the player lacks evidence. It counts toward completion and reduces evidence support, without contributing a success rate.

The questionnaire stores only confirmed answers. The counter in the report is for comparison after completion. It loads the owner’s corresponding answers on demand, keeps separate counts for each situation in memory and never edits the report or the share card. Counts disappear when leaving the report. A player can repeat the exercise against different opponents to see whether the pattern holds.

There are 64 available questions. The opening 16 cover all skills. If every answer is unsure, stop there and offer review without a score. Otherwise, ask a second question for each skill, probe three common decisions and choose follow-ups based on the remaining evidence. A normal run takes 37–48 questions. The maximum lets a strong player face at least one difficult situation in all 16 skills. Earlier assessments keep their own question banks, limits, response scales and stored results.

Completion requires a finished question sequence with at least 20 scored answers, two or more scored answers for at least eight skills including all six essentials, and three or more dimensions represented. The six essentials are serving, returning, dinking, third-shot drops, resets and positioning. A high rate on a matched pressure target that exceeds the routine rate by at least four out of ten invites review. Different targets or counting units are not compared.

## How the estimate works

For each skill PULSE searches levels in 0.01 increments for the closest fit to the reported frequencies. A logistic curve predicts 80% success at the authored difficulty, with a width of 0.45. The weighted loss uses execution (30%), repeatability (30%), decisions and placement (25%), and pressure (15%) when available. A skill with a single scored situation cannot exceed its difficulty. With more evidence the ceiling rises to half a level above the hardest scored situation.

The overall score combines the equal mean of skills with answers (65%), the lowest essential estimate (20%) and strategy (15%, falling back to the mean when missing). It cannot exceed the lowest essential estimate plus 0.5. PULSE assigns the band before rounding the headline to one decimal. A score of 2.98 displays as 3.0 in the Advanced Beginner band.

Confidence for self-report has a maximum of 60/100 from coverage and agreement. It is not a probability. The guide range is a heuristic. Neither the anchors nor this conversion has been independently calibrated. A perfect synthetic response set reaching 4.5 verifies the software bounds only.

## How to validate a future scoring revision

1. Recruit consenting doubles players across levels, clubs and playing contexts. Decide sample sizes from a precision target in advance. Keep a separate evaluation group by player and club.
2. Collect a baseline report before observation. Ask independent coaches who cannot see the scores to record comparable situations and outcomes over multiple games. Keep opportunities, successes, missing situations and context separate. Assess agreement between observers before treating their counts as a reference.
3. Compare reported and observed success by question, difficulty, skill and level. Report signed error, absolute error, sample size and uncertainty at player level. Check whether some questions have high unsure rates, especially pressure and three-shot situations. Compare retakes with stable playing conditions.
4. Test any revised anchors and weights on the held-out group. Publish errors and limitations by group before changing the label or making accuracy claims. Preserve existing snapshots with their original version. No research collection or automatic sharing was introduced in this release.
