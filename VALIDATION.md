# Verification — 6 November 2026

## Current release and acceptance status

The 20-feature experience upgrade is published as version 11, with 59 automated tests, TypeScript, a production build and mobile live-tour smoke checks passing at that release. Its additive migration is applied. Independent review fixes cover RSVP payloads, retry gating, camera consent/quality, waiting timers and deterministic chat event identity. Earlier sections below are historical evidence, not the current setup instructions.

Use `npm run verify` for fresh tests, type checking and a production build before each release. Use [DEPLOYMENT.md](./DEPLOYMENT.md) for production checks and rollback. Current sign-in is Google; email magic-link delivery is outside the current sign-in path. The user has confirmed real calling works; physical unplugging, degraded-network recovery, Safari/iPhone and wider concurrency checks are not certified by the automated suite or tour.

Production readiness inspection confirmed all seven required runtime setting names are present, a successful maintenance heartbeat, one active watchdog job and no unfinished/failed room shutdowns. These are time-specific observations, not a promise of future availability. Provider allowance references remain unset until an organizer enters verified free limits; billing and bandwidth totals remain explicitly unavailable.

## Unique @handles

Usernames now normalize to lowercase, accept an optional @ prefix, require 3–20 ASCII letters/numbers/underscores starting with a letter, and exclude reserved service names. A unique partial index on profiles.username enforces ownership at claim/save time. The public availability endpoint returns only a boolean and normalized handle. Availability is provisional; the final transaction rejects a concurrent claim without partial profile edits. Existing profiles retain their display names and may choose a handle in Edit profile.

44 tests passed in the full run, and all six Google-flow tests passed afterward including the added check that handle and display name survive OAuth separately. Browser checks passed taken-handle rejection, case normalization, Continue, separate display-name entry and retained fields on Back. No existing account was assigned a guessed handle.

## Separate sign-in page

The sign-in entry points now navigate to /login. New members enter a display username first, then invitation details, then Google sign-in. Returning members can use Google directly. Usernames are display names, not unique handles or authentication credentials. Existing invitation checks, Google return to the site origin and eligibility enforcement remain unchanged.

41 automated tests pass. Browser checks covered homepage navigation to /login, name-first fields, whitespace rejection, heading focus after Continue, retained values when going back, returning-member controls and invalid-invitation rejection before OAuth. Layouts at 320, 390, 768 and 1280 CSS pixels had no horizontal overflow; the desktop screenshot was visually reviewed.

## Sending indicators and recipient acknowledgements

39 tests pass with the delivery-receipt migration applied locally. Delivery metadata contains event IDs, participants, session, kind and timestamps only; it expires after 24 hours. Sender save does not mark delivery. A recipient browser acknowledges receipt after rendering the fetched snapshot; chat/request acknowledgements require that session's content, while applause is included in the recipient's count. This confirms browser receipt, not that a person read the item. SQL tests cover sender retry deduplication, wrong-recipient acknowledgement, session membership and denied direct access to the internal RPC.

Browser fixture checks passed spinning chat/request/applause indicators before acknowledgement, stopping after acknowledgement, and one saved chat bubble while waiting. The exit notice now says Closing your call; a failed close response checks current server state before presenting a retry. Real two-browser acceptance remains to be repeated by participants after refreshing both clients.

## Room responsiveness update

The suite passes 38 tests, including refresh serialization with a trailing snapshot and the cleanup policy for fast room actions. Chat, requests, applause and snapshots no longer wait for global media teardown queries. Queue/session entry still checks cleanup before joining; session closure, restrictions and other teardown-producing actions retain cleanup. Independent maintenance remains required.

Isolated browser checks with 1.2-second artificial responses passed pending chat display, duplicate-send prevention, preserving the next draft, failed-send restoration, immediate request feedback, request failure rollback and acceptance/completion, pending applause, immediate local exit, closure-failure blocking/retry, and remote-session closure rendering. These checks did not create real calls or measure end-to-end production network latency. Active-room/queue fallback polling is 1.5 seconds; realtime invalidations are retained and concurrent refreshes serialize to avoid stale snapshots.

## Authenticator enrollment recovery

The expanded suite passes 34 tests. Six MFA recovery tests cover resuming an unfinished enrollment, preserving verified authenticators, explicit restart of only the unfinished desk factor, and failure handling. An isolated browser fixture verified code entry against the pending factor, explicit restart with a new QR, clearing the old code, and retaining the QR on repeated setup clicks. No real user's factors were changed by these checks. Completing real authenticator enrollment remains a user acceptance step.

## Google sign-in update

