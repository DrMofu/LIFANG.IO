# LiFang smart cube integration

This local package contains the MIT-licensed runtime sources from
[poliva/smartcube-web-bluetooth 4.1.0](https://github.com/poliva/smartcube-web-bluetooth/tree/2077416d6c828ec926dee424cf1bbfe4c0f25a47).
The upstream README and license are preserved. The local package ships built
ESM, CommonJS and type declarations. Upstream test fixtures are not part of the runtime.

- Automatic pairing uses the full upstream protocol registry and GATT selection.
- Optional `namePrefixes` limits manual pairing to matching drivers and name filters.
  Do not add manufacturer-only OR filters in manual mode. Keep the manufacturer
  data permissions so the selected driver can still read advertisements.
- After a successful explicit GAN reset write, discard the pre-reset move counter
  and buffered moves. The site requests and checks a solved device snapshot.
- Rollup uses this package's TypeScript. Build explicitly instead of running a
  prepare hook during site installation.

From `website/`, run `npm ci`, `npm run build:bluetooth`, and `npm run test:timing`.
Keep the regenerated `dist/` with changes to the source.
The old `packages/gan-web-bluetooth` is retained only as a comparison baseline.
Its notification and recovery tests exercise the old files, not the active library.
