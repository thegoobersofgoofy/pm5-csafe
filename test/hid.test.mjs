import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reportSizes, pickReport, padReport, HidTransport, DEFAULT_REPORTS } from '../src/js/transport/hid.js';
import { Link } from '../src/js/link.js';
import { hex, buildFrame, decodeFrame } from '../src/js/csafe.js';
import { buildRequestFrame } from '../src/js/proto.js';

test('reportSizes reads WebHID collections, falls back to doc table', () => {
  const cols = [{ outputReports: [
    { reportId: 1, items: [{ reportSize: 8, reportCount: 20 }] },
    { reportId: 2, items: [{ reportSize: 8, reportCount: 120 }] },
    { reportId: 4, items: [{ reportSize: 8, reportCount: 500 }] },
  ] }];
  assert.deepEqual(reportSizes(cols), { 1: 20, 2: 120, 4: 500 });
  assert.deepEqual(reportSizes([]), DEFAULT_REPORTS);
});

test('pickReport picks the smallest report that fits', () => {
  assert.deepEqual(pickReport(DEFAULT_REPORTS, 6), { id: 1, size: 20 });
  assert.deepEqual(pickReport(DEFAULT_REPORTS, 20), { id: 1, size: 20 });
  assert.deepEqual(pickReport(DEFAULT_REPORTS, 21), { id: 4, size: 62 });
  assert.deepEqual(pickReport(DEFAULT_REPORTS, 100), { id: 2, size: 120 });
  assert.throws(() => pickReport(DEFAULT_REPORTS, 121), /larger than any HID report/);
});

test('padReport zero-pads', () => {
  assert.equal(hex(padReport(Uint8Array.of(0xf1, 0x80, 0x80, 0xf2), 8)), 'F1 80 80 F2 00 00 00 00');
});

test('HidTransport + Link round trip against a fake PM over WebHID', async () => {
  const sent = [];
  const device = new EventTarget();
  Object.assign(device, {
    opened: false, productName: 'Concept2 Performance Monitor 5 (PM5)',
    collections: [{ outputReports: [{ reportId: 1, items: [{ reportSize: 8, reportCount: 20 }] }, { reportId: 2, items: [{ reportSize: 8, reportCount: 120 }] }] }],
    async open() { this.opened = true; }, async close() { this.opened = false; },
    async sendReport(id, data) {
      sent.push([id, data.length]);
      const d = decodeFrame(data.slice(0, data.indexOf(0xf2) + 1));
      assert.ok(d.checksumOk);
      // reply: status + 7E 03 97 01 55 (battery 85%), padded into a 20-byte input report
      const reply = padReport(buildFrame([0x81, 0x7e, 0x03, 0x97, 0x01, 0x55]), 20);
      setTimeout(() => { const e = new Event('inputreport'); e.data = new DataView(reply.buffer); this.dispatchEvent(e); }, 2);
    },
  });
  globalThis.navigator ??= {};
  Object.defineProperty(globalThis, 'navigator', { value: { hid: Object.assign(new EventTarget(), { requestDevice: async () => [device] }) }, configurable: true });

  const hid = new HidTransport();
  await hid.connect();
  assert.ok(hid.connected);
  const link = new Link();
  link.attach(hid);
  const junk = [];
  link.addEventListener('junk', (e) => junk.push(e.detail));
  const { frame } = buildRequestFrame([{ ns: 'pm', id: 0x97 }]);
  const res = await link.request(frame, { label: 'battery' });
  assert.equal(res.timeout, undefined);
  assert.equal(hex(res.frame), hex(buildFrame([0x81, 0x7e, 0x03, 0x97, 0x01, 0x55])));
  assert.deepEqual(sent, [[1, 20]]);
  assert.equal(junk.length, 0, 'zero padding must not be reported as junk');
  let disc = false;
  hid.addEventListener('disconnected', () => { disc = true; });
  await hid.disconnect();
  assert.ok(disc && !hid.connected);
});
