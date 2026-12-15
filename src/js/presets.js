// Ready-made packets, based on the doc's "Sample Functionality" section (p.79–92).
// Built from command items so checksums/stuffing are always computed, not copied
// (the doc has at least one checksum typo).
const P = (id, values) => ({ ns: 'pm', id, values, wrapper: 'auto' });
const S = (id, values) => ({ ns: 'public', id, values });
const prepare = P(0x13, [1, 1]); // SCREENTYPE_WORKOUT, PREPARETOROWWORKOUT
const program = P(0x14, [1]);

const variableInterval = (intervals) => intervals.flatMap(([type, durType, dur, rest, pace], i) => [
  P(0x18, [i]), ...(i === 0 ? [P(0x01, [8])] : []), P(0x17, [type]), P(0x03, [durType, dur]), P(0x04, [rest]), P(0x06, [pace]), program,
]);

export const PRESETS = [
  { group: 'Info', name: 'Get status', items: [S(0x80)] },
  { group: 'Info', name: 'Version + serial', items: [S(0x91), S(0x94)] },
  { group: 'Info', name: 'FW / HW version', items: [P(0x80), P(0x81)] },
  { group: 'Info', name: 'States (op / workout / rowing / stroke)', items: [P(0x8f), P(0x8d), P(0x93), P(0xbf, undefined)] },
  { group: 'Info', name: 'Battery + erg type', items: [P(0x97), P(0xed)] },
  { group: 'Info', name: 'Stroke stats', items: [P(0x6e, [0])] },
  { group: 'Info', name: 'Force plot block (32 bytes)', items: [P(0x6b, [32])] },
  { group: 'Info', name: 'Force plot via 0x1A (doc sample)', items: [{ ns: 'pm', id: 0x6b, values: [0x14], wrapper: 0x1a }] },
  { group: 'Info', name: 'Stroke state via 0x1A (doc sample)', items: [{ ns: 'pm', id: 0xbf, wrapper: 0x1a }] },
  { group: 'Info', name: 'Capabilities (code 0)', items: [S(0x70, [0])] },

  { group: 'Workout (proprietary)', name: 'JustRow with splits', items: [P(0x01, [1]), prepare] },
  { group: 'Workout (proprietary)', name: '2000m / 400m splits', items: [P(0x01, [3]), P(0x03, [0x80, 2000]), P(0x05, [0x80, 400]), program, prepare] },
  { group: 'Workout (proprietary)', name: '20:00 / 4:00 splits', items: [P(0x01, [5]), P(0x03, [0x00, 120000]), P(0x05, [0x00, 24000]), program, prepare] },
  { group: 'Workout (proprietary)', name: '100 cal / 20 cal splits', items: [P(0x01, [10]), P(0x03, [0x40, 100]), P(0x05, [0x40, 20]), program, prepare] },
  { group: 'Workout (proprietary)', name: '500m intervals / :30 rest', items: [P(0x01, [7]), P(0x03, [0x80, 500]), P(0x04, [30]), program, prepare] },
  { group: 'Workout (proprietary)', name: '2:00 intervals / :30 rest', items: [P(0x01, [6]), P(0x03, [0x00, 12000]), P(0x04, [30]), program, prepare] },
  { group: 'Workout (proprietary)', name: '25 cal intervals / 1:00 rest', items: [P(0x01, [12]), P(0x03, [0x40, 25]), P(0x04, [60]), program, prepare] },
  {
    group: 'Workout (proprietary)', name: 'Variable: 500m/1:00r, 3:00/0r, 1000m/0r, 5:00/2:00r @1:40',
    items: [...variableInterval([[1, 0x80, 500, 60, 10000], [0, 0x00, 18000, 0, 10000], [1, 0x80, 1000, 0, 10000], [0, 0x00, 30000, 120, 10000]]), prepare],
  },
  { group: 'Workout (proprietary)', name: 'Terminate workout', items: [P(0x13, [1, 2])] },
  { group: 'Workout (proprietary)', name: 'Go to main screen', items: [P(0x13, [1, 6])] },

  { group: 'Workout (public)', name: '2 km, 500m splits, 200 W goal', items: [S(0x21, [2, 0x21]), { ns: 'pm', id: 0x05, values: [0x80, 500], wrapper: 0x1a }, S(0x34, [200, 0x58]), S(0x24, [0, 0])] },
  { group: 'Workout (public)', name: '20:00, 4:00 splits, 100 W goal', items: [S(0x20, [0, 20, 0]), { ns: 'pm', id: 0x05, values: [0x00, 24000], wrapper: 0x1a }, S(0x34, [100, 0x58]), S(0x24, [0, 0])] },
  { group: 'Workout (public)', name: 'Standard list workout #3', items: [S(0x24, [3, 0])] },
  { group: 'Workout (public)', name: 'Go In Use', items: [S(0x85)] },
  { group: 'Workout (public)', name: 'Go Ready', items: [S(0x87)] },

  { group: 'Fun', name: 'Display string "HELLO"', items: [P(0x35, ['HELLO'])] },
  { group: 'Fun', name: 'Backlight 100%', items: [P(0x3b, [1, 100])] },
  { group: 'Fun', name: 'Fish game screen', items: [P(0x13, [1, 11])] },
];
