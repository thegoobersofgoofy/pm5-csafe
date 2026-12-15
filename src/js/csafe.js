// CSAFE framing: byte stuffing, checksum, frame build/parse, stream reassembly.
// Ref: PM5 CSAFE Communication Definition rev 0.27, "Frame Structure" / "Frame Contents".

export const EXT_START = 0xf0;
export const STD_START = 0xf1;
export const STOP = 0xf2;
export const STUFF = 0xf3;
export const MAX_FRAME = 120;

export const hex = (bytes, sep = ' ') =>
  Array.from(bytes, b => b.toString(16).padStart(2, '0').toUpperCase()).join(sep);

/** Parse "F1 76 07", "f17607", "0xF1,0x76" ... into a Uint8Array. Throws on bad input. */
export function parseHex(str) {
  const clean = str.replace(/0x/gi, '').replace(/[\s,;:]+/g, '');
  if (clean.length === 0) return new Uint8Array(0);
  if (!/^[0-9a-fA-F]+$/.test(clean)) throw new Error('Hex may only contain 0-9 A-F');
  if (clean.length % 2) throw new Error('Odd number of hex digits');
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.substr(i * 2, 2), 16);
  return out;
}

export function checksum(contents) {
  let c = 0;
  for (const b of contents) c ^= b;
  return c;
}

export function stuff(bytes) {
  const out = [];
  for (const b of bytes) {
    if (b >= 0xf0 && b <= 0xf3) out.push(STUFF, b - 0xf0);
    else out.push(b);
  }
  return out;
}

/** Returns {bytes, error}. error is set for a dangling or invalid stuff sequence. */
export function unstuff(bytes) {
  const out = [];
  let error = null;
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b === STUFF) {
      const n = bytes[i + 1];
      if (n === undefined) { error = 'Dangling stuff byte'; break; }
      if (n > 3) error = `Invalid stuff value 0x${n.toString(16)}`;
      out.push(0xf0 + (n & 3));
      i++;
    } else out.push(b);
  }
  return { bytes: out, error };
}

/**
 * Build a complete wire frame from frame contents.
 * opts.extended → F0 dst src ...; addresses are stuffed but excluded from checksum.
 */
export function buildFrame(contents, opts = {}) {
  const body = [];
  if (opts.extended) body.push(opts.dst ?? 0xfd, opts.src ?? 0x00);
  body.push(...contents, checksum(contents));
  return Uint8Array.from([opts.extended ? EXT_START : STD_START, ...stuff(body), STOP]);
}

/** Encode a list of commands {id, data?} into frame contents. Long commands (<0x80) get a length byte. */
export function encodeCommands(cmds) {
  const out = [];
  for (const c of cmds) {
    if (c.id >= 0x80) {
      out.push(c.id);
    } else {
      const d = c.data ?? [];
      if (d.length > 255) throw new Error(`Command 0x${c.id.toString(16)} data too long`);
      out.push(c.id, d.length, ...d);
    }
  }
  return out;
}

/** Wrap proprietary sub-commands in a wrapper command (0x1A, 0x76, 0x77, 0x7E, 0x7F). */
export function wrap(wrapperId, subCmds) {
  return { id: wrapperId, data: encodeCommands(subCmds) };
}

/**
 * Decode one wire frame (start..stop inclusive).
 * Returns {extended, dst, src, contents, checksum, checksumOk, errors[]}.
 */
export function decodeFrame(frame) {
  const errors = [];
  const f = Array.from(frame);
  const start = f[0];
  if (start !== STD_START && start !== EXT_START) errors.push('Missing start flag');
  if (f[f.length - 1] !== STOP) errors.push('Missing stop flag');
  const inner = f.slice(1, f[f.length - 1] === STOP ? -1 : undefined);
  const { bytes, error } = unstuff(inner);
  if (error) errors.push(error);
  const extended = start === EXT_START;
  let dst, src, body = bytes;
  if (extended) { dst = body[0]; src = body[1]; body = body.slice(2); }
  if (body.length < 1) {
    errors.push('Empty frame');
    return { extended, dst, src, contents: [], checksum: null, checksumOk: false, errors };
  }
  const contents = body.slice(0, -1);
  const cs = body[body.length - 1];
  const checksumOk = checksum(contents) === cs;
  if (!checksumOk) errors.push(`Checksum mismatch (got ${hex([cs])}, expected ${hex([checksum(contents)])})`);
  return { extended, dst, src, contents, checksum: cs, checksumOk, errors };
}

export const PREV_STATUS = { 0x00: 'Ok', 0x10: 'Reject', 0x20: 'Bad', 0x30: 'Not ready' };
export const SM_STATE = {
  0: 'Error', 1: 'Ready', 2: 'Idle', 3: 'Have ID', 5: 'In Use',
  6: 'Pause', 7: 'Finish', 8: 'Manual', 9: 'Off line',
};

