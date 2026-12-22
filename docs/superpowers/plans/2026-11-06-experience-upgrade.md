# Encore Experience Upgrade Implementation Plan

> **For agentic workers:** Use superpowers:subagent-driven-development or superpowers:executing-plans to execute the assigned tasks and request a separate final review.

**Goal:** Deliver all 20 requested improvements without paid services or weaker access controls.
**Architecture:** One additive Supabase migration extends the authorized RPC chain for community tools, readiness/queue estimates and observability. Existing room components receive client improvements and shared, validated browser preferences. Standalone panels keep community features separate from media lifetime.
**Tech Stack:** Existing React/Vinext, TypeScript, Supabase Postgres/PGlite, LiveKit JS SDK.
**Spec:** docs/superpowers/specs/2026-11-06-experience-upgrade.md

## Global constraints
Preserve actor/cohort authorization, guardian consent, MFA and cleanup gates. No paid provisioning, invented estimates, fake delivery/read receipts, new public profiles, email or recordings. Migrations must be additive and locally tested before remote apply. Only the owning agent syncs/publishes source.

## Task 1: Community data and independent panels (agent)
Files: new supabase/migrations/005_experience.sql, lib/experience-types.ts, components/community-extras.tsx, tests/experience-database.test.ts; existing app/api/encore/[action]/route.ts, lib/room-performance.ts, app/api/internal/sweep/route.ts.
Interfaces: readiness: {key,label,ready}[]; wait_estimate: {samples,lower_seconds,upper_seconds}|null; scheduled_sessions array; own_feedback_session_ids string[] as optional snapshot extensions. Profile fields repertoire: {title,artist}[], open_to_requests:boolean. Export MusicTools, CommunitySchedule, OrganizerHealth, SessionFeedback with typed props documented in implementation report.
RPCs: musician_settings, schedule_rsvp, admin_schedule, admin_schedule_cancel, session_feedback, admin_observability, admin_budget_save. All writes authenticated and actor scoped. Admin actions require existing allowlisting and aal2. Scheduled windows only same cohort; feedback requires ended-session membership; open-to-requests checked inside request_create. A session INSERT trigger records real queue dwell seconds before queues are deleted. Only aggregate estimates for >=3 connected same-cohort samples in 24h. Maintenance freshness recording service-role only. Usage/health pane labels local estimates and unknown provider values honestly.
- [ ] Write and run failing SQL tests for unauthorized actions, cross-cohort scheduling, feedback membership, request-toggle enforcement, measured/insufficient queue samples and aggregate metrics.
- [ ] Implement migration/RPCs and standalone panels; no edits to room/lobby/admin shared components or lib/types.ts.
- [ ] Run targeted PGlite tests and TypeScript; report exact exported panel props and schema contracts to the owner.

## Task 2: Media, device and messaging UX (owner)
Files: components/session-room.tsx, lib/room-experience.ts, lib/preferences.ts, tests/room-experience.test.ts, tests/preferences.test.ts, components/encore.tsx, lib/types.ts; supplemental CSS file imported from app/globals.css.
- [ ] Add tested persistence validation/account separation, pending-age/delivery labels and timestamp helpers.
- [ ] Integrate connection quality, bounded reconnect retries, capture explanation, device loss handling, data saver, keyboard shortcuts, chat retries with stable receipt IDs and favorite requests.
- [ ] Integrate readiness, remembered preferences/microphone, repertoire/open switch, schedules, feedback and truthful wait ranges using Task 1 contracts.
- [ ] Browser-test delayed acknowledgements, failed-save retry, keyboard exclusion in inputs/dialogs, device loss, preferences reload, request controls and responsive panels.

## Task 3: Organizer and final integration (owner)
Files: components/community-admin.tsx, components/encore.tsx, lib/types.ts, tests/browser fixtures, VALIDATION.md.
- [ ] Mount OrganizerHealth in MFA-gated Community desk and exercise schedules, metrics, budget controls and feedback aggregates using real RPC data.
- [ ] Run all database/unit tests, typecheck and build, create a review package from the combined diff, dispatch a separate reviewer under requesting-code-review and fix actionable findings.
- [ ] Check actual project identity; apply tested migration, verify grants/rows without changing user reviews or creating participants.
- [ ] Package via Sites helper, publish same public Site, verify visible features and report remaining real-device/provider verification limits.

## Review focus
Out-of-order receipt acknowledgements; disconnected recipient retries without duplicate messages; unplugged/default mic fallback and late permission resolution; same-cohort-only aggregate/event visibility; database failures/unknown provider quotas never shown as healthy or zero.

## Shared-interface scan
Task 1→2: additive optional snapshot/profile fields and documented panel props; owner alone edits shared types and room/lobby.
Task 1→3: new admin RPC and independent pane; owner alone edits existing admin component.
Task 2→3: media and persistence changes integrated before review; tests/fixtures share documented optional fields.
