// Transport-agnostic CSAFE link: one frame in flight, response-or-timeout, minimum inter-frame gap.
// A transport must provide: send(bytes) (async), connected (bool), and emit 'chunk' events with
// incoming CSAFE bytes. BLE does this today; a WebHID transport can be dropped in later.
//
// Events: 'tx' {bytes, meta}, 'rx' {bytes, decoded, request}, 'timeout' {request}, 'junk' {bytes, reason}, 'busy' {pending}
import { FrameParser, decodeFrame, splitResponse } from './csafe.js';
import { expectsData } from './commands.js';

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

export class Link extends EventTarget {
  constructor() {
    super();
    this.transport = null;
    this.timeoutMs = 1000;
    this.gapMs = 50;
    this.queue = [];
    this.inflight = null;
    this.lastTx = 0;
    this.running = false;
    this.parser = new FrameParser(
      (f) => this.onFrame(f),
      (bytes, reason) => this.emit('junk', { bytes: Uint8Array.from(bytes), reason }),
    );
    this.onChunk = (e) => this.parser.push(e.detail);
  }

  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }

  attach(transport) {
    if (this.transport) this.transport.removeEventListener('chunk', this.onChunk);
    this.transport = transport;
    this.parser.reset();
    if (transport) transport.addEventListener('chunk', this.onChunk);
  }

  get connected() { return !!this.transport?.connected; }
  get pending() { return this.queue.length + (this.inflight ? 1 : 0); }

  /**
   * Queue a wire frame. Resolves with {frame, decoded, split} or {timeout:true}.
   * meta is carried through to events (e.g. {label, commands}).
   * opts.expectResponse=false sends and resolves immediately after the gap.
   */
  request(bytes, meta = {}, opts = {}) {
    return new Promise((resolve, reject) => {
      this.queue.push({ bytes: Uint8Array.from(bytes), meta, resolve, reject, expectResponse: opts.expectResponse !== false, timeoutMs: opts.timeoutMs });
      this.emit('busy', { pending: this.pending });
      this.pump();
    });
  }

  clearQueue() {
    for (const q of this.queue) q.resolve({ cancelled: true });
    this.queue = [];
    this.emit('busy', { pending: this.pending });
  }

  async pump() {
    if (this.running) return;
    this.running = true;
    try {
      while (this.queue.length) {
        const req = this.queue.shift();
        if (!this.connected) { req.reject(new Error('Not connected')); continue; }
        const wait = this.lastTx + this.gapMs - performance.now();
        if (wait > 0) await sleep(wait);
        this.inflight = req;
        req.t0 = performance.now();
        const done = new Promise((res) => { req.done = res; });
        this.emit('tx', { bytes: req.bytes, meta: req.meta, t: Date.now() });
        try {
          await this.transport.send(req.bytes);
        } catch (e) {
          this.inflight = null;
          req.reject(e);
          continue;
        }
        this.lastTx = performance.now();
        if (!req.expectResponse) { this.inflight = null; req.resolve({ sent: true }); continue; }
        const timer = setTimeout(() => req.done({ timeout: true }), req.timeoutMs ?? this.timeoutMs);
        const result = await done;
        clearTimeout(timer);
        this.inflight = null;
        if (result.timeout) this.emit('timeout', { request: req.meta, bytes: req.bytes, ms: req.timeoutMs ?? this.timeoutMs });
        req.resolve(result);
        this.emit('busy', { pending: this.pending });
      }
    } finally {
      this.running = false;
      this.emit('busy', { pending: this.pending });
    }
  }

  onFrame(frame) {
    const decoded = decodeFrame(frame);
    const split = decoded.contents.length ? splitResponse(decoded.contents, expectsData) : null;
    const req = this.inflight;
    const rtt = req ? Math.round(performance.now() - req.t0) : null;
    this.emit('rx', { bytes: frame, decoded, split, request: req?.meta ?? null, rtt, t: Date.now() });
    if (req?.done) req.done({ frame, decoded, split, rtt });
  }
}
