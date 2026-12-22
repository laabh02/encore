# Lobby repair plan

Goal: repair stale private-room controls and queue transitions, move chat/readiness to Settings, and investigate the reported failed resource without guessing its cause.

Architecture: keep existing Supabase matchmaking/private-room authorization and LiveKit lifecycle. Verify the complete signed-in Encore component with an isolated transport, plus existing real SQL database regressions. No production accounts or calls are created by fixtures.

- [x] Reproduce full-lobby polling and device transitions before fixing duplicate sibling keys.
- [x] Fix panel identity; route authoritative matched sessions from lobby/device; display the active queued role and intended partner.
- [x] Move ChatSettings and ReadinessChecklist into an accessible account Settings dialog, keeping Sound & motion available.
- [ ] Check private create/cancel/join, queue entry/match/cancel, settings and mobile layout; run database tests, types and build.
- [ ] Review the diff, publish the existing public site and verify live routes. Report any resource failure that cannot be reproduced separately.

Evidence: PrivateRooms and ChatSettings have identical sibling keys derived from profile.id. Production snapshot and queue-cancel requests return 200; no server exception explains the user's generic ERR_FAILED. A real match requires opposite roles, shared language and compatible cohort/preferences; never bypass those checks.

Validation ledger: the original full-lobby test failed after returning from device check because the private-room panel count was no longer one. The repaired version passes 14 interaction assertions. Signed-in lobby has no horizontal overflow at 320, 390, 768, 850, 900, 1024, 1100, 1280 and 1440 pixels. All 93 existing tests pass, including atomic/cohort/role matching and private-room lifecycle SQL tests; TypeScript passed. No provider keys or service configuration changed. The unavailable secret service credential prevents a production database inspection; public logs show successful snapshots and queue cancellation, not the response bodies or matchmaking candidates. The exact failed-resource URL remains unknown.
