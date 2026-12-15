// Web Bluetooth transport for the PM5.
// Events: 'connected', 'disconnected', 'status' {detail:text}, 'chunk' {detail:Uint8Array} (raw CSAFE bytes from PM),
//         'notify' {detail:{id, data:Uint8Array}}, 'written' {detail:Uint8Array} (each ≤20-byte write)
import { SERVICES, uuid, DEVINFO_CHARS, NOTIFY_CHARS, decodeDevInfo } from '../ble-decoders.js';

const CHUNK = 20;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

export class BleTransport extends EventTarget {
  static supported() { return typeof navigator !== 'undefined' && !!navigator.bluetooth; }
  static async available() {
    if (!this.supported()) return false;
    try { return navigator.bluetooth.getAvailability ? await navigator.bluetooth.getAvailability() : true; } catch { return true; }
  }

  constructor() {
    super();
    this.kind = 'ble';
    this.device = null;
    this.server = null;
    this.svc = {};
    this.chars = new Map(); // id → characteristic
    this.notifying = new Set();
    this.wantNotify = new Set();
    this.autoReconnect = true;
    this.userDisconnect = false;
    this.gattQueue = Promise.resolve(); // serialize GATT ops (Android is picky)
    this.onNotify = this.onNotify.bind(this);
    this.onDisconnected = this.onDisconnected.bind(this);
  }

  get connected() { return !!this.server?.connected; }
  get name() { return this.device?.name ?? 'PM5'; }

  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  status(text) { this.emit('status', text); }

  /** Serialize GATT operations so only one is outstanding at a time. */
  gatt(fn) {
    const p = this.gattQueue.then(fn, fn);
    this.gattQueue = p.catch(() => {});
    return p;
  }

  async connect({ acceptAll = false } = {}) {
    const optionalServices = Object.values(SERVICES);
    const opts = acceptAll
      ? { acceptAllDevices: true, optionalServices }
      : { filters: [{ services: [SERVICES.discovery] }, { namePrefix: 'PM5' }], optionalServices };
    this.device = await navigator.bluetooth.requestDevice(opts);
    this.device.addEventListener('gattserverdisconnected', this.onDisconnected);
    this.userDisconnect = false;
    await this.openGatt();
  }

  async openGatt() {
    this.status(`Connecting to ${this.name}…`);
    this.server = await this.device.gatt.connect();
    this.svc = {};
    this.chars.clear();
    this.notifying.clear();
    for (const [key, u] of Object.entries(SERVICES)) {
      if (key === 'discovery') continue;
      try { this.svc[key] = await this.server.getPrimaryService(u); } catch { /* not present on this firmware */ }
    }
    if (!this.svc.control) throw new Error('PM control service (CE060020) not found — is this a PM5?');
    for (const svc of Object.values(this.svc)) {
      let list = [];
      try { list = await svc.getCharacteristics(); } catch { /* ignore */ }
      for (const ch of list) {
        const m = /^ce06([0-9a-f]{4})-/.exec(ch.uuid);
        if (m) this.chars.set(parseInt(m[1], 16), ch);
      }
    }
    const tx = this.chars.get(0x22);
    if (!tx) throw new Error('CSAFE transmit characteristic (CE060022) missing');
    tx.addEventListener('characteristicvaluechanged', (e) => {
      const v = e.target.value;
      this.emit('chunk', new Uint8Array(v.buffer, v.byteOffset, v.byteLength).slice());
    });
    await this.gatt(() => tx.startNotifications());
    // restore any notifications the user had selected (reconnect case)
    for (const id of this.wantNotify) await this.setNotify(id, true).catch(() => {});
    this.status(`Connected to ${this.name}`);
    this.emit('connected');
  }

  onDisconnected() {
    this.notifying.clear();
    this.emit('disconnected');
    if (this.userDisconnect || !this.autoReconnect) { this.status('Disconnected'); return; }
    this.reconnectLoop();
  }

  async reconnectLoop() {
    for (let attempt = 1; attempt <= 5 && !this.userDisconnect; attempt++) {
      this.status(`Connection lost — reconnecting (attempt ${attempt}/5)…`);
      await sleep(1000 * attempt);
      try { await this.openGatt(); return; } catch (e) { this.status(`Reconnect failed: ${e.message}`); }
    }
    this.status('Disconnected (gave up reconnecting)');
  }

