# Private Track inventory bounded read — candidate

This candidate addresses collection reads on the current main base
`5771c83a17714cc9f5e6e8fd1bc43968c610b1bb`. The current deployed checkpoint
is separate from this change. The existing Build126 C7a draft remains
independent; no runtime build number is allocated by this draft.

## Contract

- The canonical Studio Track collection starts with credentialed
  `GET /api/studio/tracks?view=inventory`.
- Serial groups of at most four exact canonical slugs are requested through
  `view=page`; the response must echo them in order and return each exactly
  once, with no skipped canonical manifests.
- The worker supplies per-track full asset and quality summaries, including
  lyrics status. Studio computes the same collection totals and restores
  global fallback sequence and Feature 11 display order.
- A final inventory must return the identical ordered slug list and revision
  (the worker's SHA-256 identity). A changed inventory invalidates the logical
  read; explicit private reread is safe, but the client never accepts a
  partial collection.
- Legacy compatibility accepts the original unpaginated response when
  `view=inventory` is ignored, only if it is successful and its total matches
  its unique returned Track IDs. A failed page never triggers a full legacy
  query. Public fallback retains its existing read-only provenance.
- Legacy track summaries, canonical Albums, album totals and catalog projection
  identity remain inherited from the verified inventory.
- Track-specific endpoints, credentials, origin restrictions, bounded transient
  GET retry and all mutations remain untouched.

## Verification

The new synthetic service regression covers a 67-track inventory, page size and
sequential scheduling, nested canonical paths, exact order, totals, asset/
lyrics summary and projection parity, malformed/duplicate/foreign/skipped
responses, revision and ordering changes, missing legacy total, empty
inventory, bounded HTTP 503 retry and Access denial. Inherited shared browsing
reads remain in-flight-only; writes and verification do not share that cache.

This is a code-only candidate, not an accepted deployment or production data
migration. Both the authenticated Track Manager contract and Studio candidate
must be tested together before owner-authorized merge/deployment. No production
R2 mutation or commercial registry work is included.
