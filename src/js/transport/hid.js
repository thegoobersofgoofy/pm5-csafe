// WebHID transport for the PM over USB (desktop Chrome/Edge; Android Chrome has no WebHID).
// The PM enumerates as a HID device (Concept2 VID 0x17A4) with output/input reports:
//   ID 1 = 20 bytes, ID 2 = 120 bytes, ID 4 = 62 or 500 bytes (firmware dependent).
// WebHID strips/adds the report ID byte itself; the payload is the CSAFE frame, zero-padded.
// Same interface as BleTransport for the Link: send(bytes), connected, 'chunk' events.
// Events: 'connected', 'disconnected', 'status' {detail:text}, 'chunk' {detail:Uint8Array}, 'written' {detail:Uint8Array}

export const C2_VENDOR_ID = 0x17a4;
export const DEFAULT_REPORTS = { 1: 20, 2: 120, 4: 62 };

/** Output report sizes {id: bytes} from WebHID collection info; falls back to the doc's table. */
export function reportSizes(collections) {
  const out = {};
  for (const c of collections ?? []) {
    for (const r of c.outputReports ?? []) {
      const bits = (r.items ?? []).reduce((n, it) => n + (it.reportSize ?? 0) * (it.reportCount ?? 0), 0);
      if (r.reportId != null && bits > 0) out[r.reportId] = Math.ceil(bits / 8);
    }
  }
  return Object.keys(out).length ? out : { ...DEFAULT_REPORTS };
}

/** Smallest report that fits len bytes → {id, size}; throws if none fits. */
export function pickReport(sizes, len) {
  const fit = Object.entries(sizes).map(([id, size]) => ({ id: Number(id), size })).filter(r => r.size >= len).sort((a, b) => a.size - b.size)[0];
  if (!fit) throw new Error(`Frame of ${len} bytes is larger than any HID report (${Object.values(sizes).join('/')} bytes)`);
  return fit;
}

/** Zero-pad bytes to the report size. */
export function padReport(bytes, size) {
  const out = new Uint8Array(size);
  out.set(bytes.subarray ? bytes : Uint8Array.from(bytes));
  return out;
}

export class HidTransport extends EventTarget {
  static supported() { return typeof navigator !== 'undefined' && !!navigator.hid; }

  constructor() {
    super();
    this.kind = 'hid';
    this.device = null;
    this.sizes = { ...DEFAULT_REPORTS };
    this.onInput = (e) => {
      const v = e.data;
      this.emit('chunk', new Uint8Array(v.buffer, v.byteOffset, v.byteLength).slice());
    };
    this.onHidDisconnect = (e) => { if (e.device === this.device) this.closed('USB device unplugged'); };
  }

  get connected() { return !!this.device?.opened; }
  get name() { return this.device?.productName || 'PM (USB)'; }
  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }

  async connect() {
    const [device] = await navigator.hid.requestDevice({ filters: [{ vendorId: C2_VENDOR_ID }] });
    if (!device) throw Object.assign(new Error('No device selected'), { name: 'NotFoundError' });
    this.device = device;
    this.emit('status', `Opening ${this.name}…`);
    if (!device.opened) await device.open();
    this.sizes = reportSizes(device.collections);
    device.addEventListener('inputreport', this.onInput);
    navigator.hid.addEventListener('disconnect', this.onHidDisconnect);
    this.emit('status', `Connected to ${this.name} over USB (reports ${Object.entries(this.sizes).map(([i, s]) => `#${i}:${s}B`).join(', ')})`);
    this.emit('connected');
  }

  async send(bytes) {
    if (!this.connected) throw new Error('Not connected');
    const { id, size } = pickReport(this.sizes, bytes.length);
    const report = padReport(bytes, size);
    await this.device.sendReport(id, report);
    this.emit('written', Uint8Array.of(id, ...report));
  }

  closed(reason) {
    this.device?.removeEventListener('inputreport', this.onInput);
    navigator.hid?.removeEventListener('disconnect', this.onHidDisconnect);
    this.emit('status', reason);
    this.emit('disconnected');
  }

  async disconnect() {
    try { await this.device?.close(); } catch { /* ignore */ }
    this.closed('Disconnected');
  }
}
