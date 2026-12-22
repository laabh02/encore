# Experience upgrade progress

Plan: docs/superpowers/plans/2026-11-06-experience-upgrade.md
Base: c1e3a567944337e7ca7d5c421fb7fedff51b943f
Task 1: complete — guarded database actions, private panels, actor-scoped data, instrumentation.
Task 2: complete — media recovery, preferences, receipt status, deterministic chat retry and shortcuts.
Task 3: review and validation complete; production build/publication in progress.
Defaults: browser-local preferences/favorites; organizer-controlled same-cohort meetup windows; local measured usage with explicitly unknown provider billing/egress. These preserve the user's zero-purchase requirement and avoid fabricated external telemetry.

Verification: 59/59 automated tests passed, including 9 isolated PostgreSQL experience tests; TypeScript passed. Fresh independent review resolved RSVP contract, reconnect retry bypass, muted camera capture, retained-camera quality, request/applause waiting timers and identical-body chat association. Browser fixtures verified failed-chat retry, separate identical messages, recipient-only delivered marks, eight-second waiting status, timestamps, clean partner leave, favorite persistence, data saver, keyboard/editor behavior, no permission request on mount, missing-microphone recovery, listener devices-off continuation, repertoire save, private RSVP and failed feedback preservation. New panels fit 390px without horizontal overflow. Physical microphones, live network degradation and provider billing totals are not certified by isolated fixtures.

Coverage: 1 readiness checklist; 2 LiveKit quality events; 3 automatic reconnect/manual retry threshold; 4 eight-second receipt waiting; 5 stable event-ID chat retry; 6 timestamps and delivery marks; 7 account-scoped music preferences; 8 saved microphone; 9 ended/unplugged-device recovery; 10 audio-first data saver with explicit lower-quality camera enable; 11 contextual permission explanation and listener alternative; 12 repertoire; 13 server-enforced request switch; 14 browser favorites; 15 same-cohort private listening-window RSVPs; 16 measured connected-match range with minimum sample count; 17 private ended-call feedback; 18 M/C shortcuts with editor/dialog guards; 19 MFA organizer health; 20 actual storage/estimated participant minutes with allowance thresholds and unknown-provider labels.

The additive migration was applied successfully to the existing Supabase project on 2026-11-06. Existing audience and operational access checks are preserved. No paid service or plan changes.
