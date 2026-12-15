// Packet log: ring buffer + filterable view + export.
import { h, put, $, clear, download, copy, timeStr } from './dom.js';
import { hex } from '../csafe.js';
import { fieldsTable, responseTree, statusLine } from './tree.js';

export const KINDS = {
  tx: 'TX', rx: 'RX', ntf: 'Notify', wr: 'BLE write', junk: 'Junk', err: 'Error', info: 'Info',
};

export class LogStore extends EventTarget {
  constructor(max = 5000) { super(); this.max = max; this.entries = []; this.seq = 0; }
  add(e) {
    const entry = { id: ++this.seq, t: Date.now(), ...e };
    this.entries.push(entry);
    if (this.entries.length > this.max) this.entries.splice(0, this.entries.length - this.max);
    this.dispatchEvent(new CustomEvent('add', { detail: entry }));
    return entry;
  }
  clear() { this.entries = []; this.dispatchEvent(new Event('clear')); }
  setMax(n) { this.max = Math.max(100, n | 0); if (this.entries.length > this.max) this.entries.splice(0, this.entries.length - this.max); }
  toJSON() {
    return this.entries.map(e => ({
      id: e.id, time: new Date(e.t).toISOString(), kind: e.kind, channel: e.channel, label: e.label,
      hex: e.bytes ? hex(e.bytes) : undefined, contents: e.contents ? hex(e.contents) : undefined,
      status: e.status ?? undefined, errors: e.errors?.length ? e.errors : undefined, rtt: e.rtt ?? undefined,
      decoded: e.nodes ? simplifyNodes(e.nodes) : e.fields ? Object.fromEntries(e.fields.map(f => [f.name, f.text])) : undefined,
    }));
  }
  toCSV() {
    const rows = [['id', 'time', 'kind', 'channel', 'label', 'hex', 'errors']];
    for (const e of this.entries) rows.push([e.id, new Date(e.t).toISOString(), e.kind, e.channel ?? '', e.label ?? '', e.bytes ? hex(e.bytes) : '', (e.errors ?? []).join('; ')]);
    return rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
  }
}

function simplifyNodes(nodes) {
  return nodes.map(n => n.children
    ? { command: n.label, sub: simplifyNodes(n.children) }
    : { command: n.label, ...(n.note ? { note: n.note } : {}), ...(n.fields?.length ? { fields: Object.fromEntries(n.fields.map(f => [f.name, f.text])) } : {}), ...(n.extra ? { extra: n.extra } : {}) });
}

export function mountLog(root, store) {
  const show = new Set(['tx', 'rx', 'ntf', 'junk', 'err', 'info']);
  let paused = false;
  let query = '';
  let limit = 200;
  let pendingRender = false;

  const list = h('div', { class: 'log-list', role: 'log' });
  const count = h('span', { class: 'dim' });
  const pauseBtn = h('button', { class: 'btn small', onclick: () => { paused = !paused; pauseBtn.textContent = paused ? 'Resume' : 'Pause'; if (!paused) render(); } }, 'Pause');
  const kindToggles = Object.entries(KINDS).map(([k, label]) => h('label', { class: `kind-toggle k-${k}` },
    h('input', { type: 'checkbox', checked: show.has(k), onchange: (e) => { e.target.checked ? show.add(k) : show.delete(k); render(); } }), label));

  put(clear(root), 
    h('div', { class: 'toolbar' },
      h('input', { type: 'search', placeholder: 'Filter (text or hex)…', class: 'grow', oninput: (e) => { query = e.target.value.trim().toLowerCase(); render(); } }),
      pauseBtn,
      h('button', { class: 'btn small', onclick: () => store.clear() }, 'Clear'),
      h('button', { class: 'btn small', onclick: () => download(`pm5-log-${stamp()}.json`, JSON.stringify(store.toJSON(), null, 2)) }, 'JSON'),
      h('button', { class: 'btn small', onclick: () => download(`pm5-log-${stamp()}.csv`, store.toCSV(), 'text/csv') }, 'CSV')),
    h('div', { class: 'toolbar wrap' }, kindToggles, count),
    list,
    h('button', { class: 'btn small more', onclick: () => { limit += 200; render(); } }, 'Show older'));

  const matches = (e) => {
    if (!show.has(e.kind)) return false;
    if (!query) return true;
    const hay = `${e.label ?? ''} ${e.channel ?? ''} ${e.bytes ? hex(e.bytes) : ''} ${e.bytes ? hex(e.bytes, '') : ''}`.toLowerCase();
    return hay.includes(query);
  };

  function render() {
    pendingRender = false;
    const rows = [];
    for (let i = store.entries.length - 1; i >= 0 && rows.length < limit; i--) {
      const e = store.entries[i];
      if (matches(e)) rows.push(row(e));
    }
    put(clear(list), ...rows);
    count.textContent = `${store.entries.length} entries`;
  }

  const schedule = () => {
    if (paused || pendingRender || root.hidden) return;
    pendingRender = true;
    requestAnimationFrame(render);
  };
  store.addEventListener('add', schedule);
  store.addEventListener('clear', render);
  render();
  return { render };
}

const stamp = () => new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

function row(e) {
  const summary = h('div', { class: 'log-sum' },
    h('span', { class: 'mono dim' }, timeStr(e.t)),
    h('span', { class: `kind k-${e.kind}` }, KINDS[e.kind] ?? e.kind),
    e.channel ? h('span', { class: 'chan' }, e.channel) : null,
    h('span', { class: 'lbl' }, e.label ?? ''),
    e.rtt != null ? h('span', { class: 'dim' }, `${e.rtt} ms`) : null,
    e.errors?.length ? h('span', { class: 'chip bad' }, '!') : null);
  const bytesLine = e.bytes ? h('div', { class: 'mono bytes' }, hex(e.bytes)) : null;
  const el = h('div', { class: `log-row k-${e.kind}` }, summary, bytesLine);
  let open = false, detail = null;
  el.addEventListener('click', (ev) => {
    if (ev.target.closest('button')) return;
    open = !open;
    if (open) {
      detail = h('div', { class: 'log-detail' },
        e.contents ? h('div', {}, h('b', {}, 'Unstuffed contents: '), h('span', { class: 'mono' }, hex(e.contents))) : null,
        e.extended ? h('div', {}, `Extended frame: dst ${e.dst}, src ${e.src}`) : null,
        e.errors?.length ? h('ul', { class: 'errors' }, e.errors.map(x => h('li', {}, x))) : null,
        statusLine(e.status),
        responseTree(e.nodes),
        fieldsTable(e.fields, e.extra),
        e.note ? h('div', { class: 'dim' }, e.note) : null,
        e.bytes ? h('button', { class: 'btn small', onclick: () => copy(hex(e.bytes)) }, 'Copy hex') : null);
      put(el, detail);
    } else detail?.remove();
  });
  return el;
}
