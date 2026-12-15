// Packet composer: catalog builder, raw hex, presets, saved packets.
import { h, put, $, clear, toast, copy, hx } from './dom.js';
import { CATALOG, lookup } from '../commands.js';
import { buildFrame, parseHex, hex, MAX_FRAME, decodeFrame, checksum } from '../csafe.js';
import { buildContents, describeResponse } from '../proto.js';
import { PRESETS } from '../presets.js';
import * as E from '../enums.js';
import { responseTree, statusLine } from './tree.js';

const SAVED_KEY = 'pm5.saved';
const WRAPPER_OPTS = [['auto', 'Auto'], [0x1a, '0x1A user cfg1 (LE)'], [0x76, '0x76 set cfg'], [0x77, '0x77 set data'], [0x7e, '0x7E get cfg'], [0x7f, '0x7F get data']];
const SCREEN_VALUE_BY_TYPE = { 1: E.SCREEN_VALUE_WORKOUT, 2: E.SCREEN_VALUE_RACE, 3: E.SCREEN_VALUE_CSAFE };

const groupOf = (c) => c.ns === 'public'
  ? (c.kind === 'wrapper' ? 'Public wrappers' : c.id >= 0x80 ? 'Public short' : 'Public long')
  : c.kind === 'get' ? (c.wrapper === 0x7e ? 'PM get config' : 'PM get data') : (c.wrapper === 0x76 ? 'PM set config' : 'PM set data');

