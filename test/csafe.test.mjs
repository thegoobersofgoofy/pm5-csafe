import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildFrame, decodeFrame, encodeCommands, wrap, stuff, unstuff, checksum, parseHex, hex, FrameParser, splitResponse, decodeStatus } from '../src/js/csafe.js';
import { expectsData } from '../src/js/commands.js';

const H = (s) => Array.from(parseHex(s));

test('doc sample: JustRow (proprietary) frame', () => {
  const contents = encodeCommands([wrap(0x76, [{ id: 0x01, data: [0x01] }, { id: 0x13, data: [0x01, 0x01] }])]);
  assert.equal(hex(buildFrame(contents)), 'F1 76 07 01 01 01 13 02 01 01 61 F2');
});

test('doc sample: terminate workout', () => {
  const contents = encodeCommands([wrap(0x76, [{ id: 0x13, data: [0x01, 0x02] }])]);
  // The doc prints checksum 0x62, but 76^04^13^02^01^02 = 0x60 (typo in the doc).
  assert.equal(hex(buildFrame(contents)), 'F1 76 04 13 02 01 02 60 F2');
});

test('doc sample: fixed distance 2000m/400m splits', () => {
  const contents = encodeCommands([wrap(0x76, [
    { id: 0x01, data: [0x03] },
    { id: 0x03, data: [0x80, 0x00, 0x00, 0x07, 0xd0] },
    { id: 0x05, data: [0x80, 0x00, 0x00, 0x01, 0x90] },
    { id: 0x14, data: [0x01] },
    { id: 0x13, data: [0x01, 0x01] },
  ])]);
  assert.equal(hex(buildFrame(contents)), 'F1 76 18 01 01 03 03 05 80 00 00 07 D0 05 05 80 00 00 01 90 14 01 01 13 02 01 01 28 F2');
});

test('doc sample: public fixed distance with 0x1A wrapper', () => {
  const contents = encodeCommands([
    { id: 0x21, data: [0x02, 0x00, 0x21] },
    { id: 0x1a, data: encodeCommands([{ id: 0x05, data: [0x80, 0xf4, 0x01, 0x00, 0x00] }]) },
    { id: 0x34, data: [0xc8, 0x00, 0x58] },
    { id: 0x24, data: [0x00, 0x00] },
  ]);
  assert.equal(hex(buildFrame(contents)), 'F1 21 03 02 00 21 1A 07 05 05 80 F4 01 00 00 34 03 C8 00 58 24 02 00 00 E8 F2');
});

test('get stroke state request (doc p.90)', () => {
  assert.equal(hex(buildFrame(encodeCommands([wrap(0x1a, [{ id: 0xbf }])]))), 'F1 1A 01 BF A4 F2');
  assert.equal(hex(buildFrame(encodeCommands([wrap(0x1a, [{ id: 0x6b, data: [0x14] }])]))), 'F1 1A 03 6B 01 14 67 F2');
});

test('stuffing round-trips every flag value', () => {
  const data = [0xf0, 0xf1, 0xf2, 0xf3, 0x00, 0xff];
  assert.deepEqual(stuff(data), [0xf3, 0, 0xf3, 1, 0xf3, 2, 0xf3, 3, 0x00, 0xff]);
  assert.deepEqual(unstuff(stuff(data)).bytes, data);
});

test('checksum equal to F2 is stuffed as F3 02', () => {
  const contents = [0x01, 0xf3]; // xor = F2
  assert.equal(checksum(contents), 0xf2);
  const f = buildFrame(contents);
  assert.equal(hex(f), 'F1 01 F3 03 F3 02 F2');
  const d = decodeFrame(f);
  assert.deepEqual(d.contents, contents);
  assert.ok(d.checksumOk);
});

