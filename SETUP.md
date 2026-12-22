# Set up Encore's real beta

## Public signup update — 7 November 2026

Public Google signup now needs no invitation or organizer review. Apply migration 006_public_signup.sql after 005. New members declare their date of birth and India availability; the server stores only age group, access source and age-check expiry, not the date of birth. Ages 13–15, 16–17 and 18+ match separately. Public accounts do not require guardian approval or moderator presence. Existing restrictions, reports, blocks, organizer MFA, privacy/rights launch switches, capacity and cleanup checks remain. Legacy invitation/review instructions below apply only to that older flow.

Google Auth Platform must allow your intended audience: if the OAuth app remains in Testing, publish it to Production to let people beyond your Google test-user list sign in. This is a provider-console setting, separate from Encore invitations.

The local chat-word preference is enabled by default and can be changed in Chat settings or the room audio/settings dialog. It masks common English explicit words on that browser only, can miss variants and other languages, and does not censor live audio/video or guarantee appropriate content. It does not replace report/block controls.

## Current deployment — start here

The existing Supabase and LiveKit projects are configured, and Encore is published at https://encore-listening-room.poonamchand-varma.chatgpt.site. Use [DEPLOYMENT.md](./DEPLOYMENT.md) for routine releases. Do not recreate projects, rerun the initial schema, create another organizer account or replace existing authenticator factors for an ordinary deployment.

Sign-in uses Google. No SMTP or email magic-link setup is required for the current product. The configured public-site sweep and webhook routes below are the current maintenance path; the separate Edge Function is an alternative for a future private hosting mode.

## Google sign-in (current sign-in method)

Encore now uses Google sign-in rather than sending email magic links. In Supabase Authentication, enable the Google provider with the Web client ID and secret from Google Auth Platform. Use the exact callback URL shown by Supabase as Google's authorized redirect URI. Add the Encore origin as Google's authorized JavaScript origin and as the Supabase Site URL and allowed redirect URL.

For Google's Testing audience, add the intended testers as Google test users. A Google test-user entry does not replace an Encore invitation. Invite the exact Google account email. New members validate their invitation before Google sign-in, then claim it after returning; returning members choose the same Google email used for their existing account. Keep the Before User Created hook enabled, and retain all account eligibility and moderator MFA requirements.

No custom SMTP configuration is required for this Google sign-in path. Other Supabase email features would still require appropriate email delivery.

You need a Supabase project, a LiveKit Cloud project, and access to your Encore hosting settings. No paid purchases have been made. Check each provider's limits and costs before enabling services.

## 1. Supabase setup for a fresh project only

1. Create a dedicated project. Choose an appropriate region and review vendor data handling for the India beta.
2. Apply migrations `001_encore.sql`, `003_delivery_receipts.sql`, `004_unique_usernames.sql` and `005_experience.sql` in order. Apply production-only `002_watchdog.sql` after configuring its prerequisites in step 6. Migration 001 creates the application tables and access controls; later migrations supply receipt tracking, unique handles and experience tools. Existing production already has these changes.
3. Enable Google as described above and retain signup rate limits and the invitation hook. Email magic links and SMTP are not part of the current sign-in flow. Do not enable anonymous sign-ins.
4. Set the Site URL and allowed redirect URL to your exact Encore origin. Add localhost only for local development.
5. Enable TOTP MFA for moderators.
6. **Mandatory:** configure Auth → Hooks → Before User Created to call `public.encore_before_user_created`. This rejects uninvited accounts and teen signups without reviewed guardian approval, even if someone calls Supabase directly. Do not enable anonymous sign-ins.

The database's launch-readiness switches default to false. New invitees still need manual verification after signup; an invitation alone never authorizes a call.

## 2. Bootstrap the first moderator

Before switching the signup hook on, create your adult operator in the Supabase Auth dashboard. Copy the user's UUID; never make an ordinary user's self-editable metadata into an administrator flag.

