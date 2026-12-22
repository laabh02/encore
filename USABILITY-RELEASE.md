# Encore usability release — 8 November 2026

Implemented the non-song scope from the 30-point review. Retained existing clay artwork, colors, account and age boundaries, real-room authorization, reports/blocks, and media teardown.

| Review items | Delivered |
|---|---|
| 1–4 | Direct Perform/Listen entry, concrete promise, first-screen tour, validated role/discovery intent across sign-in |
| 5–7 | Existing schedule discovery plus calendar exports and bounded weekly organizer recurrence; queue alternatives; exact broadening explanation |
| 9–10 | Separate emotional mood and role-specific beginner comfort, enforced by migration 008 |
| 11–14 | Guided rehearsal, six-second local replay, setup presets, measured RMS/peak guidance, unsupported-browser recovery |
| 15–16,18,21 | Compact fixed phone controls, performance-first layout, editable conversation/appreciation drafts; no automatic sending |
| 22 | Performer opt-in windows visible only to eligible same-cohort followers, with cancellation, bounds and no reserved calls |
| 24 | Fragment-based private share links and native share/copy, eligibility preserved |
| 25–28 | Correct Piano and Acoustic preferences, homepage rhythm, selective heading animation, explicit sound/quiet entry |
| 29 | Hindi core journey, homepage, signup, device help, room controls, profile/help/privacy, private sharing and scheduling; user content remains as written |
| 30 | Optional local counts plus separately opted-in account-scoped shared stages, daily deduplication, 30-day retention, clear controls and organizer-only aggregate panel |

Skipped per instruction: song-length matching (8), song performance status (17), repertoire requests (19), one-more-song (20), song memories (23), and Originals discovery remapping in (25). Existing song features remain available.

Verification: full automated suite, TypeScript, production build; independent review. Browser checks at 320/390/768/1280px, entry intent, Hindi signup, private-link flow, editable chips, fixed controls, synthetic six-second playback and cleanup, unsupported recording fallback, quiet entry and storage-disabled entry. Real physical microphones, Safari/iPhone and actual community attendance are not certified by these checks.

## Activation

Apply additive migrations 008_usability.sql, 009_listening_windows.sql, 010_journey.sql in order to the existing Supabase project before deploying this source. The combined transaction is in the workspace outputs/encore-usability-migrations.sql. Local database tests execute all migrations against isolated PostgreSQL; they do not apply production SQL.

Production activation is pending because no authenticated Supabase management/database-console session is available. Current runtime service credentials are not a database migration credential. Do not expose them or add an arbitrary SQL endpoint. Keep the existing live site until migration application is verified, then deploy this saved version with the existing public audience.

No performers, community events, attendance, messages, paid services, quotas, or operational approvals were fabricated or purchased. Organizers choose real listening dates and invite participants separately.
