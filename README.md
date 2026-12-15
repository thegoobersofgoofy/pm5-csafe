# PM5 CSAFE Explorer

**Live: https://pm5.goobers.men** (deployed to GitHub Pages from `main` by `.github/workflows/pages.yml`)

An installable, offline PWA that talks to a Concept2 PM5 over **Web Bluetooth** (Chrome on Android, or Chrome/Edge on desktop), or over **USB via WebHID** on desktop Chrome/Edge.

- **Live**: decoded rowing notifications as tiles: time, distance, pace, SPM, HR, watts, stroke stats, splits, end-of-workout summary, and more. Also a force curve, a latest-packet panel for every characteristic, notification toggles, and the sample rate. Optional CSAFE polling.
- **Info**: one-tap dump of the BLE device info, every safe GET command (public and proprietary, 113 commands) and the GATT characteristic list. Export as JSON or copy as text.
- **Send**: build CSAFE packets from the full command catalog (typed fields and enum dropdowns, with wrappers added automatically) or type raw hex. Raw mode can auto-frame the bytes or send them exactly as typed, including deliberately malformed frames. Also standard/extended frames, presets taken from the doc's sample workouts, saved packets, and repeat-every-N-ms.
- **Log**: every TX/RX frame and notification, with the unstuffed contents, status-byte breakdown, a decoded response tree, checksum checks and error names (Appendix D). Includes a filter and pause, and exports JSON/CSV.

No dependencies and no network access at runtime. Everything is precached by the service worker.

## Build & run

```sh
npm test          # 45 unit tests (framing, catalog, BLE decoders, doc sample frames)
npm run build     # src/ → dist/ (icons, version stamp, SW precache list)
npm run serve     # http://localhost:8765 (serves dist/)
npm run dev       # serves src/ directly, no service worker
```

## Getting it onto your phone

Web Bluetooth and service workers only work on **HTTPS** (or `localhost`). Opening the files directly (`file://`) won't work.

- **Any HTTPS static host**: upload the contents of `dist/` (GitHub Pages, Netlify, Cloudflare Pages, …). All paths are relative, so a sub-path like `/repo/` works. Open the page in Chrome on Android, then use **Install app** (or the banner the app shows). After that it runs offline.
- **USB for quick testing**: connect the phone with USB debugging enabled, run `npm run serve`, then `adb reverse tcp:8765 tcp:8765` and open `http://localhost:8765` in Chrome on the phone.

The protocol PDF (Concept2 "PM CSAFE Communication Definition") is not included in this repo. To regenerate `src/js/data/errors.js`, extract the PDF's text with `python3 tools/pdf2txt.py <pdf> > tools/doc.txt`, then run `npm run gen:errors`.

## Notes on the protocol doc (rev 0.27)

- **Byte order**: the doc lists the `0x1A` wrapper LSB-first and the proprietary wrappers (`0x76/77/7E/7F`) MSB-first, and its sample frames agree. Decoding follows that by default. If numbers look wrong on your firmware, switch **Settings → Response byte order**. Raw hex is always shown.
- **Checksum typos in the doc**: two sample frames print the wrong checksum. "Terminate workout" should end `60 F2` (the doc says `62`), and "Variable interval v500m…4" should end `09 F2` (the doc says `C6`). Every other byte matches, and the tests record this.
- The PDF's table for BLE characteristic `0x0031` stops after "Total Work Distance". The last 5 bytes (workout duration, duration type, drag factor) follow Concept2's standard BLE layout.
- Commands that return nothing are sometimes echoed as a bare id with no length byte (see the doc's response samples). The response parser handles this using the catalog.

## Layout

```
src/js/csafe.js         framing, stuffing, checksum, stream reassembly, response splitting
src/js/commands.js      command catalog (public + proprietary), arg encoders, response decoders
src/js/ble-decoders.js  BLE characteristic layouts (0x31–0x3F, multiplexed 0x80), force curve
src/js/transport/ble.js Web Bluetooth transport (20-byte chunking, serialized GATT ops, auto-reconnect)
src/js/transport/hid.js WebHID transport (report sizing/padding)
src/js/link.js          transport-agnostic request queue (one in flight, timeout, 50 ms gap)
src/js/proto.js         build frames from items, decode responses into trees
src/js/ui/*             dashboard, info, composer, log
tools/                  doc text extraction, error table generator, PNG icon encoder, static server
```

## USB (WebHID)

On desktop Chrome/Edge a **USB…** button appears (`navigator.hid` present). It connects to the PM over a USB cable (Concept2 VID `0x17A4`). Each frame goes in the smallest output report that fits (ID 1 = 20 B, 2 = 120 B, 4 = 62/500 B, read from the device's descriptors), zero-padded. USB has no notifications, so use **CSAFE polling** on the Live tab. Android Chrome has no WebHID, so use Bluetooth there.