After completing the operator's age/identity review, use the SQL editor to insert that UUID into `profiles`, `eligibility` and `moderators`:

```sql
-- Replace OPERATOR_UUID, display name and review reference with reviewed values.
insert into public.profiles(id, display_name)
values ('OPERATOR_UUID', 'Community organizer');
insert into public.eligibility(user_id, cohort, country, verified_until, review_reference)
values ('OPERATOR_UUID', '18+', 'IN', now() + interval '1 year', 'YOUR_REVIEW_REFERENCE');
insert into public.moderators(user_id) values ('OPERATOR_UUID');
```

Sign in to Encore with the Google account matching the operator's email. The account already exists, so no invitation claim is needed. Open **My room → Community desk**. Enroll an authenticator or verify an existing TOTP factor. Administrative actions require both an allowlist record and an `aal2` session.

## 3. Create LiveKit Cloud

1. Create a LiveKit Cloud project and copy its `wss://` URL, API key and API secret into secure settings.
2. Use Cloud rather than a self-hosted server: this implementation relies on Cloud token revocation.
3. No egress/recording service is configured. Do not enable recordings.
4. Keep the beta capped at ten concurrent rooms while completing validation.

## 4. Add application runtime secrets

Set the following in the Encore hosting runtime. For local development, use `.dev.vars` based on the supplied example.

| Setting | Value |
|---|---|
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Publishable/anonymous browser key; protected by RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only Supabase service key |
| `LIVEKIT_URL` | LiveKit Cloud `wss://` URL |
| `LIVEKIT_API_KEY` | LiveKit server API key |
| `LIVEKIT_API_SECRET` | Server-only LiveKit secret |
| `ENCORE_SWEEP_SECRET` | A unique random secret with at least 32 random bytes |

Never prefix server secrets with `NEXT_PUBLIC_` or put them into the hosting manifest. `/api/config` exposes only the Supabase URL and public key. Service configuration alone does not open eligibility gates.

## 5. Configure maintenance and signed callbacks

For the current public deployment, the watchdog uses `https://encore-listening-room.poonamchand-varma.chatgpt.site/api/internal/sweep`; LiveKit uses `https://encore-listening-room.poonamchand-varma.chatgpt.site/api/livekit/webhook`. Both are already configured. The sweep requires the matching bearer secret, and the webhook requires a valid LiveKit signature. Skip the alternative Edge Function instructions unless intentionally changing hosting mode.

### Alternative for private hosting

The owner-private website cannot accept ordinary server callbacks through its sign-in gate. Use the supplied Supabase Edge Function for LiveKit webhooks and scheduled cleanup instead.

Install and sign in to the Supabase CLI using its official setup instructions, link this project, then run from the Encore source directory:

```powershell
supabase functions deploy encore-maintenance --no-verify-jwt
```

`supabase/config.toml` disables Supabase JWT verification for this function because LiveKit uses its own signed Authorization header. The function is not unauthenticated: webhook requests require a valid LiveKit signature; maintenance requests require the exact sweep secret.

