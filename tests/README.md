# Integration tests

Run `npm test` for the full suite, or use the following command for the database contracts.

```sh
npx vitest run tests/rr_slice2a tests/skill_security tests/skill_organizer --maxWorkers=2
```

Each suite creates an in-memory PostgreSQL database with PGlite. It runs the repository migrations for the operations under test. No project credentials or pre-seeded events are needed. Fixtures are disposable and outgoing notifications and payments stay disconnected.

| Suite | Coverage |
| --- | --- |
| [Round Robin participants](rr_slice2a/README.md) | Membership changes, active games, guest substitutions, idempotency and counted standings |
| Skill security | Draft grants, scoring, retry behavior, owner checks and protected completion |
| Skill organizers | League authorization, sanitized cards, private notes, review history and unchanged player levels |

The assessment harness runs the bundled `skill-complete` handler and shared scoring engine. The local adapter supplies a verified test identity and translates the database calls into SQL executed with the caller's role. Transactions share one database connection, so overlapping handler requests exercise idempotency but do not measure multi-connection lock contention.

The layout suite runs in headless Chrome or Chromium using Playwright Core. CI uses system Chrome. Set `PULSE_CHROME` to a local browser executable if needed. Missing browsers fail the check. The suite intercepts all requests and serves its local build in memory.

## Optional skill checks on hosted staging

Use a dedicated disposable Supabase project with the current migrations and the `skill-complete` function. Provide `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` through the environment. Keep credentials out of the repository and logs.

```sh
PULSE_SKILL_STAGING=true npx vitest run tests/skill_security tests/skill_organizer
```

The explicit flag requires all three settings and rejects the production project. Hosted staging exercises the actual Auth, PostgREST and Edge Function transports. The harness creates unique test accounts, leagues and assessments. It removes leagues before deleting users. If a run is interrupted, look for accounts with the `pulse-skilltest+` email prefix in that disposable project.
