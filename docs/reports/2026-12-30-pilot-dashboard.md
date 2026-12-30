# Running the PULSE V4 courtside pilot

Open [Admin → Assessment pilot](https://pulsepb.com/admin/assessment-pilot) from the verified owner account. **Field kit** contains the printable materials and the cloud consent script. **Packets** controls enrollment and phone access. **Comparisons** is private to the owner.

This implementation supports one 24-slot development pilot across three coded sites. It uses the [V4 method](2026-12-28-doubles-assessment.md) and [frozen field rules](../assessment-v4/README.md). The live assessment, player profile, rating, snapshots and eligibility decisions are independent of this study.

## Before the first visit

1. Obtain site approval for digital collection, including any required ethics review. The paper protocol describes offline storage. For this workflow, explain the cloud database, routine hosting logs, backups and deletion limits using the digital script. If only offline storage was approved, use the offline kit instead.
2. Lock the sampling plan and office hours for in-person withdrawal. Keep the study within the retention window. Complete observer calibration and practice on paper. Opening a real slot consumes it, even if later withdrawn.
3. Have everyone use a private device, with connectivity and screen lock. Avoid screen sharing, remote QR readers and shared browser profiles. Never keep a roster, name, recording, free-text reason or crosswalk between codes and identities. Give every participating adult the packet code and removal instructions.
4. Shuffle P01–P08 for site A, P09–P16 for B and P17–P24 for C. Choose the assigned packet, setting and four preplanned situations. Confirm voluntary consent from all adults on court. Open visit 1. Context, assignment and first-visit time now lock.

## On court

1. Select **Create link** under **Private baseline**. Let only the focal player scan and open the QR code on their phone. For a remote handoff use **Copy private link** privately. Anyone with an unused link can claim that sheet. Each link is single-use and expires within two hours. No sign-in is needed.
2. The player answers the V4 adaptive sequence in the private tab and selects **Seal my answers**. Unsure means insufficient evidence. A genuine zero is numeric. Unsubmitted answers are held only in memory. A reload before submission loses them. A stopped baseline is excluded from prediction errors. A stopped retake discards its answers.
3. Refresh the owner's page or wait up to 15 seconds. Give coach A and coach B their own links on separate phones. Keep the owner screen and the other phone out of view. Use the same roles at both visits. Roles are assignments, not identity checks.
4. Agree on game and rally numbering. Start each rally at the serve, shot 1. Count all serve attempts. Pick the focus code, set game, rally and shot, and record the call. Use **Next rally** to advance after all calls for a rally. Enter both pre-rally scores for score-specific cues. Use the first focal action for a three-chance sequence and score only one qualifying triple per rally. Log at most ten candidates per item per visit.
5. Wait for sync before leaving. If a save fails, keep the tab open and use **Retry save**. Unsynced edits stay in memory only. Reloading the same tab can restore the last synced coach draft if session storage is available. Use **Replace link** for the same observer on a new device. **Revoke** stops further server access but cannot erase content already visible on a device. Close private screens afterwards.
6. Each coach reviews all four rows, chooses dispositions for missing or interrupted play and seals independently. Original sealed calls cannot be edited. **Close missing sheets** closes only unfinished sheets without saved drafts. For any withdrawal, stop recording, choose **Withdraw & erase packet**, confirm the code and destroy paper copies. The retired slot cannot be reused.
7. Return 7–14 days later. Repeat permission before starting the private retake. Select Stable only for a comparable visit in that UTC-day window. Changed excludes repeatability comparisons. Missed allows play without a retake. Absent and ineligible close visit 2 without calls.

## Interpret and close out

After both visit dispositions are resolved, the dashboard aligns each item by numeric game, rally and shot. It takes the first ten distinct candidate IDs per visit from the union of the two logs. The missing side gets M. Check the original logs and score contexts under **Comparisons → Players**. Flag questionable matches and discrepancies in the study review. Never change an observer's decision to improve agreement.

Read eligibility and outcome agreement first. **Hold** keeps results diagnostic. **Review only** still requires scrutiny of drift, missingness, prevalence and uncertainty. Signed error is self minus A in percentage points. A uses the first ten eligible chances across visits. B and any-n estimates are separate sensitivity checks. Groups weight each contributing player equally. The interval and repeatability assumptions are in [protocol pages 6–9](../assessment-v4/PULSE-V4-Pilot-Protocol.pdf).

Use **Items** to inspect all 64 situations and **Groups** to check setting, site, band, skill, anchor, dimension and counting unit. An unavailable estimate appears as a dash. An invalid adaptive path is excluded and flagged. Results never create an observed PULSE level. A separate preregistered evaluation with independent players and clubs is required for accuracy claims.

Each packet becomes inaccessible 30 days after opening. A database job deletes expired live records every 15 minutes. The unavailable slot number remains. Backups and operational logs follow the host's separate retention schedule. Keep only appropriately suppressed aggregate summaries. The pooled CSV requires five contributing players, resolved visits and no invalid paths. It carries the review status and omits individual and subgroup rows. Replace old exports after withdrawals. Avoid sharing repeated extracts that permit reconstruction by subtraction.

## Implementation checks

Run `npm test -- tests/pilot` for the disposable database and calculation tests. Run `npm run build` and then `node tests/pilot/check-browser.mjs` with Chromium installed. Set `CHROMIUM_PATH` if needed. The browser fixture intercepts requests locally and uses a temporary database. These tests verify software behavior only.
