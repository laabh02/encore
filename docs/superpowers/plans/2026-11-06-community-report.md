# Community experience implementation report

Task 1 implementation for `2026-11-06-experience-upgrade.md`. Shared room, lobby, admin, profile types and CSS integration remain owned by the parent task. No remote migration, deployment, commit, push, paid service or provider quota change was performed here.

## Files

- `supabase/migrations/005_experience.sql`: additive columns, private tables, measured queue trigger, service-only instrumentation and outer RPC wrapper.
- `lib/experience-types.ts`: panel, snapshot and organizer data contracts.
- `components/community-extras.tsx`: independent panels.
- `tests/experience-database.test.ts`: actual isolated PostgreSQL behavior tests through PGlite, loading migrations 001, 003, 004 and 005.
- `app/api/encore/[action]/route.ts`: new action allowlist and bounded best-effort service-side matching attempt counters.
- `lib/room-performance.ts`: new independent data actions avoid synchronous global media teardown.
- `app/api/internal/sweep/route.ts`: service-only start/success/error heartbeat, including failure when room teardown jobs remain failed.

## Exact component exports

All callbacks must return a truthy successful response. Returning `null`, `undefined`, `false`, or throwing leaves the user's inputs available and displays an error; panels do not announce a successful save in that case.

```ts
type MusicToolsProps = {
 profile: Partial<MusicianSettings> & {id?: string};
 onSave: (settings: MusicianSettings) => Promise<unknown | null>;
 notify?: (text: string) => void;
};
export function MusicTools(props: MusicToolsProps);

type CommunityScheduleProps = {
 sessions: ScheduledSession[];
 onRsvp: (id: string, going: boolean) => Promise<unknown | null>;
};
export function CommunitySchedule(props: CommunityScheduleProps);

type SessionFeedbackProps = {
 sessionId: string;
 onSubmit: (input: FeedbackInput) => Promise<unknown | null>;
 onDone?: () => void;
};
export function SessionFeedback(props: SessionFeedbackProps);

type ExperienceAction = (
 action: string, payload?: Record<string, unknown>
) => Promise<unknown | null>;
type OrganizerHealthProps = {onAction: ExperienceAction};
export function OrganizerHealth(props: OrganizerHealthProps);
```

`OrganizerHealth` requests `admin_observability` itself at mount and on refresh/after successful writes, with an eight-second UI timeout. Give it a callback that returns the actual RPC result. Its read failures clear old readings and show unavailable. Schedule, private feedback aggregates and allowance controls are contained in this pane. It relies on the existing MFA-gated organizer mount; the database independently enforces organizer allowlisting plus `aal2` for every read and write.

Suggested mounts: `MusicTools` for signed-in profiles; `CommunitySchedule` with `snapshot.scheduled_sessions ?? []`; one `SessionFeedback` keyed by the ended session ID from `feedback_pending_sessions`; `OrganizerHealth` within the successfully loaded MFA community desk. Key panels by the signed-in account when changing accounts. Repertoire/open flags also arrive on the normal snapshot partner profile for owner integration.

Use existing styles plus `experience-panel`, `repertoire-row`, `schedule-list`, `schedule-record`, `organizer-health`, and `health-readings`. Panels use semantic sections/forms/fieldsets, native labels, alerts/status messages and existing dark room button/panel classes. The owner supplies final CSS and browser QA.

## Snapshot and profile extensions

`Profile` can intersect `Partial<MusicianSettings>`. Actual database values are always present after migration:

