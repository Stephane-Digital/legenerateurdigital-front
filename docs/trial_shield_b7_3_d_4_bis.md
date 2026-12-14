# D.4 BIS — Offline candidate
Frontend parent f9a47fe (D.3); backend contract 3b5450f (D.4). Both are detached candidates, not deployed. No production files or backend branches changed. Exact GET allowlist for /coach/memory-v4, /coach/conversation/archive and /coach/conversation/archive/before/{canonical positive int64}. Existing operator gate, encrypted cookie, marker, fixed TEST host and origin guards unchanged. Validate response owner and schema both server and browser. No profile writes, chat, generation, archive deletion, or recovery. New /dashboard/business-memory page and desktop/mobile sidebar links. Displays saved V4 data as plain text, distinguishes recent profile window from archive. Search is case/accent insensitive over loaded messages only; no search terms sent to server; explicit continuation of 15 records, max 300 retained in this view before moving to older tranche; all further pages remain reachable. Not full archive search or semantic search. No browser persistent storage for contents; abort pending requests and purge on hidden/pagehide or session change; refresh on return. No claim of historical backfill or live persistence. 25 pure-function checks executed in JS isolate on the function definitions serialized into alex-memory-core.mjs; fetched GitHub blob matched exactly. Node.js 22.16.0 executed all three offline test suites: 55/55 passed, 0 failed, 0 skipped (29 existing D.3 checks plus 26 D.4 BIS checks). Full Next build, actual browser desktop/mobile, PostgreSQL D.4 scenario, archive population and live activation pending. Do not merge TEST middleware into production. No new secrets. No branch updates or deployment.

## Browser certification checklist (pending)
- Confirm D.4 backend schema installation and read-only routes in isolated CI before enabling any hosted feature.
- Verify operator gate, expired marker, wrong owner response, direct URL and rejected methods.
- Open A, load more, filter by author and accented words; switch to B while request pending. No A response or text may appear in B.
- Compare archive IDs, exclusive cursor, last page and continuation beyond 300; test long messages and mobile widths 320/375/430px.
- Test hidden tab, back-forward cache, session expiry, failed Render request and retry. No persistent history or search keywords in local/session storage.
- Check expired trial and reactivation against quota status, memory and archive hashes; reading must not consume quotas or write profile.
- Confirm archive is not falsely labelled complete if backfill or live producer is absent.

## Exact tested Git blobs
- app/lib/preprod-bridge/alex-memory-core.mjs: 7608f8406a881348232e29d5faa07bbdaa3802b7
- app/lib/preprod-bridge/security.mjs: 11ec94a9fbbdc87afa71cf6dfc77681b0813448d
- app/lib/preprod-bridge/session-core.mjs: 4444d631504ce6b45413635d180a2cc897ef6884
- tests/preprod-alex-memory.test.mjs: eba1ba9cd4939314dac04fd9b02397489c94fa91
- tests/preprod-bridge.test.mjs: d84bc5d465c64aaab59e89addeab4df38953f294
- tests/preprod-session.test.mjs: 5030e47b1b5d8aa5fd3ee5bd676b396deceae43c
Command: node --test tests/preprod-bridge.test.mjs tests/preprod-session.test.mjs tests/preprod-alex-memory.test.mjs. These are unit-level checks, including the actual route allowlist and encrypted session functions; no HTTP integration or browser rendering claimed.
