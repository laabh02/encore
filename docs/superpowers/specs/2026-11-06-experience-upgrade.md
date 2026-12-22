# Encore experience upgrade

Implement all 20 improvements requested in the chat. Keep the existing Sites/Vinext/Workers host, Supabase/LiveKit services, Google sign-in, unique handles, browser-confirmed delivery receipts, RLS, invitation/eligibility/cohort rules, guardian requirements, moderation MFA and cleanup gating. No paid accounts, email/SMS, recordings, external messages or guessed operational approvals.

1. Actor-specific checklist of every unmet calling requirement, without granting access.
2–3. LiveKit connection-quality events; reconnection countdown showing a retry threshold, not a promised reconnect time; manual retry after the threshold without overlapping connections.
4–6. After 8 seconds, sending becomes Waiting for recipient. Preserve failed messages with retry and original event ID (idempotent); timestamps and explicit Sending/Waiting/Delivered/Failed marks. Never mark a save as delivery or a delivered item as read.
7–8. Validated browser persistence scoped to the signed-in account for language/genre/instrument preferences and microphone/music/echo/data-saver preferences. No tokens, messages or consent information in that store.
9–11. Explain capture before requesting it; detect unplugged/ended tracks and give explicit retry/change-device recovery. Data saver reduces video quality and may disable incoming video; never weakens audio/session safety or implicitly enables a device.
12–14. Up to 20 musician repertoire items; performer-controlled Open to requests enforced server-side; up to 10 browser-local favorite song presets.
15. Organizer-created scheduled community listening windows, displayed in local time with an explicit time-zone label. Actor-scoped same-cohort visibility and private RSVP; cancellations supported. A scheduled meetup does not reserve or bypass matching/capacity.
16. Queue wait range from actual recently connected same-cohort sessions, showing sample count; fewer than 3 samples shows Not enough recent matches. Never invent an estimate.
17. One private post-call feedback record per participating user/session with sound/connection ratings 1–5 and an optional 500-character note; only the submitter and MFA organizers access it.
18. M for mic and C for chat when not typing/in a dialog, with visible shortcut help. Never enable capture via shortcuts while typing.
19. Organizer-only health pane: actual database/cleanup/maintenance freshness, calls/queue failures and feedback aggregates; provider probes must have bounded waits and truthful unavailable/error labels.
20. Free-tier dashboard: actual database bytes and capacity; measured app connection-minute estimate clearly distinguished from provider billing; configurable allowance from the organizer's provider dashboard, 80%/100% warnings. Unknown provider bandwidth/billing values say Unavailable and link to the relevant dashboard. No paid upgrade or budget configuration interpreted as a provider quota change.

Existing users keep their data. New storage uses RPC authorization and default-deny RLS. Publish only after database tests, typecheck, production build, browser tests and a fresh review. Physical call quality and provider billing totals cannot be certified by local fixtures.
