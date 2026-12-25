# LiFang smart cube integration

This local package contains the MIT-licensed runtime sources from
[poliva/smartcube-web-bluetooth 4.1.0](https://github.com/poliva/smartcube-web-bluetooth/tree/2077416d6c828ec926dee424cf1bbfe4c0f25a47).
The upstream README and license are preserved. The local package ships built
ESM, CommonJS and type declarations. Upstream test fixtures are not part of the runtime.

- Automatic pairing uses the full upstream protocol registry and GATT selection.
- Subscribe immediately after connecting. For a connection that verifies a MAC
  address, the first subscriber can use the verified state before the next read.
  A turn received before subscription invalidates that snapshot.
- Optional `namePrefixes` limits manual pairing to matching drivers and name filters.
  Do not add manufacturer-only OR filters in manual mode. Keep the manufacturer
  data permissions so the selected driver can still read advertisements.
- Rollup uses this package's TypeScript. Build explicitly instead of running a
  prepare hook during site installation.

## Adding a driver

The website consumes `SmartCubeConnection`. Keep packet parsing, history windows,
sequence wrapping and device clock units inside the protocol driver.

- Set `reportsFaceletsWithMoves` when a driver delivers a snapshot for every turn.
  Mark physical snapshots as `device`, local replay as `moves` and fallbacks as
  `cache`. A cached result cannot confirm a reset or finish a physical read.
- Set `auditMs` only for protocols with an actual state query. The per-connection
  scheduler in `idle-reads.ts` merges reads after the last live turn and stops
  on disconnect. GAN owns its polling and read queues.
- Prefer history with hardware sequence or state validation. Use `recovery.ts`
  for delayed snapshots and unique single-turn matches. Mark reconstructed
  moves as `history` or `inferred`. When recovery fails, flag the corrected
  snapshot or first discontinuous move as `incomplete`.
- Preserve receipt time in `timestamp` for the entire packet. The website uses
  the first packet's hardware span to separate inspection and turning time.
- Use milliseconds for `cubeTimestamp` and leave unavailable times null. For
  interval clocks, mark a missing delta with `clockDiscontinuity`. Supply
  `clockOrigin` when the counter can measure subsequent turns from this point.
  An interrupted attempt falls back to receipt time. Never bridge a gap or
  score a receipt span shorter than the known intervals on either side.
  Untimed recovered endpoints and unresolved gaps invalidate the attempt.
- Expose `resetCubeState` only after implementing isolated readback verification.
  GAN Gen2–4 serialize normal reads, audits and reset verification. A solved
  post-write snapshot is required before resetting the move cursor. On failed
  verification, forward turns held since the reset request in order.
- GAN checks after 100 ms of inactivity. Only a snapshot ahead of the turn
  counter waits 60 ms for a real turn or history. Live turns remain synchronous.
- GoCube and Rubik’s Connected also check after eight live turns without a
  read. They have no move counter. A state difference can justify appending a
  turn only when no different order fits since the last confirmed state.
- Only the GoCube and GiiKER protocol families declare `receiptTimeOnly`.
  The site rejects compressed scores below 10 ms per interval over at least
  four live turns. This heuristic never substitutes a time or blocks a turn.
  A missing timestamp in a hardware-timed protocol does not opt it in.

| Driver | Recovery evidence |
| --- | --- |
| GAN Gen1 | Polled move counter, interval history and counter-checked snapshots |
| GAN Gen2 | Embedded history, relative clock and idle reads |
| GAN Gen3/4 | Ordered turn buffer, asynchronous history queries and idle reads |
| MoYu32 | Counter, embedded turns and physical state for 3×3 |
| MoYu MHC | Turn reports and angle tracking, physical reads only with V1 |
| QiYi / X-Man | Device ticks, packet history and state comparison |
| GiiKER / Xiaomi | Replay recent turns against the full state and read the data characteristic |
| GoCube / Rubik’s Connected | State requests with a grace period for delayed turns |

Protocol references include csTimer's [GAN Gen1 intervals](https://github.com/cs0x7f/cstimer/blob/master/src/js/hardware/gancube.js#L427-L462)
and [GiiKER turn history](https://github.com/cs0x7f/cstimer/blob/master/src/js/hardware/giikercube.js#L90-L123).

## Regression checks

From `website/`, run `npm ci` on a clean checkout, then `npm run build:bluetooth`
and `npm run test:timing`. Keep the regenerated `dist/` with source changes.
The repository tests use the active package. Run `node --test ../test/*.test.mjs`
for the full website suite. For recorded-device regression, overlay this package's
`src/` onto a separate checkout of the pinned upstream revision, keeping its
test files and fixtures, and run its test suite there.
