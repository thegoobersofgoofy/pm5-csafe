// Decoders for the PM5 Bluetooth Smart rowing characteristics (doc p.14–46).
// All multi-byte BLE values are little-endian (Lo, Mid, Hi).
import * as E from './enums.js';
import { fmtTime } from './commands.js';
import { hex } from './csafe.js';

export const uuid = (short) => `ce06${short.toString(16).padStart(4, '0')}-43e5-11e4-916c-0800200c9a66`;

export const SERVICES = {
  discovery: uuid(0x0000),
  info: uuid(0x0010),
  control: uuid(0x0020),
  rowing: uuid(0x0030),
  hr: uuid(0x0040),
};

export const DEVINFO_CHARS = [
  { id: 0x11, name: 'Model number', type: 'str' },
  { id: 0x12, name: 'Serial number', type: 'str' },
  { id: 0x13, name: 'Hardware revision', type: 'str' },
  { id: 0x14, name: 'Firmware revision', type: 'str' },
  { id: 0x15, name: 'Manufacturer name', type: 'str' },
  { id: 0x16, name: 'Erg machine type', type: 'enum', enum: E.ERG_MACHINE_TYPE },
  { id: 0x17, name: 'ATT MTU', type: 'u16' },
  { id: 0x18, name: 'LL DLE max Tx/Rx', type: 'u16' },
];

export const SAMPLE_RATES = { 0: '1 s', 1: '500 ms (default)', 2: '250 ms', 3: '100 ms' };

// ---- field spec helpers: [key, label, size, opts] ----
const F = (key, label, size, o = {}) => ({ key, label, size, ...o });
const time01 = { scale: 0.01, unit: 's', fmt: 'time' };
const time1 = { scale: 0.1, unit: 's', fmt: 'time' };
const dist01 = { scale: 0.1, unit: 'm' };
const pace01 = { scale: 0.01, unit: '/500m', fmt: 'time' };
const pace1 = { scale: 0.1, unit: '/500m', fmt: 'time' };
const elapsed = F('elapsed', 'Elapsed time', 3, time01);
const logDate = F('logDate', 'Log entry date', 2, { fmt: 'logdate' });
const logTime = F('logTime', 'Log entry time', 2, { fmt: 'logtime' });

// Layouts for the dedicated characteristics (lengths per the attribute table).
const L = {};
L[0x31] = { name: 'General status', fields: [elapsed, F('distance', 'Distance', 3, dist01),
  F('workoutType', 'Workout type', 1, { enum: E.WORKOUT_TYPE }), F('intervalType', 'Interval type', 1, { enum: E.INTERVAL_TYPE }),
  F('workoutState', 'Workout state', 1, { enum: E.WORKOUT_STATE }), F('rowingState', 'Rowing state', 1, { enum: E.ROWING_STATE }),
  F('strokeState', 'Stroke state', 1, { enum: E.STROKE_STATE }), F('totalWorkDistance', 'Total work distance', 3, { unit: 'm' }),
  // The PDF's table is cut off here; remaining 5 bytes per the standard C2 BLE layout:
  F('workoutDuration', 'Workout duration', 3, { optional: true }), F('workoutDurationType', 'Workout duration type', 1, { enum: E.DURATION_TYPE, optional: true }),
  F('dragFactor', 'Drag factor', 1, { optional: true })] };
L[0x32] = { name: 'Additional status 1', fields: [elapsed, F('speed', 'Speed', 2, { scale: 0.001, unit: 'm/s' }),
  F('strokeRate', 'Stroke rate', 1, { unit: 'spm' }), F('heartRate', 'Heart rate', 1, { unit: 'bpm', invalid: 255 }),
  F('pace', 'Current pace', 2, pace01), F('avgPace', 'Average pace', 2, pace01), F('restDistance', 'Rest distance', 2, { unit: 'm' }),
  F('restTime', 'Rest time', 3, time01), F('ergMachineType', 'Erg machine type', 1, { enum: E.ERG_MACHINE_TYPE })] };
L[0x33] = { name: 'Additional status 2', fields: [elapsed, F('intervalCount', 'Interval count', 1),
  F('avgPower', 'Average power', 2, { unit: 'W' }), F('totalCalories', 'Total calories', 2, { unit: 'cal' }),
  F('splitAvgPace', 'Split/int avg pace', 2, pace01), F('splitAvgPower', 'Split/int avg power', 2, { unit: 'W' }),
  F('splitAvgCalories', 'Split/int avg calories', 2, { unit: 'cal/hr' }), F('lastSplitTime', 'Last split time', 3, time1),
  F('lastSplitDistance', 'Last split distance', 3, { unit: 'm' })] };
