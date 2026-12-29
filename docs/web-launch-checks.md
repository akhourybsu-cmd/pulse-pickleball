# PULSE web launch checks

## Before spending on a player campaign

Start at [the free doubles assessment](https://pulsepb.com/skill-assessment). Describe the result as a provisional self-assessment. Saving requires a PULSE account. Use supported U.S. locations for the pilot while signup requires a state. Keep paid checkout and tournaments out of the campaign.

- Use a fresh, approved test mailbox on a real phone. Start from the ad browser, finish the questions, save, confirm the email, and check for exactly one entry in My assessments. Repeat with Google and a password reset. Record the browser, elapsed time and outcome. Keep email addresses, confirmation links and answers out of shared logs.
- Try confirmation in a second tab and on a different device. Guest answers remain in the original browser for up to seven days. Return there and sign in with the confirmed account. If storage is blocked, keep that tab open and download the result before leaving.
- Confirm that the support mailbox receives a reply. Assign a platform admin to chat reports and a backup reviewer for reports involving an admin. Confirm eligibility, privacy wording and campaign audience with the policy owner before launch.

## Reading results

An example link is [the Instagram pilot](https://pulsepb.com/skill-assessment?utm_source=instagram&utm_campaign=pilot-a). Admin → System health shows supported tags. Use a new browser profile for each test. Internal navigation preserves first-touch labels without copying query strings into account or invitation links.

Measurement is off until the visitor opts in. Do Not Track and Global Privacy Control prevent enrollment. A random browser code lasts seven days. Clearing the choice on Privacy stops future measurement. Daily cleanup removes expired server records. Verify the scheduled job named `pulse_launch_expiry` in Supabase Cron after deployment.

Visits measure consenting browsers. Each stage counts once per visit. The new-user count requires an email-confirmed account created after arrival and a verified session. Saves require a completed assessment on that account since arrival. Existing users can save. Stages may be missing if consent came late, storage was cleared, a visit crossed browsers, a connection failed or the intake limit was reached. Compare with ad-platform clicks separately.

## Operating the pilot

The admin overview checks for open reports and client and mail problems every minute while visible. [System health](https://pulsepb.com/admin/system-health) shows the oldest open chat reports, daily counts in UTC and seven days of opted-in visits. Review the report before marking it reviewed. This records the reviewer and time. It does not suspend a player or contact anyone.

Client failures count at most once per kind per page load. The last signal shows a broad area and app version. Check mail-provider delivery and bounce events separately, including Supabase confirmation emails. Log counts can include retries. An empty dashboard cannot establish delivery or uptime.

Before increasing traffic, name the on-call person and backup, enable failure notifications for the Firebase and Supabase workflows, and verify receipt with a controlled staging failure. Rehearse an event on two devices with a lost connection, a roster change, a score retry and a chat reconnect. Review production access and record the backup window and the time taken for an isolated restore.

If signups or saves fail, pause promotion. Compare the deployed [release manifest](https://pulsepb.com/backend-release.json) with the last successful GitHub deployment. Follow [the release checks](./BACKEND_RELEASE_GUARDS.md) and use a reviewed revert of the web changes or a forward fix through main. Preserve applied migration history, submitted reports and player records. Recheck sign-in and saving before resuming.

## Repeatable local checks

Run `npm run build`, then `node tests/launch/check-browser.mjs` and `node tests/launch/check-admin.mjs` with a Playwright Chromium installation or `CHROMIUM_PATH` set to its executable. These checks intercept requests and use synthetic data. Run `npm test -- tests/launch` for the browser preference and disposable PostgreSQL tests.
