# Isolated room regression checks

## Complete signed-in lobby regression

Run `node node_modules/vite/bin/vite.js --config tests/browser/lobby.vite.config.ts`, then execute `lobby.check.js` with a Playwright Page. It renders the real Encore and StudioProvider with an isolated authenticated transport at http://127.0.0.1:4175/lobby.html. No accounts, real calls, credentials or production writes are involved. The fixture's session token request deliberately fails before contacting any media service.

The check reproduces the original duplicate sibling-key failure by opening and returning from device check, and covers repeated refreshes, private create/cancel/join, Settings placement and mobile access, queue role/entry/cancel, and matched snapshots arriving in lobby or device check. The original code failed the single-private-panel assertion after returning from devices. These interactions test complete component composition rather than only the standalone private-room widget.

## Clay studio browser checks

`music-toast.check.js` runs against the isolated signed-in lobby on port 4175. It checks the five owner songs and lv credits, actual audio decoding/playback, shuffled next/previous history, automatic advancement, pause preservation, shared volume, keyboard focus, 320–768px layouts and synchronous call suppression. Track-end events are simulated so the check does not wait through full songs. The original single-track loop assertion was updated because the owner chose a shuffled five-track playlist with a random first song.

With the real local app running at http://localhost:5173, run `studio.check.js` and `studio-comfort.check.js` as async functions receiving a Playwright Page. Use an isolated, signed-out browser context. These cover the entry transition, focus, persistent settings, one-time reveals, distinct artwork, real audio playback and blocked-autoplay recovery, call/tour muting, reduced motion, 320–1440px layouts, modal shortcut suppression, and sign-in navigation. The second script uses the chat shortcut to avoid requesting hardware permissions. They do not sign in, create an account, or contact another participant.

`typing.check.js` uses http://127.0.0.1:5173 and captures unhandled page errors during fresh hydration. It also checks progressive letter visibility, reserved text layout, the owner's actual looping keyboard recording, stopping on completion/call entry, once-only playback and reduced motion.


The room fixture also has Slow actions (1.2-second artificial delay), Fail room actions, and Simulate partner leave controls. Test chat pending feedback with one final saved bubble, duplicate-submit blocking, a draft typed while sending, failed sends, request pending/rollback/accept/complete, applause pending, immediate local exit, and closure retry. Back to my room remains disabled while closure is unconfirmed. The Musician scenario starts with a fictitious pending request for transition checks. All transport remains local.

For interrupted authenticator setup, run `node node_modules/vite/bin/vite.js --config tests/browser/mfa.vite.config.ts` and open http://127.0.0.1:4176/mfa.html. This renders the real CommunityAdmin against a local fixture transport. Verify that the pending setup accepts code entry without enrollment, Restart unfinished setup replaces just that pending factor and shows a new illustrative QR, and repeated setup clicks keep the QR. The fixture never verifies real credentials or changes account factors.

Start from the Encore source directory:

    node node_modules/vite/bin/vite.js --config tests/browser/vite.config.ts

The fixture serves only on http://127.0.0.1:4174/. Open that address in a browser, or navigate a Playwright runner there and execute follow.check.js as an async function receiving its Page argument. No new browser dependency is required for the app itself.

The fixture renders the real SessionRoom component. Its API boundary is replaced by local test transport; it does not create users, grant verification, send email, or join real calls. Its profiles and room identifiers are deliberately fictitious. The separate Vite configuration and test HTML are not app routes and are not included in the production entrypoint.

Before the fix, leaving as an existing follower showed Follow this musician despite one saved follow. Leaving as a performer also incorrectly showed listener appreciation/follow buttons. Both failures were observed in the rendered component before editing production code.

Run these scenarios:

1. Existing follower: leave the fixture room, confirm Following, unfollow and follow again, and check the saved count changes.
2. Fail follow request: failed mutations retain Following and display an error.
3. Refresh without followed musician: the visible label updates from refreshed account data.
4. New listener: the end screen starts unfollowed.
5. Musician: leaving retains performer identity; listener-only controls are absent.

The database tests separately execute actual SQL in embedded PostgreSQL. These fixtures are not evidence of a real LiveKit call or production email delivery.