export function mountComposer(root, { link, settings, log }) {
  let items = [];
  let frameOpts = { extended: false, dst: 0xfd, src: 0x00 };
  let repeatTimer = null;

  const itemsBox = h('div', { class: 'items' });
  const preview = h('div', { class: 'preview' });
  const resultBox = h('div', { class: 'result' });
  const picker = buildPicker((cmd) => { items.push(newItem(cmd)); renderItems(); picker.close(); });
  const repeatMs = h('input', { type: 'number', min: 50, step: 50, value: 1000, class: 'w6' });
  const repeatBtn = h('button', { class: 'btn', onclick: () => toggleRepeat() }, 'Repeat');

  // ---------- builder ----------
  function newItem(cmd) {
    return { ns: cmd.ns, id: cmd.id, wrapper: 'auto', values: cmd.args.map(f => f.def ?? (f.type === 'ascii' ? '' : f.type === 'bytes' ? '' : 0)) };
  }

  function renderItems() {
    clear(itemsBox);
    if (!items.length) put(itemsBox, h('p', { class: 'dim' }, 'No commands yet. Add one, or load a preset below.'));
    items.forEach((it, idx) => put(itemsBox, itemCard(it, idx)));
    renderPreview();
  }

  function itemCard(it, idx) {
    const cmd = lookup(it.ns, it.id);
    const card = h('div', { class: 'card item' },
      h('div', { class: 'item-head' },
        h('span', { class: 'mono cmd' }, hx(it.id)),
        h('span', { class: 'cmd-name' }, cmd?.name ?? 'Unknown'),
        cmd?.notImpl ? h('span', { class: 'chip warn' }, 'not implemented') : null,
        cmd?.confirm ? h('span', { class: 'chip warn' }, 'writes') : null,
        h('span', { class: 'grow' }),
        h('button', { class: 'icon', title: 'Move up', disabled: idx === 0, onclick: () => { [items[idx - 1], items[idx]] = [items[idx], items[idx - 1]]; renderItems(); } }, '↑'),
        h('button', { class: 'icon', title: 'Move down', disabled: idx === items.length - 1, onclick: () => { [items[idx + 1], items[idx]] = [items[idx], items[idx + 1]]; renderItems(); } }, '↓'),
        h('button', { class: 'icon', title: 'Remove', onclick: () => { items.splice(idx, 1); renderItems(); } }, '✕')),
      cmd?.danger ? h('div', { class: 'danger' }, '⚠ ' + cmd.danger) : null,
      cmd?.desc ? h('div', { class: 'dim' }, cmd.desc) : null);
    if (it.ns === 'pm') {
      put(card, h('label', { class: 'field' }, h('span', {}, 'Wrapper'),
        h('select', { onchange: (e) => { it.wrapper = e.target.value === 'auto' ? 'auto' : Number(e.target.value); renderPreview(); } },
          WRAPPER_OPTS.map(([v, l]) => h('option', { value: v, selected: String(it.wrapper) === String(v) }, v === 'auto' ? `Auto (${hx(cmd?.wrapper ?? 0x7e)})` : l)))));
    }
    (cmd?.args ?? []).forEach((f, i) => put(card, argInput(it, cmd, f, i)));
    return card;
  }

  function argInput(it, cmd, f, i) {
    const set = (v) => { it.values[i] = v; renderPreview(); };
    let table = f.enum;
    if (f.enumBy !== undefined) table = SCREEN_VALUE_BY_TYPE[it.values[f.enumBy]];
    let input;
    if (f.type === 'ascii') {
      input = h('input', { type: 'text', value: it.values[i] ?? '', maxLength: f.size ?? 32, oninput: (e) => set(e.target.value) });
    } else if (f.type === 'bytes') {
      input = h('input', { type: 'text', class: 'mono', placeholder: `hex${f.size ? `, ${f.size} bytes (zero-padded)` : ''}`, value: it.values[i] ?? '',
        oninput: (e) => set(e.target.value) });
    } else {
      const num = h('input', { type: 'text', inputMode: 'numeric', class: 'mono w8', value: it.values[i] ?? 0,
        oninput: (e) => { set(parseNum(e.target.value)); if (sel) sel.value = String(parseNum(e.target.value)); } });
      let sel = null;
      if (table) {
        sel = h('select', { onchange: (e) => { num.value = e.target.value; set(Number(e.target.value)); if (f === cmd.args[0] && cmd.args.some(a => a.enumBy === 0)) renderItems(); } },
          h('option', { value: '' }, '—'),
          Object.entries(table).map(([v, l]) => h('option', { value: v, selected: Number(v) === Number(it.values[i]) }, `${l} (${v})`)));
      }
      input = h('div', { class: 'row' }, num, sel);
    }
    const sz = f.type === 'uint' || f.type === 'float' ? `${f.size}B` : f.size ? `${f.size}B` : 'var';
    return h('label', { class: 'field' }, h('span', {}, f.name, h('small', { class: 'dim' }, ` ${sz}${f.unit ? ', ' + f.unit : ''}`)), input);
  }

  function materialize() {
    // convert string inputs (hex for bytes) to encoder values
    return items.map(it => {
      const cmd = lookup(it.ns, it.id);
      const values = (cmd?.args ?? []).map((f, i) => {
        const v = it.values[i];
        if (f.type === 'bytes') return Array.from(parseHex(String(v ?? '')));
        if (f.type === 'ascii') return String(v ?? '');
        return parseNum(v);
      });
      return { ...it, values };
    });
  }

  function currentFrame() {
    const mat = materialize();
    const b = buildContents(mat);
    return { ...b, frame: buildFrame(b.contents, frameOpts), mat };
  }

  function renderPreview() {
    clear(preview);
    if (!items.length) return;
    try {
      const { contents, frame, mat } = currentFrame();
      const warn = [];
      if (frame.length > MAX_FRAME) warn.push(`Frame is ${frame.length} bytes, PM maximum is ${MAX_FRAME}. The PM will likely reject it.`);
      if (mat.some(m => lookup(m.ns, m.id)?.notImpl)) warn.push('Contains commands the doc marks as not implemented.');
      if (mat.some(m => m.ns === 'public') && mat.some(m => m.ns === 'pm' && (m.wrapper === 'auto' ? lookup('pm', m.id)?.wrapper : m.wrapper) !== 0x1a))
        warn.push('Mixes public and proprietary commands; the doc says not to mix the two protocols.');
      put(preview, 
        h('div', { class: 'kv' }, h('b', {}, 'Contents '), h('span', { class: 'dim' }, `(${contents.length} B)`)),
        h('div', { class: 'mono bytes' }, hex(contents)),
        h('div', { class: 'kv' }, h('b', {}, 'Wire frame '), h('span', { class: 'dim' }, `(${frame.length} B, checksum ${hx(checksum(contents))})`)),
        h('div', { class: 'mono bytes big' }, hex(frame)),
        warn.map(w => h('div', { class: 'warn' }, '⚠ ' + w)),
        h('div', { class: 'row' },
          h('button', { class: 'btn primary', onclick: () => sendBuilt() }, 'Send'),
          repeatMs, h('span', { class: 'dim' }, 'ms'), repeatBtn,
          h('button', { class: 'btn', onclick: () => copy(hex(frame)) }, 'Copy'),
          h('button', { class: 'btn', onclick: () => { rawText.value = hex(frame); rawMode.value = 'exact'; renderRaw(); toast('Copied into Raw (exact mode)'); } }, '→ Raw'),
          h('button', { class: 'btn', onclick: () => saveCurrent() }, 'Save')));
    } catch (e) {
      put(preview, h('div', { class: 'warn' }, '⚠ ' + e.message));
    }
  }

  async function confirmIfNeeded(mat) {
    if (!settings.confirmWrites) return true;
    const risky = mat.map(m => lookup(m.ns, m.id)).filter(c => c?.confirm);
    if (!risky.length) return true;
    return window.confirm(`This packet changes PM state/config:\n\n${risky.map(c => '• ' + c.name + (c.danger ? `\n   ⚠ ${c.danger}` : '')).join('\n')}\n\nSend it?`);
  }

  async function sendBuilt(fromRepeat = false) {
    if (!link.connected) { toast('Not connected', 'warn'); stopRepeat(); return; }
    let built;
    try { built = currentFrame(); } catch (e) { toast(e.message, 'bad'); stopRepeat(); return; }
    if (!fromRepeat && !(await confirmIfNeeded(built.mat))) return;
    const label = built.mat.map(m => lookup(m.ns, m.id)?.name ?? hx(m.id)).join(' + ');
    const res = await link.request(built.frame, { label, plan: built.plan }).catch(e => ({ error: e }));
    showResult(res, built.plan);
  }

  function showResult(res, plan) {
    clear(resultBox);
    if (res.error) { put(resultBox, h('div', { class: 'warn' }, res.error.message)); return; }
    if (res.timeout) { put(resultBox, h('div', { class: 'warn' }, 'No response (timeout).')); return; }
    if (res.sent) { put(resultBox, h('div', { class: 'dim' }, 'Sent (not waiting for a response).')); return; }
    if (res.cancelled) return;
    const nodes = res.split ? describeResponse(res.split, plan) : [];
    put(resultBox, 
      h('div', { class: 'kv' }, h('b', {}, 'Response '), h('span', { class: 'dim' }, `${res.rtt} ms`)),
      h('div', { class: 'mono bytes' }, hex(res.frame)),
      res.decoded.errors.length ? h('ul', { class: 'errors' }, res.decoded.errors.map(e => h('li', {}, e))) : null,
      res.split?.errors?.length ? h('ul', { class: 'errors' }, res.split.errors.map(e => h('li', {}, e))) : null,
      statusLine(res.split?.status), responseTree(nodes));
  }

  function toggleRepeat() { repeatTimer ? stopRepeat() : startRepeat(); }
  async function startRepeat() {
    if (!link.connected) { toast('Not connected', 'warn'); return; }
    let built;
    try { built = currentFrame(); } catch (e) { toast(e.message, 'bad'); return; }
    if (!(await confirmIfNeeded(built.mat))) return;
    repeatBtn.textContent = 'Stop';
    repeatBtn.classList.add('active');
    const loop = async () => {
      if (!repeatTimer) return;
      const t0 = performance.now();
      await sendBuilt(true);
      const wait = Math.max(0, Number(repeatMs.value || 1000) - (performance.now() - t0));
      if (repeatTimer) repeatTimer = setTimeout(loop, wait);
    };
    repeatTimer = setTimeout(loop, 0);
  }
  function stopRepeat() { clearTimeout(repeatTimer); repeatTimer = null; repeatBtn.textContent = 'Repeat'; repeatBtn.classList.remove('active'); }

  // ---------- raw ----------
  const rawText = h('textarea', { class: 'mono', rows: 3, placeholder: 'e.g. F1 80 80 F2   or contents only: 7E 01 97', oninput: () => renderRaw() });
  const rawMode = h('select', { onchange: () => renderRaw() },
    h('option', { value: 'auto' }, 'Auto-frame: I typed contents; add start/checksum/stuffing/stop'),
    h('option', { value: 'exact' }, 'Exact: send these bytes untouched'));
  const rawExpect = h('input', { type: 'checkbox', checked: true });
  const rawPreview = h('div', { class: 'preview' });

  function rawBytes() {
    const b = Array.from(parseHex(rawText.value));
    return rawMode.value === 'exact' ? Uint8Array.from(b) : buildFrame(b, frameOpts);
  }
  function renderRaw() {
    clear(rawPreview);
    if (!rawText.value.trim()) return;
    try {
      const bytes = rawBytes();
      const d = decodeFrame(bytes);
      const notes = [];
      if (bytes[0] !== 0xf1 && bytes[0] !== 0xf0) notes.push('Does not start with a start flag (F0/F1).');
      if (bytes.at(-1) !== 0xf2) notes.push('Does not end with the stop flag (F2).');
      if (d.errors.length && rawMode.value === 'exact') notes.push(...d.errors);
      if (bytes.length > MAX_FRAME) notes.push(`${bytes.length} bytes > ${MAX_FRAME} max.`);
      put(rawPreview, 
        h('div', { class: 'kv' }, h('b', {}, 'Will send '), h('span', { class: 'dim' }, `(${bytes.length} B)`)),
        h('div', { class: 'mono bytes big' }, hex(bytes)),
        notes.map(n => h('div', { class: 'warn' }, '⚠ ' + n)),
        d.contents.length ? h('div', { class: 'dim' }, 'Contents: ', h('span', { class: 'mono' }, hex(d.contents))) : null);
    } catch (e) { put(rawPreview, h('div', { class: 'warn' }, '⚠ ' + e.message)); }
  }
  async function sendRaw() {
    if (!link.connected) { toast('Not connected', 'warn'); return; }
    let bytes;
    try { bytes = rawBytes(); } catch (e) { toast(e.message, 'bad'); return; }
    const res = await link.request(bytes, { label: `Raw (${rawMode.value})` }, { expectResponse: rawExpect.checked }).catch(e => ({ error: e }));
    // decode with best-effort plan (no request plan for raw)
    showResult(res, null);
  }

  // ---------- presets & saved ----------
  const savedBox = h('div', { class: 'saved' });
  function loadSaved() { try { return JSON.parse(localStorage.getItem(SAVED_KEY) ?? '[]'); } catch { return []; } }
  function storeSaved(list) { localStorage.setItem(SAVED_KEY, JSON.stringify(list)); renderSaved(); }
  function saveCurrent() {
    const name = prompt('Name for this packet:', items.map(i => lookup(i.ns, i.id)?.name.replace(/^CSAFE_(PM_)?/, '')).join(' + ').slice(0, 60));
    if (!name) return;
    storeSaved([...loadSaved(), { name, items: structuredClone(items), frameOpts: { ...frameOpts } }]);
    toast('Saved');
  }
  function saveRaw() {
    const name = prompt('Name for this raw packet:');
    if (!name) return;
    storeSaved([...loadSaved(), { name, raw: rawText.value, mode: rawMode.value }]);
  }
  function renderSaved() {
    const list = loadSaved();
    put(clear(savedBox), list.length ? null : h('p', { class: 'dim' }, 'Nothing saved yet.'),
      list.map((s, i) => h('div', { class: 'saved-row' },
        h('button', { class: 'btn small grow left', onclick: () => {
          if (s.raw != null) { rawText.value = s.raw; rawMode.value = s.mode; renderRaw(); toast(`Loaded "${s.name}" into Raw`); }
          else { items = structuredClone(s.items); frameOpts = { ...frameOpts, ...s.frameOpts }; syncFrameOpts(); renderItems(); toast(`Loaded "${s.name}"`); }
        } }, s.raw != null ? `⌨ ${s.name}` : s.name),
        h('button', { class: 'icon', title: 'Delete', onclick: () => { if (confirm(`Delete "${s.name}"?`)) { list.splice(i, 1); storeSaved(list); } } }, '✕'))));
  }

  const presetsBox = h('div', { class: 'presets' });
  const groups = [...new Set(PRESETS.map(p => p.group))];
  put(presetsBox, groups.map(g => h('details', { class: 'preset-group' }, h('summary', {}, g),
    PRESETS.filter(p => p.group === g).map(p => h('button', { class: 'btn small left', onclick: () => {
      items = p.items.map(it => {
        const cmd = lookup(it.ns, it.id);
        const values = cmd.args.map((f, i) => it.values?.[i] ?? f.def ?? (f.type === 'ascii' ? '' : f.type === 'bytes' ? '' : 0));
        return { ns: it.ns, id: it.id, wrapper: it.wrapper ?? 'auto', values };
      });
      renderItems();
      toast(`Loaded preset: ${p.name}`);
      itemsBox.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    } }, p.name)))));

  // ---------- frame options ----------
  const extChk = h('input', { type: 'checkbox', onchange: (e) => { frameOpts.extended = e.target.checked; addrRow.hidden = !e.target.checked; renderPreview(); renderRaw(); } });
  const dstIn = h('input', { type: 'text', class: 'mono w6', value: '0xFD', oninput: (e) => { frameOpts.dst = parseNum(e.target.value) & 0xff; renderPreview(); renderRaw(); } });
  const srcIn = h('input', { type: 'text', class: 'mono w6', value: '0x00', oninput: (e) => { frameOpts.src = parseNum(e.target.value) & 0xff; renderPreview(); renderRaw(); } });
  const addrRow = h('div', { class: 'row', hidden: true }, h('span', {}, 'Dst'), dstIn, h('span', {}, 'Src'), srcIn, h('span', { class: 'dim' }, '00 host, FD default PM, FF broadcast'));
  function syncFrameOpts() { extChk.checked = frameOpts.extended; addrRow.hidden = !frameOpts.extended; dstIn.value = hx(frameOpts.dst); srcIn.value = hx(frameOpts.src); }

  put(clear(root), 
    h('section', { class: 'card' },
      h('h2', {}, 'Build a packet'),
      h('div', { class: 'row' },
        h('button', { class: 'btn primary', onclick: () => picker.open() }, '+ Add command'),
        h('button', { class: 'btn', onclick: () => { items = []; renderItems(); } }, 'Clear'),
        h('label', { class: 'check' }, extChk, 'Extended frame')),
      addrRow, picker.el, itemsBox, preview),
    h('section', { class: 'card' }, h('h2', {}, 'Last response'), resultBox),
    h('section', { class: 'card' },
      h('h2', {}, 'Raw hex'),
      rawText, rawMode,
      h('label', { class: 'check' }, rawExpect, 'Wait for a response'),
      h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: sendRaw }, 'Send raw'), h('button', { class: 'btn', onclick: saveRaw }, 'Save')),
      rawPreview),
    h('section', { class: 'card' }, h('h2', {}, 'Presets'), h('p', { class: 'dim' }, 'From the doc\'s sample workouts. Tap one to load it into the builder.'), presetsBox),
    h('section', { class: 'card' }, h('h2', {}, 'Saved packets'), savedBox));
  renderItems();
  renderSaved();
  return { stopRepeat };
}

