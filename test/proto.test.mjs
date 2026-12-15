import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRequestFrame, describeResponse, buildContents } from '../src/js/proto.js';
import { PRESETS } from '../src/js/presets.js';
import { hex, splitResponse, MAX_FRAME } from '../src/js/csafe.js';
import { expectsData } from '../src/js/commands.js';

test('every preset builds and fits in a 120-byte frame', () => {
  for (const p of PRESETS) {
    const { frame } = buildRequestFrame(p.items);
    assert.ok(frame.length <= MAX_FRAME, `${p.name}: ${frame.length} bytes`);
  }
});

test('variable interval preset matches the doc sample frame byte-for-byte', () => {
  const p = PRESETS.find(x => x.name.startsWith('Variable'));
  const doc = 'F1 76 6F 18 01 00 01 01 08 17 01 01 03 05 80 00 00 01 F4 04 02 00 3C 06 04 00 00 27 10 14 01 01 18 01 01 17 01 ' +
    '00 03 05 00 00 00 46 50 04 02 00 00 06 04 00 00 27 10 14 01 01 18 01 02 17 01 01 03 05 80 00 00 03 E8 04 02 00 ' +
    '00 06 04 00 00 27 10 14 01 01 18 01 03 17 01 00 03 05 00 00 00 75 30 04 02 00 78 06 04 00 00 27 10 14 01 01 13 ' +
    '02 01 01 09 F2';
  // Every byte matches the doc; the doc prints checksum C6, but the XOR of the contents is 0x09 (doc typo).
  assert.equal(hex(buildRequestFrame(p.items).frame), doc);
});

test('preset JustRow and 2000m match doc frames', () => {
  assert.equal(hex(buildRequestFrame(PRESETS.find(x => x.name === 'JustRow with splits').items).frame), 'F1 76 07 01 01 01 13 02 01 01 61 F2');
  assert.equal(hex(buildRequestFrame(PRESETS.find(x => x.name === '20:00 / 4:00 splits').items).frame),
    'F1 76 18 01 01 05 03 05 00 00 01 D4 C0 05 05 00 00 00 5D C0 14 01 01 13 02 01 01 E0 F2');
});

test('public preset with 0x1A wrapper matches doc', () => {
  const p = PRESETS.find(x => x.name.startsWith('2 km'));
  assert.equal(hex(buildRequestFrame(p.items).frame), 'F1 21 03 02 00 21 1A 07 05 05 80 F4 01 00 00 34 03 C8 00 58 24 02 00 00 E8 F2');
});

test('consecutive pm items share one wrapper; wrapper change splits', () => {
  const b = buildContents([{ ns: 'pm', id: 0x97 }, { ns: 'pm', id: 0xed }, { ns: 'pm', id: 0xa0 }]);
  assert.equal(hex(b.contents), '7E 02 97 ED 7F 01 A0');
});

test('describeResponse decodes wrapped battery + erg type', () => {
  const { plan } = buildContents([{ ns: 'pm', id: 0x97 }, { ns: 'pm', id: 0xed }]);
  const split = splitResponse([0x01, 0x7e, 0x06, 0x97, 0x01, 0x55, 0xed, 0x01, 0x00], expectsData);
  const nodes = describeResponse(split, plan);
  assert.equal(nodes[0].children[0].fields[0].text, '85 %');
  assert.match(nodes[0].children[1].fields[0].text, /Model D/);
});