L[0x35] = { name: 'Stroke data', fields: [elapsed, F('distance', 'Distance', 3, dist01),
  F('driveLength', 'Drive length', 1, { scale: 0.01, unit: 'm' }), F('driveTime', 'Drive time', 1, { scale: 0.01, unit: 's' }),
  F('recoveryTime', 'Stroke recovery time', 2, { scale: 0.01, unit: 's' }), F('strokeDistance', 'Stroke distance', 2, { scale: 0.01, unit: 'm' }),
  F('peakForce', 'Peak drive force', 2, { scale: 0.1, unit: 'lbf' }), F('avgForce', 'Average drive force', 2, { scale: 0.1, unit: 'lbf' }),
  F('workPerStroke', 'Work per stroke', 2, { scale: 0.1, unit: 'J' }), F('strokeCount', 'Stroke count', 2)] };
L[0x36] = { name: 'Additional stroke data', fields: [elapsed, F('strokePower', 'Stroke power', 2, { unit: 'W' }),
  F('strokeCalories', 'Stroke calories', 2, { unit: 'cal/hr' }), F('strokeCount', 'Stroke count', 2),
  F('projectedWorkTime', 'Projected work time', 3, { unit: 's', fmt: 'time' }), F('projectedWorkDistance', 'Projected work distance', 3, { unit: 'm' })] };
L[0x37] = { name: 'Split/interval data', fields: [elapsed, F('distance', 'Distance', 3, dist01),
  F('splitTime', 'Split/interval time', 3, time1), F('splitDistance', 'Split/interval distance', 3, { unit: 'm' }),
  F('intervalRestTime', 'Interval rest time', 2, { unit: 's', fmt: 'time' }), F('intervalRestDistance', 'Interval rest distance', 2, { unit: 'm' }),
  F('splitType', 'Split/interval type', 1, { enum: E.INTERVAL_TYPE }), F('splitNumber', 'Split/interval number', 1)] };
L[0x38] = { name: 'Additional split/interval data', fields: [elapsed, F('splitAvgStrokeRate', 'Split avg stroke rate', 1, { unit: 'spm' }),
  F('splitWorkHR', 'Split work heart rate', 1, { unit: 'bpm' }), F('splitRestHR', 'Split rest heart rate', 1, { unit: 'bpm' }),
  F('splitAvgPace', 'Split avg pace', 2, pace1), F('splitTotalCalories', 'Split total calories', 2, { unit: 'cal' }),
  F('splitAvgCalories', 'Split avg calories', 2, { unit: 'cal/hr' }), F('splitSpeed', 'Split speed', 2, { scale: 0.001, unit: 'm/s' }),
  F('splitPower', 'Split power', 2, { unit: 'W' }), F('splitAvgDrag', 'Split avg drag factor', 1), F('splitNumber', 'Split/interval number', 1),
  F('ergMachineType', 'Erg machine type', 1, { enum: E.ERG_MACHINE_TYPE })] };
L[0x39] = { name: 'End of workout summary', fields: [logDate, logTime, elapsed, F('distance', 'Distance', 3, dist01),
  F('avgStrokeRate', 'Avg stroke rate', 1, { unit: 'spm' }), F('endingHR', 'Ending heart rate', 1, { unit: 'bpm' }),
  F('avgHR', 'Average heart rate', 1, { unit: 'bpm' }), F('minHR', 'Min heart rate', 1, { unit: 'bpm' }), F('maxHR', 'Max heart rate', 1, { unit: 'bpm' }),
  F('dragAvg', 'Drag factor avg', 1), F('recoveryHR', 'Recovery heart rate', 1, { unit: 'bpm', invalid: 0 }),
  F('workoutType', 'Workout type', 1, { enum: E.WORKOUT_TYPE }), F('avgPace', 'Avg pace', 2, pace1)] };
L[0x3a] = { name: 'End of workout additional summary', fields: [logDate, logTime,
  F('splitType', 'Split/interval type', 1, { enum: E.INTERVAL_TYPE }), F('splitSize', 'Split/interval size', 2, { unit: 'm or s' }),
  F('splitCount', 'Split/interval count', 1), F('totalCalories', 'Total calories', 2, { unit: 'cal' }), F('watts', 'Watts', 2, { unit: 'W' }),
  F('totalRestDistance', 'Total rest distance', 3, { unit: 'm' }), F('intervalRestTime', 'Interval rest time', 2, { unit: 's', fmt: 'time' }),
  F('avgCalories', 'Avg calories', 2, { unit: 'cal/hr' })] };
