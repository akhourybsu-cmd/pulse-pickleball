# Local assessment preview

From the repository root:

```powershell
node node_modules/vite/bin/vite.js --config tests/skill/browser/vite.config.ts --host 127.0.0.1 --port 5198
```

Open [the preview](http://127.0.0.1:5198/tests/skill/browser/index.html).

This renders the production assessment page, hook, question card and result components against a local-storage Supabase adapter. It makes no backend requests. Use the toolbar to inspect all 64 scenarios, simulate a failed save, seed a completed questionnaire, reset preview data or constrain the layout to phone width. Reload to verify draft resume.

With the preview running, run `node tests/skill/browser/check-layout.mjs` from the repository root. Set `CHROMIUM_PATH` to your Chromium executable if Playwright has no local browser. This checks resize behavior, editing during an on-court count, keyboard tab navigation, and all three report views at phone, tablet and desktop widths in light and dark themes.

Run `node tests/skill/browser/check-handoff.mjs` against the same server for
the guest card, invite link, signup with and without email verification,
cancelled OAuth, blocked storage, retry, signed-out history and missing draft checks. The local
adapter records only callback URLs. It never sends credentials or messages.

The preview now starts at the public guest flow and remembers its route on refresh. Use **Seed guest questions** to reach completion, then **See my results** to inspect the full guest report. The save CTA opens the actual Auth presentation. **Simulate sign-in** triggers the local auth return. The actual form can also be tested using only dummy data such as `player@example.test`: signup returns a confirmation-required response without sending email, while password sign-in emits a mock session. **Require mock email MFA** makes that sign-in show the real challenge UI; use Send code and then enter `123456`; other codes fail in the local stub. Pending verification survives a page refresh. The preview now uses the real AuthStateProvider; only the backend adapter is replaced. This is a UI timing test, not an MFA security test. **Fail next save** exercises claim retry. **Account flow** opens saved history. **Homepage** shows the public entry points with the assessment flag enabled and links to the searchable guide. All identities and saved reports in this preview are local fixtures; never enter real credentials.

Guest checks exercised: answer/refresh resume; report before signup; assessment-specific Auth copy; automatic save only with matching explicit intent; failed transfer retains report and retry succeeds; history reopens full analysis; unrelated sign-in does not claim a guest report; report/homepage fit a 390px viewport. Database authorization and transactional behavior are covered separately by `guest-claim-database.test.ts` against the actual SQL. Real email verification and OAuth must be checked in staging.

Checks exercised: unselected answer cannot continue; keyboard slider; failed save retains selection; retry advances once; reload resumes; review/edit preserves the update; completion calls the authoritative pure core; result discloses evidence; retake clears answers; animation play/pause; no horizontal overflow at 390px. The backend adapter does not validate RLS, real JWT authorization, network latency or concurrent server transactions.

Diagram clarity checks (October 8, assessment V3): all 64 current scenarios render at a 390px viewport without horizontal overflow. Court and height views share the same timeline. The controls support play/pause/resume/replay, slow playback, a seek bar, individual steps and a persistent left-handed view. Every three-shot question contains three actual exchanges. Unit tests also cover all 64 legacy V2 timelines, continuous flights/player movement, explicit bounces, net clearance, legal serve targets, lob height and recovery movement. Reduced motion uses manual steps without autoplay.

V3 browser checks: a new guest draft can be answered, reviewed, edited and resumed after reload. New drafts use a separate storage key so an older open app cannot delete them; legacy V2 drafts retain their questions/scoring and move to the new key when saved. A completed V3 guest report renders without overflow, a failed account import retains it, retry succeeds, and the full report reopens in account history with model v3. The guide uses the same current question examples. External technique lessons open on their publishers’ sites; there are no downloaded or embedded third-party video files.

The diagrams explain placement, height and timing, not biomechanics. Teaching sources do not validate the numerical model. Independent coach review and real-player calibration are still outstanding.

Use **Stall request** to simulate an account request that never resolves, even after abort. **Report load** followed by reload must show Retry after 15 seconds; restore None and Retry to recover. **Answer save** must retain the selection and re-enable Save after 15 seconds. **Activity metadata** must not delay a successfully saved answer. **Result save** must leave the finalizing screen after 25 seconds, reload the durable answers and allow another completion attempt. Restore None to finish, then reload to verify the saved report. These four recovery paths were exercised against the real assessment hook and local adapter.

Assessment profile and sharing checks (October 8): **Profile cards** renders the owner entry and the read-only player summary. The owner can open the report or open Share card directly. Saved history can also open a card for its selected assessment. The report opens on Overview with strengths and practice suggestions. Skills and Scoring contain the detailed estimates and evidence. At 390px there is no horizontal overflow; the share dialog scrolls vertically and supports blank and long display names. Square (1080 × 1080) and portrait (1080 × 1350) PNGs were downloaded and visually inspected; Copy caption includes the self-assessment label and public assessment URL. The SVG preview is the actual export source, contains no remote assets, and only includes the displayed summary. Unit tests cover legacy reports, supported-strength filtering, native share success/cancellation, unsupported/failed share download fallback, and a decoding timeout with URL cleanup. Native sharing to an actual social app still depends on the device; no social posts or real player records were created during testing.

Share-card fidelity follow-up (October 8): exports now render at 2× resolution: square **2160 × 2160** and portrait **2160 × 2700**. Both downloaded PNGs were inspected for lighting, text clarity and framing. **Share card gallery** renders all eight assessment bands in both formats using local visual fixtures, including a blank name, a long two-line name, a 40-character unbroken name, empty strengths and long strength labels. All 16 layouts were measured in-browser with no text clipping or overlapping text bounds. The updated share dialog also fits a 390px viewport without horizontal overflow. The complete decorative medallion does not encode progress or percentile; the self-assessment and provisional labels remain explicit.

## Version 4

New runs use exact counts from zero to ten. Earlier drafts still use their original controls. The local toolbar never connects to a real account. Use the following checks against the guest and account routes above.

1. Start with no selection. Confirm the disabled save, open the court illustration, then switch to **Count on court**. Count ten, undo once, replace the last answer and save. Confirm that only the final count appears in Review.
2. Mark a question **Unsure**, refresh, filter Review, edit the answer and return to the next question. Exit and resume. Finish with recent-game estimates, then open **See my results**. The guide can show another band without changing the score.
3. Open **Check your estimate on court**, count another set and compare the displayed counts. Check undo, changing the situation, returning to the original set, and clearing that set. Closing the report discards the practice tally. The stored answer is unchanged.
4. Simulate sign-in and use **Fail next save** before saving to the account. Retry, open the saved result and select it in History. Confirm the comparison uses the answers for that report. Start a retake and check no answer is selected.
5. In **Account flow**, test a failed answer write, retry and reload. **Seed unsure questions** should stop without a score and offer review. **Seed completed questions** should allow a report.
6. Run each of the 64 scenes at narrow phone and desktop widths with light and dark palettes. Check the animated and reduced-motion paths, touch target size, clipped labels and document overflow. For a three-shot scene verify the tally counts rallies.

See the [assessment method and validation plan](../../../docs/reports/2026-12-28-doubles-assessment.md).
