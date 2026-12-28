# PULSE Pickleball

PULSE is a Vite, React, TypeScript, Tailwind CSS, Capacitor, and Supabase application for pickleball players, venues, leagues, tournaments, and communities.

## Local development

Requirements: Node.js 20 and npm.

```sh
npm ci
npm run dev
```

The browser app is served at `http://localhost:8080` by default.

## Verification

```sh
npx tsc --noEmit -p tsconfig.app.json
npm run check:unused
npm run lint
npm run test -- --maxWorkers=2
npm run build
```

The unused-code check covers the app TypeScript project. Review exports,
dynamic imports, public links and external consumers before removing code.
See the [required checks for every change](AGENTS.md#required-checks-for-every-change).

For Round Robin or ladder changes, run `npm run test:round-robin-events` or
`npm run test:ladder-leagues` respectively. For scheduling changes, save the
first `npm run benchmark:round-robin` report before running it again.

## Architecture

- Frontend: Vite/React static application
- Backend, authentication, database, storage, and Edge Functions: Supabase
- Source control and deployment automation: GitHub Actions
- Web hosting: Firebase Hosting
- Transactional email: direct Resend delivery, branded as PULSE
- Native packaging: Capacitor for Android and iOS

PULSE runs independently of Lovable. Runtime and deployment checks reject its
gateways, credentials, client packages and hosting origins.

For isolated signup testing, use a separate Supabase project and copy
`.env.staging.example` to `.env.staging.local`. `npm run dev:staging` refuses
to use the production project. See
`docs/reports/2026-09-22-session-verification-and-independent-staging.md`
for the account-verification rollout and required live checks.

## Web deployment

Firebase Hosting serves the compiled `dist/` directory. Production deployments from `main` are controlled by `.github/workflows/firebase-hosting-deploy.yml` and the `AUTO_FRONTEND_DEPLOY` repository variable.

Before enabling automatic deployment, configure the `FIREBASE_SERVICE_ACCOUNT_PULSE_PICKLEBALL_C60E1` GitHub Actions secret and complete the steps in `docs/FIREBASE_HOSTING_CUTOVER.md`.

Manual local deployment, after authenticating the Firebase CLI:

```sh
npm ci
npm run build
npx firebase-tools deploy --only hosting --project pulse-pickleball-c60e1
```

## Mobile builds

```sh
npm run cap:sync
npm run android:open
```

Release builds bundle the generated `dist/` assets and do not rely on a remote preview server.