In Supabase Edge Function secret settings, add the same `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, and `ENCORE_SWEEP_SECRET`. Supabase provides its project URL and service-role environment automatically. If your deployment uses new secret-key names, map them explicitly to the names read by this function.

Function URL:

```text
https://YOUR-PROJECT.supabase.co/functions/v1/encore-maintenance
```

Configure LiveKit's webhook destination to that URL with `?action=webhook` appended. Enable participant/room events. The receiver verifies signatures and reconciles current room membership, so repeated or out-of-order callbacks do not replay stale state.

## 6. Enable the watchdog

1. Enable `pg_cron`, `pg_net`, and Vault in the Supabase project.
2. In Vault, add `encore_maintenance_url` with the Edge Function URL above, without the webhook query string.
3. Add `encore_sweep_secret` with the same random sweep secret used by both runtimes.
4. Run `supabase/migrations/002_watchdog.sql`.
5. Confirm `encore-watchdog` executes every ten seconds and HTTP maintenance requests succeed. For the existing public host, Vault's `encore_maintenance_url` is the site sweep URL in step 5, not the alternative Edge Function. Check **Community desk → Health & usage** for a recent successful heartbeat and pending/failed cleanup. An operator must monitor failures; do not launch with a failing watchdog.

The watchdog checks media presence independently of the user's page. It closes expired/unauthorized calls and retries incomplete shutdown jobs. New matching stays blocked for members of a room whose shutdown has not been confirmed.

## 7. Guardian-first teen onboarding

1. Invite the guardian as an adult using **Community desk → Invitations**.
2. The guardian signs in and claims their invitation. Staff review their adult identity and record a verification reference in **Access reviews**.
3. Use the reviewed external procedure to verify the guardian relationship and the young person's age. Do not upload IDs or record checks in Encore.
4. In **Guardian links**, link the verified guardian UUID to the teen's invitation email with the relationship-review reference.
5. The guardian opens **My room → Guardian controls** and actively grants approval. Staff cannot grant it on their behalf.
6. Issue a teen invitation for the reviewed age group and linked guardian. The teen can now create an account and claim it.
7. Complete the teen's **Access review**. Set `verified_until` to the earlier of their next age-group boundary or one year. Never use a guessed birthday or merely the invitation's declared cohort.
8. Before the next age boundary, arrange a fresh verification. Expiry pauses matching; changed cohorts remove previous-cohort follows and visibility.

## 8. Open the beta only after rehearsal

- Complete the privacy, rights and guardian-process reviews, then confirm them in **Launch readiness**.
- Verify two adult test accounts and run a real two-device call first.
- Rehearse guardian withdrawal, reporting, failed reconnects, and a moderator heartbeat timeout.
- Run an authorized teen session with verified consent and an on-duty moderator before calling the teen beta complete.
- Test ten simultaneous calls for 30 minutes on the configured infrastructure.
- Preserve the existing public hosting audience. Application invitations and eligibility still govern member access. If the owner intentionally changes hosting to private, grant participants hosting access as well; app invitations do not grant hosting access.
- Confirm the community organizer's contact route, recruitment calendar and incident coverage before issuing invitations.

Operational and music-rights reviews must be completed by people responsible for the service. No automated readiness setting proves that a review or license exists.

## Troubleshooting

- **Sign-in disabled:** one or more required runtime values are absent.
- **Invitation rejected:** check the email, seven-day expiry, code, signup hook and guardian approval.
- **Cannot match:** check age verification, date boundary, account status, readiness switches and moderator coverage for teens.
- **Previous room still closing:** check Edge Function logs, LiveKit credentials and unfinished `media_teardown` jobs. Do not clear jobs without confirming actual closure.
- **Calls end after about 25 seconds:** verify signed webhooks and the watchdog can see both actual LiveKit participants.
- **Moderator access denied:** check the allowlist and TOTP MFA, then refresh the sign-in session.
- **Google sign-in fails:** check Google's allowed audience/test users, Supabase provider settings, callback and redirect allowlists. Use the Google account matching the invitation or existing member email.

Primary references: [Supabase auth hook](https://supabase.com/docs/guides/auth/auth-hooks/before-user-created-hook), [Supabase access policies](https://supabase.com/docs/guides/database/postgres/row-level-security), [LiveKit token lifecycle](https://docs.livekit.io/frontends/reference/tokens-grants/).

## Public Encore deployment

Encore is now publicly reachable, with application invitation and eligibility gates retained. The production watchdog can call https://encore-listening-room.poonamchand-varma.chatgpt.site/api/internal/sweep directly. Store this exact address as encore_maintenance_url in Vault. Its Authorization bearer secret must match ENCORE_SWEEP_SECRET in the Sites runtime. LiveKit webhooks can use https://encore-listening-room.poonamchand-varma.chatgpt.site/api/livekit/webhook. A separate Edge Function is optional for this hosting mode. Never enable launch readiness before operational reviews.
