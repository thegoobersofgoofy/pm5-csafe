import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeNotification, ForceCurveAssembler, uuid, fmtLogDate } from '../src/js/ble-decoders.js';

const le = (v, n) => Array.from({ length: n }, (_, k) => (v >> (8 * k)) & 0xff);

test('uuid builder', () => {
  assert.equal(uuid(0x31), 'ce060031-43e5-11e4-916c-0800200c9a66');
});

test('0x31 general status', () => {
  const pkt = [...le(12345, 3), ...le(5000, 3), 1, 255, 1, 1, 2, ...le(500, 3), ...le(2000, 3), 0x80, 120];
  assert.equal(pkt.length, 19);
  const r = decodeNotification(0x31, pkt);
  assert.equal(r.values.elapsed, 123.45);
  assert.equal(r.values.distance, 500);
  assert.equal(r.values.workoutType, 1);
  assert.equal(r.values.dragFactor, 120);
  assert.equal(r.extra.length, 0);
});

test('0x32 additional status 1 and HR invalid', () => {
  const pkt = [...le(100, 3), ...le(4000, 2), 28, 255, ...le(12000, 2), ...le(12500, 2), ...le(0, 2), ...le(0, 3), 0];
  assert.equal(pkt.length, 17);
  const r = decodeNotification(0x32, pkt);
  assert.equal(r.values.speed, 4);
  assert.equal(r.values.strokeRate, 28);
  assert.equal(r.values.heartRate, null);
  assert.equal(r.values.pace, 120);
});

test('multiplexed 0x80 → 0x32 includes avg power', () => {
  const inner = [...le(100, 3), ...le(4000, 2), 28, 140, ...le(12000, 2), ...le(12500, 2), ...le(0, 2), ...le(0, 3), ...le(210, 2), 0];
  assert.equal(inner.length, 19);
  const r = decodeNotification(0x80, [0x32, ...inner]);
  assert.equal(r.muxId, 0x32);
  assert.equal(r.values.avgPower, 210);
  assert.equal(r.values.heartRate, 140);
});

test('0x35 stroke data length 20', () => {
  const pkt = [...le(1, 3), ...le(2, 3), 140, 80, ...le(150, 2), ...le(1000, 2), ...le(2000, 2), ...le(1500, 2), ...le(5000, 2), ...le(42, 2)];
  const r = decodeNotification(0x35, pkt);
  assert.equal(r.values.driveLength, 1.4);
  assert.equal(r.values.strokeCount, 42);
  assert.equal(r.values.workPerStroke, 500);
});

test('force curve reassembly', () => {
  const curves = [];
  const a = new ForceCurveAssembler(w => curves.push(w));
  a.push([0x29, 0, ...[1, 0, 2, 0, 3, 0, 4, 0, 5, 0, 6, 0, 7, 0, 8, 0, 9, 0]]); // 2 packets, 9 words, seq 0
  assert.equal(curves.length, 0);
  a.push([0x23, 1, 10, 0, 11, 0, 12, 0]);
  assert.deepEqual(curves[0], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
});

test('log date', () => {
  // Dec(12) 15, 2026 → 12 | 15<<4 | 26<<9
  assert.equal(fmtLogDate(12 | (15 << 4) | (26 << 9)), '2026-12-15');
});
