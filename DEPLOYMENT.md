# Deploy Encore

## International update — 8 November 2026

Apply additive migrations 008_usability, 009_listening_windows, 010_journey and 011_international in order before deploying the new source. Migration 011 removes the India-only eligibility/signup restriction, validates country/region codes and IANA age-check time zones, and preserves existing reviewed members and expirations. No production SQL has been executed in this session: authenticated Supabase database administration is still unavailable. Do not deploy the saved international version until the migrations are applied and verified.

New signups explicitly choose country/region and can review their detected time zone. Country is private; matching still requires a shared music language and the same age group, eligibility, capacity and all block/cleanup checks. Existing operational approvals are preserved, not created by this update.

## Public signup update — 7 November 2026

Public Google signup now needs no invitation or organizer review. Apply migration 006_public_signup.sql after 005. New members declare their date of birth and India availability; the server stores only age group, access source and age-check expiry, not the date of birth. Ages 13–15, 16–17 and 18+ match separately. Public accounts do not require guardian approval or moderator presence. Existing restrictions, reports, blocks, organizer MFA, privacy/rights launch switches, capacity and cleanup checks remain. Legacy invitation/review instructions below apply only to that older flow.

Google Auth Platform must allow your intended audience: if the OAuth app remains in Testing, publish it to Production to let people beyond your Google test-user list sign in. This is a provider-console setting, separate from Encore invitations.

The local chat-word preference is enabled by default and can be changed in Chat settings or the room audio/settings dialog. It masks common English explicit words on that browser only, can miss variants and other languages, and does not censor live audio/video or guarantee appropriate content. It does not replace report/block controls.

Production: https://encore-listening-room.poonamchand-varma.chatgpt.site

The site is already hosted on Sites with Supabase and LiveKit configured. Use the existing project `YOUR_SITES_PROJECT_ID`. A new hosting account, domain, SMTP service or paid plan is not required for the current Google sign-in flow. Preserve the existing hosting audience and application invitation checks.

## Release checks

From the source checkout, using Node 22.13 or later:

```powershell
npm ci
npm run verify
```

If dependencies are already installed and the lockfile is unchanged, skip `npm ci`. `verify` runs every root `tests/*.test.ts` test, checks TypeScript and builds the production Worker. It stops at the first failure and does not publish, alter the production database or require production secrets. Never publish a failed build.

For the Sites source workflow, use these ordered command arrays to avoid building twice:

```json
[
  ["node", "scripts/verify-release.mjs", "--checks-only"],
  ["node", "<installed-sites-plugin>/scripts/build-site.mjs"]
]
```

Use the installed Sites workflow to open the existing repository, run the checks, package its production build and push the exact source commit. Pass repository credentials through the helper's hidden stdin. Save the returned archive with that commit, then deploy that saved version using the site's existing audience. Do not upload the source tree as a static site: Encore requires server routes and a Worker. After a successful unchanged local build, the source workflow may omit already-completed commands.

## Runtime configuration

Keep these seven values in Sites runtime settings; keep them out of source, archives and browser bundles:

- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY` (this key and the URL are intentionally public in `/api/config`)
- `SUPABASE_SERVICE_ROLE_KEY`
- `LIVEKIT_URL`
- `LIVEKIT_API_KEY`
- `LIVEKIT_API_SECRET`
- `ENCORE_SWEEP_SECRET`

Keep local `.dev.vars` ignored. The Supabase service-role key, LiveKit credentials and sweep secret must never have a `NEXT_PUBLIC_` prefix. `/api/config` should return `configured: true` and `Cache-Control: no-store`, exposing only the two public Supabase values.

## Database and background work

Existing production migrations are already applied. Do not rerun the initial SQL or create another database. For a fresh project, use [SETUP.md](./SETUP.md), including all five migrations and the signup hook. Future migrations must pass the isolated database tests and be reviewed before production application. Additive changes should precede application deployment so the previous version remains compatible during rollout.

The active watchdog runs every ten seconds. Its Vault URL points to the secret-protected `/api/internal/sweep` endpoint. LiveKit sends signed callbacks to `/api/livekit/webhook`. Check **Community desk → Health & usage** for a recent successful heartbeat and pending/failed shutdowns. Never clear unfinished room shutdown jobs merely to permit matching.

## After publishing

1. Confirm the returned deployment succeeded and retains the same URL.
2. Open `/` and `/login`; confirm images, favicon, `/robots.txt` and `/sitemap.xml` return successfully.
3. Check `/api/config` is configured and uncached. An unauthenticated POST to `/api/encore/snapshot` and `/api/internal/sweep` must remain rejected.
4. Smoke-test the local tour on desktop and mobile. It must remain labeled as a tour and must not create real calls.
5. With authorized test accounts on two physical devices, check real calling, recipient-confirmed chat/request/applause, leaving, microphone unplugging and network reconnection. Automated tests and a tour cannot certify those hardware/network conditions.

Usage warning thresholds need the current free allowances entered by an organizer. Unknown provider billing/bandwidth values remain unavailable. Do not enter guessed quotas or change provider plans. Community access and youth launch reviews are operational decisions described in [OPERATIONS.md](./OPERATIONS.md).

## Rollback

Retain the last successful saved Sites version before publishing. If a release fails, redeploy that saved version using the same audience. Investigate cleanup failures before reopening affected calling. Do not reverse database migrations or erase user data as a routine rollback; check compatibility with the prior application version first.
