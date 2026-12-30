# PULSE V4 courtside validation kit

**Start with the [pilot protocol](PULSE-V4-Pilot-Protocol.pdf).** The first question is whether independent coaches can identify the same chances and outcomes. The second is how closely a player's estimate out of ten matches comparable play. This kit contains no participant results. The pilot cannot establish the accuracy of the 1.5–4.5 level.

| File | How to use it |
| --- | --- |
| [Pilot protocol · 10 pages](PULSE-V4-Pilot-Protocol.pdf) | Print the plan on page 10. Freeze assignments, stopping rules, safeguards and evaluation criteria before enrollment. |
| [Field sheets · 5 pages](PULSE-V4-Field-Sheets.pdf) | Print US Letter single-sided with automatic orientation. Pages 1–2 are landscape. Give each observer a separate page 1 per visit. Keep pages 2–3 with the coordinator. Cut the cards on page 4. Page 5 has the rotation. |
| [Observation criteria · 18 pages](PULSE-V4-Criteria.pdf) | Give each observer pages 1–2 and the relevant skill pages. Use the court diagrams, trigger, success and exception rules for the assigned codes. |
| [Offline V4 questionnaire](PULSE-V4-Offline.html) | Download the file and open locally in a modern browser with JavaScript. Use a private screen after consent. Copy the coordinator grid, check totals, then erase. The file works in memory without an account, remote requests or saved responses. |
| [Blank Excel workbook](PULSE-V4-Comparison.xlsx) | Open a private local copy in Excel with automatic calculation. Follow the linked **Start** sheet. Only blue entry cells need input. No macros, external data connections or sign-in are needed for the calculations. |
| [64-item crosswalk · UTF-8 CSV](V4-item-crosswalk.csv) | Match short codes, permanent item keys, exact prompts, dimensions, units, authored anchors and the proposed court rules. Open as UTF-8 and keep keys as text. |

## Run the pilot

1. Obtain local approval and voluntary permission from every adult on court. Use the shared block's withdrawal card for incidental partners and explain that only the focal player completes the form. No names, contact information, player accounts, signatures, recordings, rosters or identifying notes. Never upload a completed copy, including to this repository.
2. The proposed pilot uses 24 focal players at three independent clubs. Use one workbook, with eight shuffled packets per site. Fix four situations per packet in **Plan** before the first response. The default rotation emphasizes routine serve and return plus two other skills or situations. It samples a subset of the bank.
3. Administer the offline form before either observation. Transcribe each stage column top to bottom into **Self** or **Retake**. Enter the original baseline band or status in **Plan**. Never reconstruct it from the rounded score. A stopped baseline is excluded from prediction errors. For a stopped retake discard the partial repeat and use **Missed**.
4. Keep both observers blind to answers and each other's calls. Run up to three normal doubles games within 45 minutes. Return in 7–14 days under comparable conditions. Pair the sealed records by game, rally and shot. Enter the first ten candidate events per assigned item per visit, including exclusions. Give every assigned visit row a disposition.
5. Resolve transcription flags against the original records. Review **Agreement** before **Dashboard**. Inspect **Compare**, **Players**, **Items** and **Breakdown** for denominators, blind spots and group differences. A **HOLD** keeps estimates diagnostic. **REVIEW ONLY** still requires a human assessment of missing evidence, drift, uncertainty and generalizability.
6. Keep coded materials locked and use an encrypted offline working copy. Cell protection only guards against accidental edits. Honor withdrawal by code, purge the affected records and recalculate. After the 30-day window destroy coded materials and temporary copies. Retain only pooled summaries with small cells and revealing complements suppressed.

## Read results safely

- **0** is an observed or reported count of zero successes. **U** means unsure. **N** means the retained adaptive path did not ask the question. **M** on a response means shown without a recorded answer. In the event ledger **M** means an observer missed a candidate. A blank input is unentered.
- The primary comparison uses a numeric baseline and observer A's first ten eligible chances across visits. Signed error in percentage points is 100 × (reported proportion − observed proportion). A positive error means overprediction. Each player receives equal weight in group estimates. Report coverage alongside bias and absolute error.
- Fewer than ten chances, observer B's counts and repeatability are separate diagnostics. The six three-chance items count one qualifying rally. Report interrupted sequences separately. A repeatability estimate for frequencies does not quantify error in the overall PULSE level.
- Before making accuracy claims, follow protocol page 9. Reserve independent clubs and players, size the evaluation for precision, lock the model and endpoints, and use a genuinely independent criterion for any level claim. Publish limitations and group results. A spreadsheet test, successful practice session or small pilot supplies no proof of scoring accuracy.

## Version and scope

Kit 01 is pinned to PULSE revision `180d36a1b34a639627ad79ea1675e731f5b5763d` from main. The [methodology](https://github.com/akhourybsu-cmd/pulse-pickleball/blob/180d36a1b34a639627ad79ea1675e731f5b5763d/docs/reports/2026-12-28-doubles-assessment.md) and [V4 bank](https://github.com/akhourybsu-cmd/pulse-pickleball/blob/180d36a1b34a639627ad79ea1675e731f5b5763d/src/lib/skill/questionBankV4.ts) define the assessment. The offline file bundles the existing [adaptive selection](https://github.com/akhourybsu-cmd/pulse-pickleball/blob/180d36a1b34a639627ad79ea1675e731f5b5763d/src/lib/skill/adaptiveV2.ts) and [scoring](https://github.com/akhourybsu-cmd/pulse-pickleball/blob/180d36a1b34a639627ad79ea1675e731f5b5763d/src/lib/skill/scoringV2.ts) for private administration. No live scoring or saved assessment is changed.

Court thresholds, sampling, timing and review gates are proposed pilot conventions. Freeze them for one study. If the bank, rules or model change, issue a new version and preserve the prior definitions.