```ts
type RepertoireItem = {title: string; artist: string};
type MusicianSettings = {
 repertoire: RepertoireItem[]; // 0–20, title 1–120, artist 0–100 characters
 open_to_requests: boolean;  // default true preserves existing behavior
};
type ReadinessItem = {key: string; label: string; ready: boolean};
type WaitEstimate = {samples: number; lower_seconds: number; upper_seconds: number};
type ScheduledSession = {
 id: string; title: string; cohort: '13-15'|'16-17'|'18+';
 starts_at: string; ends_at: string; cancelled_at: string|null; going: boolean;
};
type FeedbackInput = {
 session_id: string; sound: number; connection: number; note: string;
};
type OwnFeedback = FeedbackInput & {created_at: string};
type ExperienceSnapshot = {
 readiness?: ReadinessItem[];
 wait_estimate?: WaitEstimate|null;
 scheduled_sessions?: ScheduledSession[];
 own_feedback_session_ids?: string[];
 own_feedback?: OwnFeedback[];
 feedback_pending_sessions?: {id: string; ended_at: string}[];
};
```

Readiness includes invitation/profile, valid age review, India access, restrictions, verified guardian approval for teens, privacy review, rights review, teen consent process, teen organizer coverage, previous-room cleanup, and capacity. These are explanatory facts and never grant access. The client still needs its local role/language/device requirements. Teen-only items are ready for verified adult cohorts. Pending feedback lists at most five ended calls from the last 30 days; previously submitted IDs and responses are private to the actor.

Scheduled windows require valid reviewed identity and the actor's current cohort for visibility/RSVP; they do not bypass launch, guardian, coverage, matching or capacity requirements. Cancelled windows remain visible until one day after their end. No RSVP identities, counts or other participants' intentions are exposed. Dates are ISO instants; UI explicitly names the browser's local time zone.

Wait samples are captured by a session INSERT trigger before queues are deleted. A sample contains both participants' actual queue dwell. Only trusted `connected_at` values from the existing signed-media flow admit it to estimates. The 24-hour, actor-cohort aggregate requires at least three sessions. While queued the range uses that role's dwell; outside a queue it uses the longer dwell per match. Lower/upper are the 25th/75th percentiles, rounded outward to seconds. These are historical observed ranges, not promises. Fewer than three eligible samples returns null.

## RPC contracts

All actions use the existing `encore_action(p_action, p_payload)` API. Unauthenticated callers are denied. Unknown/legacy actions delegate through `encore_action_usernames` → `encore_action_receipts` → `encore_action_core`; authenticated callers cannot invoke those inner wrappers directly.

| Action | Payload | Result |
|---|---|---|
| `musician_settings` | `{repertoire: RepertoireItem[], open_to_requests: boolean}` | `{saved:true}`; only the actor's profile changes |
| `schedule_rsvp` | `{schedule_id:string, going:boolean}` | `{saved:true}`; private actor RSVP, same current cohort and uncancelled/unended window |
| `admin_schedule` | `{title:string, cohort:string, starts_at:string, ends_at:string}` | `{saved:true,id:string}`; organizer + aal2; future start within one year, duration >0 and ≤8 hours |
| `admin_schedule_cancel` | `{schedule_id:string}` | `{saved:true}`; organizer + aal2 |
| `session_feedback` | `FeedbackInput` | `{saved:true}`; ended-call membership, ratings 1–5, note ≤500; first response wins, repeats are idempotent |
| `admin_observability` | `{}` | `OrganizerObservability` below; organizer + aal2 |
| `admin_budget_save` | `{database_bytes:number|string|null, connection_minutes:number|string|null}` | `{saved:true}`; positive known reference allowances, null/blank means unknown; organizer + aal2 |

`request_create` now locks the performer's profile and enforces `open_to_requests` before delegating to existing identity, membership, role, request-transition and receipt gates. Existing committed event retries remain idempotent even after the performer closes new requests. New events are rejected while closed.

Review follow-up: `messages.client_event_id` is a nullable unique UUID returned by the existing snapshot message JSON. The outer `chat` wrapper validates and places its payload event ID in a transaction-local setting immediately before delegation; a BEFORE INSERT trigger takes metadata only from that setting. The wrapper clears it after delegation. Existing receipt locks/deduplication remain authoritative. This gives two identical message bodies independent stable identities and lets retries of an earlier event find the original message. Legacy messages have null IDs; caller-supplied sender fields are ignored by the core, stale settings are overwritten/cleared, and authenticated users cannot directly mutate message metadata. Metadata follows existing message retention, with ordinary chat expiry and incident-evidence retention unchanged.