  async disconnect() {
    this.userDisconnect = true;
    try { this.device?.gatt?.disconnect(); } catch { /* ignore */ }
  }

  has(id) { return this.chars.has(id); }

  /** Write CSAFE bytes to the PM receive characteristic in ≤20-byte chunks. */
  async send(bytes) {
    const rx = this.chars.get(0x21);
    if (!rx || !this.connected) throw new Error('Not connected');
    for (let i = 0; i < bytes.length; i += CHUNK) {
      const part = bytes.slice(i, i + CHUNK);
      await this.gatt(() => (rx.writeValueWithResponse ? rx.writeValueWithResponse(part) : rx.writeValue(part)));
      this.emit('written', part);
    }
  }

  onNotify(e) {
    const ch = e.target;
    const id = parseInt(/^ce06([0-9a-f]{4})-/.exec(ch.uuid)[1], 16);
    const v = ch.value;
    this.emit('notify', { id, data: new Uint8Array(v.buffer, v.byteOffset, v.byteLength).slice() });
  }

  async setNotify(id, on) {
    if (on) this.wantNotify.add(id); else this.wantNotify.delete(id);
    const ch = this.chars.get(id);
    if (!ch || !this.connected) return false;
    if (on && !this.notifying.has(id)) {
      ch.addEventListener('characteristicvaluechanged', this.onNotify);
      await this.gatt(() => ch.startNotifications());
      this.notifying.add(id);
    } else if (!on && this.notifying.has(id)) {
      ch.removeEventListener('characteristicvaluechanged', this.onNotify);
      await this.gatt(() => ch.stopNotifications()).catch(() => {});
      this.notifying.delete(id);
    }
    return true;
  }

  availableNotifyChars() { return NOTIFY_CHARS.filter(id => this.chars.has(id)); }

  async readSampleRate() {
    const ch = this.chars.get(0x34);
    if (!ch) return null;
    const v = await this.gatt(() => ch.readValue());
    return v.getUint8(0);
  }

  async writeSampleRate(rate) {
    const ch = this.chars.get(0x34);
    if (!ch) throw new Error('Sample-rate characteristic (0x0034) not available');
    await this.gatt(() => ch.writeValue(Uint8Array.of(rate)));
  }

  async readDevInfo() {
    const out = [];
    for (const d of DEVINFO_CHARS) {
      const ch = this.chars.get(d.id);
      if (!ch) { out.push({ ...d, value: '(not present)' }); continue; }
      try {
        const v = await this.gatt(() => ch.readValue());
        out.push({ ...d, value: decodeDevInfo(d, v), raw: new Uint8Array(v.buffer, v.byteOffset, v.byteLength).slice() });
      } catch (e) { out.push({ ...d, value: `(error: ${e.message})` }); }
    }
    // also the GAP device name
    out.unshift({ id: 0x2a00, name: 'Device name', value: this.device?.name ?? '' });
    return out;
  }

  /** Raw read of any ce06xxxx characteristic (for the "all characteristics" view). */
  async readRaw(id) {
    const ch = this.chars.get(id);
    if (!ch) throw new Error('No such characteristic');
    const v = await this.gatt(() => ch.readValue());
    return new Uint8Array(v.buffer, v.byteOffset, v.byteLength).slice();
  }

  async writeRaw(id, bytes) {
    const ch = this.chars.get(id);
    if (!ch) throw new Error('No such characteristic');
    await this.gatt(() => ch.writeValue(Uint8Array.from(bytes)));
  }

  listChars() {
    return [...this.chars.entries()].sort((a, b) => a[0] - b[0]).map(([id, ch]) => ({ id, uuid: ch.uuid, props: Object.entries({
      read: ch.properties.read, write: ch.properties.write, writeNR: ch.properties.writeWithoutResponse,
      notify: ch.properties.notify, indicate: ch.properties.indicate,
    }).filter(([, v]) => v).map(([k]) => k) }));
  }
}
