import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lookup, encodeArgs, decodeResponse, wrapperOrder, CATALOG, infoCommands, setResponseOrderOverride, fmtTime } from '../src/js/commands.js';

test('catalog has no duplicate ns:id', () => {
  const seen = new Set();
  for (const c of CATALOG) {
    const k = `${c.ns}:${c.id}`;
    assert.ok(!seen.has(k), `duplicate ${k} ${c.name}`);
    seen.add(k);
  }
});

test('short/long consistency: long commands < 0x80 take args, short ones do not', () => {
  for (const c of CATALOG) {
    if (c.id >= 0x80) assert.equal(c.args.length, 0, c.name);
  }
});

test('encode SET_WORKOUTDURATION 2000m big-endian (0x76 sample)', () => {
  const c = lookup('pm', 0x03);
  assert.deepEqual(encodeArgs(c, [0x80, 2000], wrapperOrder(0x76)), [0x80, 0x00, 0x00, 0x07, 0xd0]);
});

test('encode SET_SPLITDURATION 500m little-endian (0x1A sample)', () => {
  const c = lookup('pm', 0x05);
  assert.deepEqual(encodeArgs(c, [0x80, 500], wrapperOrder(0x1a)), [0x80, 0xf4, 0x01, 0x00, 0x00]);
});

test('encode public SETPOWER 200W', () => {
  assert.deepEqual(encodeArgs(lookup('public', 0x34), [200, 0x58], 'le'), [0xc8, 0x00, 0x58]);
});

test('encode rejects out-of-range', () => {
  assert.throws(() => encodeArgs(lookup('pm', 0x01), [300], 'be'), /max 255/);
});

test('decode GETVERSION', () => {
  const r = decodeResponse(lookup('public', 0x91), [22, 2, 5, 0x10, 0x00, 0x2c, 0x01]);
  assert.equal(r.fields[0].raw, 22);
  assert.equal(r.fields[2].raw, 5);
  assert.equal(r.fields[4].raw, 300);
});

test('decode GETSERIAL ascii', () => {
  const r = decodeResponse(lookup('public', 0x94), Array.from('430123456', c => c.charCodeAt(0)));
  assert.equal(r.fields[0].value, '430123456');
});

test('decode force plot words LS-first (doc sample)', () => {
  const data = [0x14, 0x41, 0x00, 0x41, 0x00, 0x79, 0x00, 0xae, 0x00, 0xb8, 0x00, 0xb9, 0x00, 0xba, 0x00, 0xb9, 0x00, 0xb9, 0x00, 0xb6, 0x00, ...new Array(12).fill(0)];
  const r = decodeResponse(lookup('pm', 0x6b), data, { wrapper: 0x1a });
  const words = r.fields.find(f => f.series).value;
  assert.deepEqual(words, [0x41, 0x41, 0x79, 0xae, 0xb8, 0xb9, 0xba, 0xb9, 0xb9, 0xb6]);
});

test('decode WORKTIME respects wrapper byte order and override', () => {
  const c = lookup('pm', 0xa0);
  const le = decodeResponse(c, [0x10, 0x27, 0, 0, 5], { wrapper: 0x1a });
  assert.equal(le.fields[0].raw, 10000);
  assert.equal(le.fields[1].raw, 5);
  const be = decodeResponse(c, [0, 0, 0x27, 0x10], { wrapper: 0x7f });
  assert.equal(be.fields[0].raw, 10000);
  setResponseOrderOverride('le');
  assert.equal(decodeResponse(c, [0x10, 0x27, 0, 0], { wrapper: 0x7f }).fields[0].raw, 10000);
  setResponseOrderOverride(null);
});

test('decode reports enum names and missing data', () => {
  const r = decodeResponse(lookup('pm', 0x8f), [2]);
  assert.match(r.fields[0].text, /Workout/);
  const m = decodeResponse(lookup('pm', 0x98), [0, 0, 0, 1]);
  assert.ok(m.fields.some(f => f.missing));
});

test('info list is non-empty and only get/action', () => {
  const l = infoCommands();
  assert.ok(l.length > 60);
  for (const c of l) assert.ok(c.kind === 'get' || c.kind === 'action', c.name);
});

test('fmtTime', () => {
  assert.equal(fmtTime(100), '1:40');
  assert.equal(fmtTime(3725.5), '1:02:05.50');
});