The fresh automated suite passes 28 tests, including invitation prevalidation before OAuth, pending invitation retention, stale invitation clearing for returning members, provider errors, and cancelled-return messages. TypeScript passes. The existing SQL tests retain signup-hook, invitation, age/guardian, and moderator enforcement coverage. Successful authentication with a real Google account and a real two-device call still require participant acceptance testing; unit tests do not establish those outcomes.

## Passed

- `npm test`: 23 passing tests, zero failures. Policy and PostgreSQL integration tests cover eligibility, age isolation, matching idempotency, blocked pairs, room teardown gating, authorization/RLS, request transitions, guardian withdrawal, moderator expiry, age-group reverification, invitation signup rejection, and late media permission cleanup.
- `npm run typecheck`: TypeScript passes.
- `npm run build`: production Vinext/Workers build passes.
- `deno check --config supabase/functions/encore-maintenance/deno.json supabase/functions/encore-maintenance/index.ts`: independent maintenance function typecheck passes.
- Desktop Chromium browser: invitation modal, disabled unconfigured sign-in, song requests, musician accept/complete controls, local chat, navigation and room exit.
- Mobile Chromium at 390×844: navigation, modal dismissal, readable room controls and no horizontal overflow.
- Browser regressions: returning-member sign-in requires no invitation field; typing in a report retains focus; a delayed camera permission granted after leaving causes its returned track to be stopped.
- Desktop and mobile screenshots visually reviewed; illustrative photography loads locally.

The database tests run the actual SQL in embedded PostgreSQL. They do not establish real-world network concurrency behavior or vendor integration correctness.

## Review fixes

A separate read-only code reviewer identified active age-transition, late capture, and expired invitation issues. These were reproduced and fixed. Regression tests were observed failing before the corresponding fixes, then passing. Modal focus and device-setting handoff issues were also corrected.

## Decisions made during implementation

- Keep an explicitly labeled local tour usable before services exist. It never claims a real match or sends appreciation to an imaginary artist.
- The initial owner-private deployment used a separate maintenance design. After the owner authorized public hosting, the secret-protected site sweep endpoint and signed site webhook became the configured paths. The Edge Function is optional.
- Preserve follows when a moderator shift ends; remove access/connections when age/consent/restriction rules change.
- Use manual reviewed identity and guardian checks for the small beta, storing review references and outcomes rather than raw documents.
- Do not automatically purchase infrastructure, create provider accounts, issue licenses, invite community members, or claim operational reviews were completed.

## Remaining live acceptance checks

Supabase and LiveKit projects are configured, the organizer has previously signed in, and independent maintenance requests have succeeded. Custom email delivery is deferred. These live acceptance checks still remain:

- Google redirect and cross-browser sign-in checks when provider settings change; SMTP is not required for the current flow.
- Rehearse organizer MFA recovery and cross-browser sessions after relevant changes; production Supabase and organizer access are already configured.
- Actual signed LiveKit callback delivery and real-room token revocation. The watchdog is active and its HTTP requests have succeeded. An Edge Function is optional for the current public hosting mode.
- A real two-device call and physical microphone/instrument quality checks.
- Safari/iPhone and other physical-device permission/reconnect behavior.
- Ten simultaneous calls for thirty minutes, with network degradation and recovery.
- Staffed moderation, reviewed guardian procedures, authorized teen participation and the India privacy/music-rights launch review.

The software delivery and private preview are not a declaration that the operational teen beta is complete.

## Follow and end-screen regressions

The Follow label now derives from the account snapshot, including existing follows, successful changes, failed changes, and refreshed data. Performers retain their role after room closure and do not receive listener-only follow/appreciation controls. A local fixture reproducing both original failures was checked before the fixes; all eight follow/end-screen browser assertions then passed. See tests/browser/README.md.

The production builder reports a large media-library chunk; room/admin views are loaded lazily, so the media code is deferred from the homepage. Performance should be measured on the configured beta before wider rollout.

## Expanded verification pass

Eight additional isolated database tests cover broadening without relaxing language, stale queues, one active request and alternatives, chat membership and rate limits, organizer allowlisting plus MFA, account restrictions and teardown, chat/evidence retention, and closed-room access with idempotent appreciation. These pass with the original fifteen tests.

The tour also passed alternative suggestions, passing requests, applause deduplication, chat, Next navigation, invalid invitation feedback, and returning-member sign-in form checks. No email was sent by these checks. A 320px decorative overflow was reproduced and fixed; final deployed layout checks are recorded in the workspace BETA-TEST-STATUS.md.
