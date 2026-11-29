# Local GAN Bluetooth package

Based on the MIT-licensed `gan-web-bluetooth` 3.0.2 npm release. Original attribution and license are retained in README.md and LICENSE.txt. This directory is the maintained source; `tech_lib/` remains read-only reference.

The website uses `file:packages/gan-web-bluetooth`. Commit both `src/` and generated `dist/`; normal website installs use these artifacts without patching or building the dependency.

Preserved local changes include ordered notifications, Gen3/Gen4 move recovery, and recovery auditing. Recovery writes must never block incoming notification processing; coalesce pending requests and capture receipt time before queueing. Missing hardware timestamps must remain missing, so consumers can reject invalid timing rather than invent a score.

To change this package, run from `website/`:

```sh
npm ci
npm run build:bluetooth
npm run test:timing
```

Build regenerates ESM, CommonJS, source maps and TypeScript declarations from source. Tests exercise the installed bundles and real formula completion/persistence with isolated storage, including preservation of existing records. They do not use the browser's practice records.