test('extended frame: addresses stuffed, excluded from checksum', () => {
  const f = buildFrame([0x80], { extended: true, dst: 0xfd, src: 0x00 });
  assert.equal(hex(f), 'F0 FD 00 80 80 F2');
  const d = decodeFrame(f);
  assert.equal(d.extended, true);
  assert.equal(d.dst, 0xfd);
  assert.ok(d.checksumOk);
  const f2 = buildFrame([0x80], { extended: true, dst: 0xf0, src: 0x00 });
  assert.equal(hex(f2), 'F0 F3 00 00 80 80 F2');
});

test('decodeFrame flags a bad checksum', () => {
  const d = decodeFrame(Uint8Array.from(H('F1 80 81 F2')));
  assert.equal(d.checksumOk, false);
  assert.match(d.errors[0], /Checksum/);
});

test('status byte decode', () => {
  const s = decodeStatus(0x81);
  assert.equal(s.toggle, 1); assert.equal(s.prevStatus, 'Ok'); assert.equal(s.state, 'Ready');
  assert.equal(decodeStatus(0x19).prevStatus, 'Reject');
  assert.equal(decodeStatus(0x09).state, 'Off line');
});

test('response split: get stroke state (doc p.90)', () => {
  const d = decodeFrame(Uint8Array.from(H('F1 09 1A 03 BF 01 04 AA F2')));
  assert.ok(d.checksumOk);
  const r = splitResponse(d.contents, expectsData);
  assert.equal(r.responses.length, 1);
  assert.equal(r.responses[0].cmd, 0x1a);
  assert.deepEqual(r.responses[0].sub, [{ cmd: 0xbf, data: [0x04] }]);
});

test('response split: bare echoed set-command ids (doc p.79/80 samples)', () => {
  // "81 20 1A 01 05 34 24"
  const r = splitResponse(H('81 20 1A 01 05 34 24'), expectsData);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.responses.map(x => x.cmd), [0x20, 0x1a, 0x34, 0x24]);
  assert.deepEqual(r.responses[1].sub.map(x => x.cmd), [0x05]);
  // proprietary "81 76 05 01 03 05 14 13"
  const r2 = splitResponse(H('81 76 05 01 03 05 14 13'), expectsData);
  assert.deepEqual(r2.responses[0].sub.map(x => [x.cmd, x.bare]), [[1, true], [3, true], [5, true], [0x14, true], [0x13, true]]);
});

test('response split: force plot block (doc p.90)', () => {
  const data = H('14 41 00 41 00 79 00 AE 00 B8 00 B9 00 BA 00 B9 00 B9 00 B6 00 ' + '00 '.repeat(12));
  const contents = [0x09, 0x1a, 2 + data.length, 0x6b, data.length, ...data];
  const r = splitResponse(contents, expectsData);
  assert.equal(r.responses[0].sub[0].cmd, 0x6b);
  assert.equal(r.responses[0].sub[0].data.length, 33);
});

test('FrameParser reassembles chunks and ignores HID zero padding', () => {
  const frames = [];
  const junk = [];
  const p = new FrameParser(f => frames.push(hex(f)), (b, why) => junk.push(why));
  const frame = H('F1 76 18 01 01 03 03 05 80 00 00 07 D0 05 05 80 00 00 01 90 14 01 01 13 02 01 01 28 F2');
  p.push(frame.slice(0, 20));
  assert.equal(frames.length, 0);
  p.push(frame.slice(20));
  assert.equal(frames.length, 1);
  p.push([0xf1, 0x81, 0x81, 0xf2, 0, 0, 0, 0, 0]); // padded report
  assert.equal(frames[1], 'F1 81 81 F2');
  assert.deepEqual(junk, []);
  p.push([0x55, 0xf1, 0x80, 0x80, 0xf2]);
  assert.equal(junk.length, 1);
  assert.equal(frames.length, 3);
});

test('parseHex accepts common formats and rejects junk', () => {
  assert.equal(hex(parseHex('0xF1,0x80 80f2')), 'F1 80 80 F2');
  assert.throws(() => parseHex('F1 8'), /Odd/);
  assert.throws(() => parseHex('zz'), /Hex/);
});