function buildPicker(onPick) {
  const search = h('input', { type: 'search', placeholder: 'Search by name or hex id (e.g. "battery", "0x97")…', class: 'grow' });
  const showNotImpl = h('input', { type: 'checkbox' });
  const list = h('div', { class: 'picker-list' });
  const el = h('div', { class: 'picker card', hidden: true },
    h('div', { class: 'row' }, search, h('button', { class: 'icon', onclick: () => close() }, '✕')),
    h('label', { class: 'check' }, showNotImpl, 'Show commands marked "not implemented"'),
    list);
  const render = () => {
    const q = search.value.trim().toLowerCase().replace(/^0x/, '');
    const groups = new Map();
    for (const c of CATALOG) {
      if (c.kind === 'wrapper') continue;
      if (c.notImpl && !showNotImpl.checked) continue;
      const idHex = c.id.toString(16).padStart(2, '0');
      if (q && !c.name.toLowerCase().includes(q) && idHex !== q && !(c.desc ?? '').toLowerCase().includes(q)) continue;
      const g = groupOf(c);
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(c);
    }
    put(clear(list), [...groups].map(([g, cmds]) => h('div', {},
      h('h4', {}, g),
      cmds.map(c => h('button', { class: `pick ${c.notImpl ? 'dim' : ''}`, onclick: () => onPick(c) },
        h('span', { class: 'mono' }, hx(c.id)), ' ', c.name.replace(/^CSAFE_/, ''), c.confirm ? ' ✎' : '')))));
  };
  search.addEventListener('input', render);
  showNotImpl.addEventListener('change', render);
  const open = () => { el.hidden = false; render(); search.focus(); };
  const close = () => { el.hidden = true; search.value = ''; };
  return { el, open, close };
}

export function parseNum(v) {
  if (typeof v === 'number') return v;
  const s = String(v ?? '').trim();
  if (!s) return 0;
  const n = /^0x/i.test(s) ? parseInt(s, 16) : /^[0-9a-f]+h$/i.test(s) ? parseInt(s, 16) : Number(s);
  return Number.isFinite(n) ? n : 0;
}