L[0x3b] = { name: 'Heart rate belt info', fields: [F('mfgId', 'Manufacturer ID', 1), F('deviceType', 'Device type', 1), F('beltId', 'Belt ID', 4, { fmt: 'hex' })] };
L[0x3c] = { name: 'End of workout additional summary 2', fields: [logDate, logTime, F('avgPace', 'Avg pace', 2, pace1),
  F('gameVerified', 'Game ID / workout verified', 1, { fmt: 'gameid' }), F('gameScore', 'Game score', 2), F('ergMachineType', 'Erg machine type', 1, { enum: E.ERG_MACHINE_TYPE })] };
L[0x3e] = { name: 'Additional status 3', fields: [F('operationalState', 'Operational state', 1, { enum: E.OPERATIONAL_STATE }),
  F('verificationState', 'Workout verification state', 1), F('screenNumber', 'Screen number', 2), F('lastError', 'Last error', 2, { errorCode: true }),
  F('calibrationMode', 'Calibration mode (BikeErg)', 1), F('calibrationState', 'Calibration state (BikeErg)', 1),
  F('calibrationStatus', 'Calibration status (BikeErg)', 1), F('gameId', 'Game ID', 1, { enum: E.GAME_ID }), F('gameScore', 'Game score', 2)] };
L[0x3f] = { name: 'Logged workout', fields: [F('hash', 'Logged workout hash', 8, { fmt: 'bytes' }), F('logAddress', 'Internal log address', 4, { fmt: 'hex' }),
  F('logSize', 'Logged workout size', 2), F('ergModelType', 'Erg model type', 1, { enum: E.ERG_MODEL_TYPE })] };

// Multiplexed (0x0080) layouts differ slightly from the dedicated characteristics (Table 15).
const M = {};
const without = (id, ...keys) => ({ ...L[id], fields: L[id].fields.filter(f => !keys.includes(f.key)) });
const insertBefore = (fields, beforeKey, f) => { const i = fields.findIndex(x => x.key === beforeKey); return [...fields.slice(0, i), f, ...fields.slice(i)]; };
M[0x31] = L[0x31];
M[0x32] = { ...L[0x32], fields: insertBefore(L[0x32].fields, 'ergMachineType', F('avgPower', 'Average power', 2, { unit: 'W' })) };
M[0x33] = without(0x33, 'avgPower');
M[0x35] = without(0x35, 'workPerStroke');
M[0x36] = { ...L[0x36], fields: [...L[0x36].fields, F('workPerStroke', 'Work per stroke', 2, { scale: 0.1, unit: 'J' })] };
M[0x37] = L[0x37];
M[0x38] = without(0x38, 'ergMachineType');
M[0x39] = without(0x39, 'avgPace');
M[0x3a] = without(0x3a, 'splitType');
M[0x3b] = L[0x3b];
M[0x3c] = L[0x3c];
M[0x3e] = L[0x3e];
M[0x3f] = L[0x3f];

export const NOTIFY_CHARS = [0x31, 0x32, 0x33, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3a, 0x3b, 0x3d, 0x3e, 0x3f, 0x80];
export const charName = (id) => id === 0x3d ? 'Force curve data' : id === 0x80 ? 'Multiplexed information'
  : id === 0x34 ? 'Sample rate' : id === 0x21 ? 'CSAFE receive (to PM)' : id === 0x22 ? 'CSAFE transmit (from PM)'
  : L[id]?.name ?? `0x${id.toString(16)}`;

