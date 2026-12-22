# Encore clay studio implementation plan

> Execute inline, keeping the existing authentication, eligibility, matching, private rooms and live media behavior.

**Goal:** Implement the agreed clay website in the browser, including the game-style opening, camera-style entrance, interactive instruments, musical reveals and the owner's looping lo-fi track.

**Architecture:** A client StudioProvider in the root layout owns audio, comfort settings and call muting. A focused homepage component owns the entry-to-home transition and scroll sections. Existing Encore application screens retain their actions and receive a shared light clay stylesheet.

**Spec:** outputs/encore-design-brief.md and outputs/design-assets-v2/README.md in the parent workspace; user's later changes require a unified background and removal of white panels.

**Constraints:** Use Fredoka and Nunito; warm cream base, peach and sage accents, cocoa text. Distinct images for discovery. Keep shadows inside their intended space; avoid clipped text. No deployment is included. Browser autoplay restrictions require a visible sound control and a Start gesture fallback. No decorative audio during real calls or tour performances. Reduced motion remains available.

**Execution ruling:** The user explicitly requested implementation after the design discussion. Work proceeds without another design approval. Existing checkout was clean; use feature branch codex/clay-studio to preserve main. No duplicate checkout or dependency installation is required.

## Tasks

- [x] Add focused tests for settings sanitization, persisted mute choices, call/visibility audio suppression, and browser interaction behavior.
- [x] Implement sound controller with one reusable audio element, autoplay rejection handling, safe call suspension, independent effects, local settings and a keyboard-accessible Settings dialog.
- [x] Integrate optimized clay images and the user-supplied music; retain transparent asset edges. Add instrument sounds and a floating-note/squish response.
- [x] Build Start/Settings entrance, camera-style transition, front-facing hero, clay connection story, distinct discovery shelf, room invitation and community sections. Add one-time pop reveals and soft sound clusters.
- [x] Apply consistent cream backgrounds, type, tactile controls and readable layouts across existing screens, including sign-in and the call room. Keep phone controls reachable.
- [x] Run type checking, existing tests and production build. Check real browser desktop, phone, reduced motion, settings persistence, blocked autoplay, instrument clicks, one-time reveals, login navigation, tour audio suppression and console/network errors.

## Review focus

- Stored settings can be corrupt or disabled by the browser; use safe defaults without blocking the page.
- Audio playback may reject or resolve after a call starts; pause synchronously and reject late play completion.
- A returning user, direct login or tour URL must not get trapped behind the opening menu.
- Keyboard and touch visitors need real buttons, focus management and reachable settings.
- Small screens must not crop headings, call controls, object shadows or forms.

## Validation and handoff

88 unit/database tests passed (0 failed), including six new studio tests. Type checking and the final production build passed. The two browser scripts passed 23 and 18 checks respectively (41 total). Browser coverage includes 320/390/768/1024/1440px entry layouts, actual looping audio, blocked autoplay, sound preferences, room/tour suspension, post-call pause, reduced motion, settings focus, modal keyboard shortcut suppression, phone controls, cream inputs, distinct artwork and login navigation. Console check: zero errors or warnings. The existing large-media-bundle build warning remains. Real participant calls and physical-device listening were not performed.

One independent review finding was fixed: the new persistent native settings dialog now exposes role=dialog only while open, matching the existing room shortcut guard without blocking shortcuts after close. Both open and closed behavior passed browser checks.

The camera move uses CSS perspective/framing and a crossfade between two room views, not a free-moving 3D model. Changes remain on codex/clay-studio for review. No source push, merge or publication occurred. The local preview is retained for the user to review.