`OrganizerObservability` is exported with these groups:

- `database: {status:'ok',measured_at:string}`: reaching this response proves this database query succeeded. Failed reads do not return a fabricated healthy response.
- `maintenance: {last_attempt_at,last_success_at,status,last_error}`: nullable timestamps/error, status `start|ok|error|null`. UI treats a success older than two minutes as stale. Starting a run does not invent a successful completion.
- `cleanup: {pending,failed,oldest_pending_at}`: actual uncompleted jobs and their recorded errors.
- `activity: {active_sessions,queue_entries,stale_queue_entries,unconnected_ended_24h,queue_attempts_today,queue_failures_today,operation_recording_since}`. The `_today` counters are UTC-calendar-day app API RPC attempts, not a rolling 24-hour series or provider call-failure totals.
- `usage: {database_bytes,connection_minutes,period_start,capacity,database_allowance_bytes,connection_allowance_minutes,allowances_updated_at,provider_bandwidth_bytes:null,provider_billing_total:null}`. Storage is actual `pg_database_size`; capacity is the existing app room cap. Participant minutes sum two participants per trusted connected session, clipped to the current UTC month. They are explicitly app estimates, not provider invoices. Allowances default unknown. UI warns at 80%/100% of organizer-entered reference values and links provider dashboards.
- `feedback: {count,sound_average,connection_average,recent}`: actual stored aggregates and at most 20 recent private responses; empty averages are null. Recent rows include user ID, session ID, ratings, note and created time. Only verified organizers receive others' feedback.
- `scheduled_sessions: ScheduledSession[]`: organizer view across cohorts, including cancellations, without RSVP identities.

The new tables use RLS and revoke all anonymous/authenticated direct access. New writes are actor-scoped RPCs or service-only maintenance/operation functions. `encore_maintenance_heartbeat(p_status,p_error?)` and `encore_record_operation(p_action,p_success)` are granted only to the service role. HTTP sweep retains its existing secret check. Heartbeat and app attempt writes have two-second and 1.5-second abort bounds respectively; health UI does not introduce any external provider probes.

## Verification

Initial RED run: six new behavior tests failed against migrations 001/003/004, demonstrating absent readiness, musician settings, scheduling, feedback, estimates and organizer metrics. After implementation the targeted suite passed 8/8, including additional anonymous/direct-table denial and receipt retry coverage.

Final verification in the shared source tree:

- `node --experimental-strip-types --test tests/experience-database.test.ts`: 9/9 passed, exit 0 after the chat identity review fix. The added identity test was first observed failing on missing event IDs, then passed against the new trigger/wrapper behavior.
- `npm test`: 59/59 passed, 0 failures, exit 0 after the chat identity review fix; final run included the completed migration, service instrumentation, cross-cohort consent fixture, deterministic chat identity regression and all shared owner unit tests present at that point.
- `npm run typecheck`: passed, exit 0. An earlier run caught the owner's transient duplicate `session_id` in `session-room.tsx`; the owner corrected it and the final run is clean.
- Production build, browser QA and independent review remain the parent's combined-change gates.

## Limits and rulings

- No remote migration or publishing is part of this worker's ownership. Owner must complete the independent whole-change review, build, browser checks, migration and publish workflow.
- App operation counters are best effort: failed telemetry writes do not override access decisions. The pane labels this; failed authentication, network failures before the RPC, and provider failures outside this endpoint are not counted. UTC-today naming was chosen to match actual daily counters truthfully.
- App minute estimates do not include provider billing rounding, disconnected room lifetime, video bandwidth, provider fees or historical data absent from this database. Unknown provider metrics and allowances remain unavailable; no plan or quota changes are made.
- Physical audio quality, third-party billing totals and final browser rendering cannot be certified by isolated SQL tests. Parent owns responsive/media/browser verification.