/** Log entry date: bits 0–3 month, 4–8 day, 9–15 year since 2000 (C2 log format). Time: lo = minutes, hi = hours. */
export function fmtLogDate(v) {
  const m = v & 0x0f, d = (v >> 4) & 0x1f, y = 2000 + (v >> 9);
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
export const fmtLogTime = (v) => `${String(v >> 8).padStart(2, '0')}:${String(v & 0xff).padStart(2, '0')}`;

function decodeFields(layout, data, errorNames) {
  const fields = [];
  const values = {};
  let off = 0;
  for (const f of layout.fields) {
    if (off + f.size > data.length) {
      if (!f.optional) fields.push({ key: f.key, name: f.label, text: '(missing)', missing: true });
      continue;
    }
    const sl = data.slice(off, off + f.size);
    off += f.size;
    let raw = 0;
    for (let k = f.size - 1; k >= 0; k--) raw = raw * 256 + sl[k];
    let value = f.scale ? +(raw * f.scale).toFixed(4) : raw;
    let text;
    if (f.fmt === 'bytes') { value = hex(sl, ''); text = value; }
    else if (f.enum) text = `${f.enum[raw] ?? 'Unknown'} (${raw})`;
    else if (f.errorCode) text = raw ? `${raw}${errorNames?.[raw] ? ' — ' + errorNames[raw] : ''}` : '0 (none)';
    else if (f.fmt === 'hex') text = '0x' + raw.toString(16).toUpperCase().padStart(f.size * 2, '0');
    else if (f.fmt === 'logdate') text = `${fmtLogDate(raw)} (0x${raw.toString(16)})`;
    else if (f.fmt === 'logtime') text = `${fmtLogTime(raw)} (0x${raw.toString(16)})`;
    else if (f.fmt === 'gameid') text = `Game: ${E.GAME_ID[raw & 0x0f] ?? raw & 0x0f}, verified: ${raw >> 4}`;
    else if (f.invalid !== undefined && raw === f.invalid) { text = `— (invalid, ${raw})`; value = null; }
    else if (f.fmt === 'time') text = `${fmtTime(value)}${f.unit && f.unit !== 's' ? ' ' + f.unit : ''}`;
    else text = f.unit ? `${value} ${f.unit}` : String(value);
    fields.push({ key: f.key, name: f.label, raw, value, text, hex: hex(sl) });
    values[f.key] = value;
  }
  const extra = data.slice(off);
  return { fields, values, extra };
}

/** Force-curve packet header: MS nibble = total packets for this curve, LS nibble = words in this packet. */
export function decodeForceChunk(data) {
  const total = data[0] >> 4, nWords = data[0] & 0x0f, seq = data[1];
  const words = [];
  for (let k = 0; k < nWords && 2 + 2 * k + 1 < data.length; k++) words.push(data[2 + 2 * k] | (data[3 + 2 * k] << 8));
  return { total, nWords, seq, words };
}

/** Reassembles force-curve chunks into whole curves. */
export class ForceCurveAssembler {
  constructor(onCurve) { this.onCurve = onCurve; this.reset(); }
  reset() { this.parts = []; this.expected = 0; }
  push(data) {
    const c = decodeForceChunk(data);
    if (this.parts.length === 0 || c.total !== this.expected) { this.parts = []; this.expected = c.total; }
    this.parts.push(c);
    if (this.parts.length >= this.expected) {
      const words = this.parts.sort((a, b) => a.seq - b.seq).flatMap(p => p.words);
      this.reset();
      this.onCurve(words);
    }
    return c;
  }
}

/**
 * Decode a notification from characteristic `id` (0x31…0x3F or 0x80).
 * Returns {id, name, fields, values, extra, muxId?, force?}.
 */
export function decodeNotification(id, data, errorNames) {
  data = Array.from(data);
  if (id === 0x80) {
    const muxId = data[0];
    const inner = data.slice(1);
    const r = muxId === 0x3d ? decodeForce(inner) : M[muxId]
      ? decodeFields(M[muxId], inner, errorNames) : { fields: [], values: {}, extra: inner };
    return { id, muxId, name: `Mux → ${charName(muxId)}`, ...r };
  }
  if (id === 0x3d) return { id, name: charName(id), ...decodeForce(data) };
  if (!L[id]) return { id, name: charName(id), fields: [], values: {}, extra: data };
  return { id, name: L[id].name, ...decodeFields(L[id], data, errorNames) };
}

function decodeForce(data) {
  const c = decodeForceChunk(data);
  return {
    force: c,
    values: {},
    fields: [
      { name: 'Total packets', text: String(c.total) }, { name: 'Words in packet', text: String(c.nWords) },
      { name: 'Sequence #', text: String(c.seq) }, { name: 'Samples', text: c.words.join(', ') },
    ],
    extra: [],
  };
}

export function decodeDevInfo(ch, dataView) {
  const b = new Uint8Array(dataView.buffer, dataView.byteOffset, dataView.byteLength);
  if (ch.type === 'str') return String.fromCharCode(...b.filter(x => x !== 0)).trim();
  if (ch.type === 'enum') return `${ch.enum[b[0]] ?? 'Unknown'} (${b[0]})`;
  if (ch.type === 'u16') return String(b[0] | (b[1] << 8));
  return hex(b);
}
