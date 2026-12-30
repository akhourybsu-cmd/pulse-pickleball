### Required checks for every change

- Review the diff and affected callers before finishing. Remove obsolete imports, state, helpers, styles, dependencies, tests, and debug code made redundant by this change. Check whether removing a caller orphaned another module.
- Trace indirect and external consumers before deleting code. Preserve compatibility and user data. Flag uncertain removals with evidence. Keep unrelated cleanup separate.
- For code changes, run the unused-code check (`npm run check:unused`), relevant lint and type checks, and affected tests. Add a regression test for each bug fix where practical. Run the full test suite and production build before submitting application changes. For documentation-only edits, verify the changed instructions and links.
- Exercise affected user flows, error states, and mobile and desktop layouts when relevant. Check for new requests, renders, listeners, or timers. Measure any performance claim.
- Review the final diff for unrelated edits, secrets, generated noise, and weakened checks. Report fixes, removals, test results, and anything unverified. Never suppress a finding just to make a check pass.

### Onboarding for every player or organizer feature

- Trace how someone with a fresh account finds the feature, understands its value, takes a first action and returns later. Consider both roles, empty data, missing permissions and existing accounts. Prefer guidance where the action happens. Keep optional setup skippable and resumable.
- Preserve the original destination and unfinished work through signup, sign-in and verification, including invitations and assessment results. Reuse saved details. Explain visibility and irreversible choices before saving. Show success only after a confirmed save and keep input available after errors.
- Cover the relevant first-use and returning paths in tests, including back, skip, retry and mobile light and dark layouts. Update quick start or contextual help when the first action changes. Include the onboarding impact and verification in the pull request.
