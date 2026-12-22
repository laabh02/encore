# Encore community operations

## Public signup update — 7 November 2026

Public Google signup now needs no invitation or organizer review. Apply migration 006_public_signup.sql after 005. New members declare their date of birth and India availability; the server stores only age group, access source and age-check expiry, not the date of birth. Ages 13–15, 16–17 and 18+ match separately. Public accounts do not require guardian approval or moderator presence. Existing restrictions, reports, blocks, organizer MFA, privacy/rights launch switches, capacity and cleanup checks remain. Legacy invitation/review instructions below apply only to that older flow.

Google Auth Platform must allow your intended audience: if the OAuth app remains in Testing, publish it to Production to let people beyond your Google test-user list sign in. This is a provider-console setting, separate from Encore invitations.

The local chat-word preference is enabled by default and can be changed in Chat settings or the room audio/settings dialog. It masks common English explicit words on that browser only, can miss variants and other languages, and does not censor live audio/video or guarantee appropriate content. It does not replace report/block controls.

## Before the first invitation

Assign a named community owner and an incident responder. Publish an organizer contact route through recruitment communications. Recruit the initial fifty users through trusted music communities; schedule sessions so both roles and each age cohort have people available.

Complete the applicable India privacy, child/guardian verification, consent, retention, vendor, and music-rights reviews. Confirm current commencement dates and the actual service model with the responsible advisers. Do not treat this document or a readiness switch as a legal determination.

Cover requests remain subject to clearance. Use original or expressly authorized works for rehearsals. A one-to-one call or lack of recording does not automatically establish a music-license exemption. No rights-holder communications have been sent and no licenses purchased.

## Moderator shift

1. Sign in with TOTP and open the Community desk.
2. Check open cases and outstanding room shutdown failures.
3. Start the shift only when ready to respond. Keep the desk visible; it sends a presence heartbeat every ten seconds while visible.
4. Coverage expires after 45 seconds without a current heartbeat. Teen queues close and active teen calls end through page checks and the independent watchdog.
5. End the shift before leaving. Another operator must start coverage if sessions are continuing.

Moderators cannot invisibly join or record a private room. They review reports and retained text, restrict accounts, and terminate sessions. A report does not prove a violation; record the review outcome and restrict access where justified. The initial implementation provides no automated video-content monitoring or guaranteed incident-detection coverage.

## A report arrives

- The reporting pair is disconnected and blocked from matching again.
- Review the case, relevant session information and report-linked chat through the authorized community process.
- If urgent, pause the reported account and ensure the room is closed. Keep the reporter's personal information confidential.
- Escalate immediate threats or suspected serious harm to the designated incident owner, following the approved local emergency and reporting procedure.
- Preserve only necessary evidence; never ask participants to upload illegal material or start recording a call.
- Mark a report reviewed only after a recorded decision and follow-up. Do not promise the platform can recover audio/video it never recorded.

## Guardian withdrawal and age boundaries

Guardians can withdraw from their own linked controls. Withdrawal changes eligibility immediately, ends active sessions, and removes prior follows that are no longer allowed. Staff should check media teardown completion. Teen access must not resume until the verified guardian grants valid approval and eligibility is current.

Every manual age review must set the next recheck to the earlier of the next 16th/18th birthday boundary or one year. The app stores this date and an age group, not a public exact birth date. Do not move a person to an adult group just to shorten a queue.

## Retention and deletion

Ordinary chat is removed after 24 hours. Report-linked messages are retained for up to 180 days; closed reports are removed after 180 days. Unresolved cases require operator review and must not be retained indefinitely without a documented reason. Review this schedule before launch and change the migration if applicable requirements demand it. No session recordings or ID images are stored by Encore.

Deletion requests immediately pause the account and end active sessions. The operator must process erasure within the published timeframe. The software records a request; it does not falsely tell users all data has already been erased. Identify report/consent records requiring lawful retention, export only necessary restricted records, remove or pseudonymize personal profile/chat/relationship data, and then resolve foreign-key dependencies before deleting the Supabase Auth account. Record completion in `deletion_requests`. Do not run a blanket cascade over retained incident evidence.

## Daily service checks

- Watchdog jobs succeed every ten seconds; signed webhook delivery succeeds.
- `media_teardown` has no unresolved jobs, or incidents are actively being handled. Never mark a job complete merely to permit a rematch.
- No browser-exposed service-role or LiveKit secret keys.
- Queue capacity remains ten concurrent calls during the initial beta.
- Track aggregate queue wait, connection failures, completed sessions and appreciation counts. Do not introduce advertising trackers or behavioral profiles for teenagers.
- Confirm a reachable organizer contact and scheduled staffed windows before recruiting more participants.

## Emergency pause

Turn off readiness in the Community desk and stop issuing invitations. The next sweep closes active sessions and clears ineligible queues. Restrict specific accounts where appropriate. Check actual LiveKit rooms and confirm revocation before resolving the incident. Restart only after the service owner documents the fix and repeats affected acceptance checks.
