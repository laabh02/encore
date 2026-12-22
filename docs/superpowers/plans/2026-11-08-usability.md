# Encore usability implementation plan

Goal: implement the non-song improvements from the 30-point review, without questions.
Architecture: extend the existing React/Vinext/Supabase application; preserve authorization, age cohorts, consent and media cleanup. Retain clay artwork, Fredoka/Nunito, cream/peach/sage palette.
Spec: user's 8 November instruction and numbered review in this chat.

Ruling: work in the existing clean checkout because the user requested no questions and this avoids a duplicated dependency tree.
Ruling: skip song-specific items 8, 17, 19, 20, 23 and original-song discovery changes in 25. Implement non-song appreciation and repertoire-independent discovery where appropriate.
Ruling: no fabricated community events, performers, measurements or attendance. Provide schedule discovery and recurring organizer tools; actual attendance remains operational.

Tasks:
- [x] Entry, role intent through OAuth, clearer promise, prominent tour, sound choice, selective motion and homepage rhythm (1–4, 25–28).
- [x] Guided device rehearsal, local-only playback, setup presets and measured input guidance (11–14).
- [x] Phone room hierarchy/dock, starters and expressive appreciation (15–16, 18, 21).
- [x] Lobby next steps, precise broadening, mood/beginner matching, schedule enhancements, follower return path (5–7, 9–10, 22).
- [x] Private share links (24), Hindi interface (29), privacy-preserving conversion measurement (30).
- [x] Run meaningful regression tests, type check, build and browser verification; document delivery and operational limitations.

Validation: matching must enforce preferences server-side rather than imply a client-only match. Local recordings must never upload and must release tracks/URLs. Shares must preserve eligibility and avoid exposing room codes to analytics. Hindi must cover the core journey rather than just toggle labels. Metrics must be opt-in and contain no personal content.

Delivery: implementation and local verification complete. Production database application and deployment remain pending authenticated Supabase administration; do not publish before migrations 008–010.
