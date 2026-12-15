# AGENTS.md

Guidance for AI coding agents working in this repo.

## What this is

**PM5 CSAFE Explorer**: an offline-installable PWA that talks to a Concept2 PM5 rowing monitor over **Web Bluetooth**, using Concept2's CSAFE protocol. It runs mainly in Chrome on Android. It's deployed to GitHub Pages at **https://pm5.goobers.men** on every push to `main`.

## Commands

```sh
npm test            # node:test unit tests, test/*.test.mjs; must stay green (CI runs them before deploying)
npm run build       # src/ → dist/: copies files, renders PNG icons, stamps version, fills SW precache list
npm run serve       # serve dist/ at http://localhost:8765 (8080 is taken on the dev machine)
npm run dev         # serve src/ directly (no service worker in dev)
npm run gen:errors  # regenerate src/js/data/errors.js; needs local tools/doc.txt (see below)
```

Requires Node ≥ 22. There's nothing to install.

## Hard rules

- **No dependencies and no bundler.** The browser loads native ES modules from `src/js/` as-is. Don't add npm packages, CDNs, web fonts or any runtime network request, because the app must work fully offline. Throwaway test tooling (e.g. jsdom) goes outside the repo.
- **Keep paths relative** (`./`, `js/app.js`) so `dist/` works from any sub-path.
- **Never commit Concept2's protocol PDF or its extracted text** (`*.pdf` and `tools/doc.txt` are gitignored on purpose). `src/js/data/errors.js` is generated from them and *is* committed; don't edit it by hand.
- **Transports:** Web Bluetooth (main, Android) and WebHID (desktop USB, `transport/hid.js`). Both implement `send(bytes)`, `connected`, and `chunk` events, and `app.js` attaches whichever is active to the `Link`. Don't add other transports unless asked.
- `src/CNAME` holds the custom domain. Leave it alone unless the domain changes.
- Pushing to `main` deploys to production.

## Architecture (`src/js/`)

| File | Role |
|---|---|
| `csafe.js` | Framing: start/stop flags, byte stuffing (F0–F3 → `F3 0x`), XOR checksum, `buildFrame`, `decodeFrame`, `FrameParser` (stream reassembly, ignores zero padding), `splitResponse` |
| `commands.js` | **Command catalog** (public + C2 proprietary) with typed `args`/`resp` field specs, `encodeArgs`, `decodeResponse`, `expectsData`, byte-order logic |
| `enums.js` | Appendix A enumerations |
| `ble-decoders.js` | GATT UUIDs (`ce06XXXX-43e5-11e4-916c-0800200c9a66`), layouts for rowing characteristics 0x31–0x3F and multiplexed 0x80, force-curve reassembly |
| `transport/ble.js` | Web Bluetooth: connect, serialized GATT op queue (Android needs this), 20-byte write chunking, auto-reconnect. Emits `chunk`, `notify`, `status`, `connected`, `disconnected` |
| `transport/hid.js` | WebHID: VID 0x17A4, picks the smallest output report that fits (sizes from descriptors, falls back to 20/120/62), zero-pads. Pure helpers `reportSizes`/`pickReport`/`padReport` are unit-tested |
| `link.js` | Transport-agnostic request queue: one frame in flight, response or timeout, minimum inter-frame gap. A transport only needs `send(bytes)`, `connected`, and `chunk` events |
| `proto.js` | Turns composer/preset items into frames (groups consecutive proprietary commands under one wrapper) and decodes responses into display trees |
| `presets.js` | Packet presets built from the doc's sample workouts |
| `ui/*.js` | `dashboard` (live tiles, force curve, notification toggles, CSAFE polling), `info` (full GET dump), `composer` (builder/raw/presets/saved), `log` (ring buffer, filter, export), `tree`, `dom` |
| `app.js` | Wiring, settings (localStorage `pm5.settings`), wake lock, SW registration and update banner |
| `sw.js` | Cache-first service worker. `build.mjs` fills in `__VERSION__` / `__ASSETS__` |

## Protocol gotchas (learned the hard way)

- **Byte order depends on the wrapper.** Fields under the public PM wrapper `0x1A` are LSB-first. Under the proprietary wrappers `0x76/0x77/0x7E/0x7F` they're MSB-first. Public commands are LSB-first. BLE notifications are always LSB-first. The user can override the response order in Settings because real firmware may differ from the doc.
- **The PM echoes no-data commands inconsistently**: sometimes `cmd len`, sometimes the bare id with no length byte (`81 20 1A 01 05 34 24`). `splitResponse` does a catalog-guided backtracking parse to handle this. Keep `resp: []` accurate for set/action commands.
- **The doc has checksum typos** in at least two sample frames (terminate workout → `60`, not `62`; variable interval → `09`, not `C6`). Trust the computed XOR; the tests document both.
- The doc's table for BLE `0x0031` is truncated. Its last 5 bytes come from Concept2's standard BLE layout.
- The multiplexed (0x80) layouts differ slightly from the dedicated characteristics; see `M[...]` in `ble-decoders.js`.
- Max frame size is 120 bytes and the minimum inter-frame gap is 50 ms.

## UI conventions

- Build DOM with `h(tag, props, ...children)` from `ui/dom.js`. **Use `put(el, ...children)`, never the native `el.append(array)`**: native `append` stringifies arrays and `null`, which caused a real bug.
- Mobile-first: bottom tab bar, big touch targets, CSS variables for theming (`[data-theme]`).
- Anything that changes PM state or config gets `confirm: true` in the catalog, and `danger: '…'` if it's risky.

## Testing

- Add or extend tests in `test/` for any change to framing, the catalog, decoders or presets. Prefer the doc's sample frames as test vectors.
- There's no PM5 in CI. For an end-to-end check without hardware, boot `dist/js/app.js` in jsdom with a fake `navigator.bluetooth` that answers CSAFE frames, and keep that harness outside the repo. When looking up buttons by text, note that the "Send" **tab** shares its label with the composer's Send button.
- Real-hardware verification is done by the user on their phone.

## Commits

Make commits only when asked. Pushing to `main` deploys to production.
