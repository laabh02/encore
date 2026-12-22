# Private friend rooms

Private rooms use Encore's existing two-person performance format. A signed-in eligible member chooses their musician/listener role, checks devices and creates a code. A friend signs in and enters that code. Their role is the opposite of the creator's, and their device check happens before joining creates a live session.

Codes are 12 random hexadecimal characters, displayed in two groups of six. They expire after 15 minutes; the creator must keep Encore open. A creator can cancel a waiting code. A room is not listed or offered to public matching. Anyone with the code who meets the same age-group/access checks can take the second place, so share codes privately. This feature does not create multi-person group calls.

The server rechecks both accounts, age cohort, blocks, room/queue state, unresolved media cleanup and capacity at join time. Preview does not grant room membership or a media token. A redeemed/cancelled/expired code cannot admit another person; idempotent retries return the existing session only to its actual guest. Media connection, reporting, leaving and cleanup use the existing session lifecycle.

Raw private-code and attempt records are default-deny. Code guesses are rate limited for signed-in actors. Pending private hosts cannot enter the public queue. Private code expiry/host presence is maintained through snapshots; waiting lobbies do not create media rooms. New rooms require migration 007 after the existing migrations.