export function decodeStatus(s) {
  return {
    raw: s,
    toggle: (s & 0x80) ? 1 : 0,
    prevStatus: PREV_STATUS[s & 0x30],
    prevStatusCode: s & 0x30,
    state: SM_STATE[s & 0x0f] ?? `Unknown (${s & 0x0f})`,
    stateCode: s & 0x0f,
  };
}

export const WRAPPERS = new Set([0x1a, 0x76, 0x77, 0x7e, 0x7f]);

/**
 * Split response frame contents into {status, responses:[{cmd, data, bare?, sub?}], errors}.
 *
 * Responses are normally cmd,len,data, but the PM echoes commands that return no
 * data inconsistently: sometimes "cmd 00", sometimes the bare id with no length
 * (doc samples: "20 1A 01 05 34 24", "76 02 01 13"). We therefore do a small
 * backtracking parse guided by `expects(ns, cmd)` → true (has data) / false (no
 * data) / undefined (unknown). ns is 'public' at top level, 'pm' inside wrappers.
 * The parse must consume every byte exactly.
 */
export function splitResponse(contents, expects = () => undefined) {
  const errors = [];
  if (contents.length === 0) return { status: null, responses: [], errors: ['No status byte'] };
  const status = decodeStatus(contents[0]);
  const body = contents.slice(1);
  let responses = parseList(body, 'public', expects);
  if (!responses) {
    errors.push('Could not split response unambiguously; showing best effort');
    responses = bestEffort(body);
  }
  return { status, responses, errors };
}

function parseList(bytes, ns, expects) {
  const memo = new Map();
  const go = (i) => {
    if (i === bytes.length) return [];
    if (memo.has(i)) return memo.get(i);
    const cmd = bytes[i];
    const exp = expects(ns, cmd);
    const tryLen = () => {
      if (i + 1 >= bytes.length) return null;
      const len = bytes[i + 1];
      if (i + 2 + len > bytes.length) return null;
      const data = bytes.slice(i + 2, i + 2 + len);
      const entry = { cmd, data };
      if (ns === 'public' && WRAPPERS.has(cmd)) {
        const sub = parseList(data, 'pm', expects);
        entry.sub = sub ?? bestEffort(data);
        if (!sub) entry.subError = true;
      }
      const rest = go(i + 2 + len);
      return rest ? [entry, ...rest] : null;
    };
    const tryBare = () => {
      if (exp === true) return null; // a command that returns data can't be bare
      const rest = go(i + 1);
      return rest ? [{ cmd, data: [], bare: true }, ...rest] : null;
    };
    const r = exp === false ? (tryBare() ?? tryLen()) : (tryLen() ?? tryBare());
    memo.set(i, r);
    return r;
  };
  return go(0);
}

function bestEffort(bytes) {
  const list = [];
  let i = 0;
  while (i < bytes.length) {
    const cmd = bytes[i];
    const len = bytes[i + 1] ?? 0;
    list.push({ cmd, data: bytes.slice(i + 2, i + 2 + len), truncated: i + 2 + len > bytes.length });
    i += 2 + len;
  }
  return list;
}

/**
 * Stream reassembler: feed arbitrary chunks (BLE notifications, HID reports),
 * emits complete frames (start..stop inclusive) via callback. Bytes outside a
 * frame (padding, garbage) are reported via onJunk.
 */
export class FrameParser {
  constructor(onFrame, onJunk = () => {}) {
    this.onFrame = onFrame;
    this.onJunk = onJunk;
    this.buf = null;
    this.junk = [];
  }
  reset() { this.buf = null; this.junk = []; }
  push(chunk) {
    for (const b of chunk) {
      if (b === STD_START || b === EXT_START) {
        if (this.buf && this.buf.length > 1) this.onJunk(this.buf, 'Frame restarted before stop flag');
        this.flushJunk();
        this.buf = [b];
      } else if (this.buf) {
        this.buf.push(b);
        if (b === STOP) {
          const f = Uint8Array.from(this.buf);
          this.buf = null;
          this.onFrame(f);
        } else if (this.buf.length > 1024) {
          this.onJunk(this.buf, 'Frame overflow');
          this.buf = null;
        }
      } else {
        this.junk.push(b);
      }
    }
    this.flushJunk(true);
  }
  flushJunk(ignoreZeros = false) {
    if (this.junk.length) {
      // zero padding (HID reports) is normal: don't report it
      if (!(ignoreZeros && this.junk.every(b => b === 0))) this.onJunk(this.junk, 'Bytes outside frame');
      this.junk = [];
    }
  }
}
