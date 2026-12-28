# Round Robin participant scenarios

Run `npx vitest run tests/rr_slice2a`. Each scenario starts with a fresh event, organizer, players and a guest. Tests execute the installed participant function under the anonymous or authenticated database role. Fixture setup and snapshot inspection run separately.

The fixture uses the shared Round Robin schema plus the schedule links, mutation ledger, planner, counted view and current participant function from the repository migrations. Preview and rejection cases compare complete rows, including in-place changes. A finished game keeps its score and is locked. A restart creates a linked successor. An abandoned game stays in the history and is excluded from standings.

These scenarios never read an event ID or sign-in credentials from the environment.
