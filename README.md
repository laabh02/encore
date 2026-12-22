# Encore

A little less scrolling. A little more listening.

Encore introduces one musician to one listener for private live performances, song requests, and appreciation. This is the source for an international, open-signup community with separate 13–15, 16–17, and adult groups.

## International release status

International signup and matching are implemented in source. Apply migrations 008–011 before deploying the new saved release. The existing live site remains on its earlier schema until authenticated database administration is available. Country is chosen explicitly, not inferred from location; country and age-check time zone are not shown to matches. Music-language matching works across countries; interface translations remain English and Hindi. Listening windows use the viewer’s local time zone.

## Current delivery

- Responsive home page, style discovery, onboarding, profiles, device preview, queue, and listening room.
- An explicitly labeled interactive tour with local chat/request controls and an original synthesized audio sample. No fake musicians, live counts, matching, or network connections.
- Supabase migrations and authenticated server actions for invitations, eligibility, guardian consent, matching, requests, messages, appreciation, follows, reports, and moderation.
- LiveKit Cloud integration, short-lived room tokens, signed callbacks, and a persistent room shutdown queue.
- Moderator MFA, age recheck expiry, access restrictions and independent maintenance. Legacy reviewed guardian records remain; new public members do not require guardian or on-duty approval.
- Optional local chat word masking, on by default, with clear limits: common English terms only, not live audio/video.
- Database tests run on actual embedded PostgreSQL through PGlite, plus policy tests.

**Production is configured and published:** https://encore-listening-room.poonamchand-varma.chatgpt.site. Google sign-in, Supabase, LiveKit and the independent watchdog use the existing projects. New Google members can join without invitations or manual review after declaring an age of 13+, country/region and age-check time zone. Age groups remain separate; age is self-declared, not verified by Google. Restrictions, reporting, capacity and cleanup checks remain. The deployed software is not evidence that every physical-device or operational acceptance check is complete.

See [DEPLOYMENT.md](./DEPLOYMENT.md) for release, smoke-test and rollback instructions, [SETUP.md](./SETUP.md) for service configuration and [OPERATIONS.md](./OPERATIONS.md) for community launch and incident procedures. See [VALIDATION.md](./VALIDATION.md) for verification evidence and remaining checks.

## Local development

Requires Node 22.13+ (tested with Node 24).

```powershell
npm ci
npm run dev
```

Open the URL printed by the development server. The website and tour work without environment secrets. The camera and microphone preview requires localhost or HTTPS and browser permission.

```powershell
npm test
npm run typecheck
npm run build
npm run verify
```

`npm run verify` runs the tests, type check and production build in order, stopping on failure. It does not publish. Copy `.dev.vars.example` to `.dev.vars` for local service development only. Keep `.dev.vars` out of Git. Production values belong in the hosting runtime's secret settings, never in browser code or chat.

## Structure

- `app/`: page, metadata, styling, authenticated API routes.
- `components/encore.tsx`: homepage, onboarding, lobby, profile and guardian interfaces.
- `components/session-room.tsx`: local sound check, real media room, tour, requests and chat.
- `components/community-admin.tsx`: two-factor community desk, invitations, reviews and reports.
- `lib/`: client, shared types, policy and server/media integrations.
- `supabase/migrations/`: reviewed database operations and production watchdog.
- `supabase/functions/encore-maintenance/`: signed callback and secret-protected watchdog endpoint, reachable independently of the private website.
- `tests/`: policy and PostgreSQL integration tests.

## Design and assets

Warm cream surfaces, peach and sage clay details, Fredoka headings and Nunito body text. Fonts are self-hosted; their OFL license files are included in public/fonts. The game-style opening transitions from an angled clay studio to the front-facing homepage; it uses image framing and CSS perspective rather than a full 3D model. Returning visitors skip the opening for the current browser session.

The studio scenes and three distinct discovery illustrations are generated artwork, served as optimized WebP files. The smiling headphone plants are editable SVG illustrations. Existing tour photography remains illustrative and does not depict available members.

The owner supplied the looping lo-fi track. Guitar and piano use attributed instrument samples; drum sounds are generated locally. The owner’s creamy keyboard recording loops only while scroll-triggered headings reveal letter by letter and stops when the text is complete. See public/audio/CREDITS.md. Browsers may require Start or a sound-control tap before audio plays. Background music and decorative effects pause for live rooms and the tour; leaving a room does not automatically restart the music. Settings persist locally and reduced motion follows the system or the user's comfort setting.

## Beta boundaries

Free beta; no payments, advertisements, recordings, public feed, group rooms, direct messages, social-link fields, or synchronized jamming. Public discovery cards are music themes, not profiles. Match profiles and follows are restricted to verified age cohorts. Musicians may decline any request. Reports end and block the pair.

The code does not replace age verification staff, guardian relationship checks, a moderator, music-rights clearance, or a review of applicable India privacy requirements. Never turn the readiness switches on merely to bypass setup.

## Original audio asset

The original Encore WAV is stored as six lossless binary parts under `assets/encore-lofi/` to accommodate the upload connection. Run `npm run restore:audio` to reconstruct it; the Vite configuration also restores it automatically before dev/build. The restoration checks SHA-256 to ensure exact original bytes. The reconstructed WAV is ignored by Git.
