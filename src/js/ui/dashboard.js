// Live dashboard: BLE notifications → tiles + per-characteristic panels + force curve; optional CSAFE polling.
import { h, put, $, clear, toast, timeStr, hx } from './dom.js';
import { fmtTime } from '../commands.js';
import { charName, SAMPLE_RATES, ForceCurveAssembler } from '../ble-decoders.js';
import { fieldsTable } from './tree.js';
import { query } from '../proto.js';
import * as E from '../enums.js';

const T = (key, label, fmt, unit) => ({ key, label, fmt, unit });
const TILES = [
  T('elapsed', 'Elapsed', 'time'), T('distance', 'Distance', 'int', 'm'), T('pace', 'Pace /500m', 'time'),
  T('avgPace', 'Avg pace', 'time'), T('strokeRate', 'Stroke rate', 'int', 'spm'), T('heartRate', 'Heart rate', 'int', 'bpm'),
  T('strokePower', 'Power', 'int', 'W'), T('avgPower', 'Avg power', 'int', 'W'), T('totalCalories', 'Calories', 'int', 'cal'),
  T('strokeCalories', 'Cal/hr', 'int'), T('dragFactor', 'Drag factor', 'int'), T('strokeCount', 'Strokes', 'int'),
  T('speed', 'Speed', 'n2', 'm/s'), T('driveLength', 'Drive length', 'n2', 'm'), T('driveTime', 'Drive time', 'n2', 's'),
  T('recoveryTime', 'Recovery', 'n2', 's'), T('strokeDistance', 'Stroke dist', 'n2', 'm'), T('peakForce', 'Peak force', 'n1', 'lbf'),
  T('avgForce', 'Avg force', 'n1', 'lbf'), T('workPerStroke', 'Work/stroke', 'n1', 'J'), T('projectedWorkTime', 'Projected time', 'time'),
  T('projectedWorkDistance', 'Projected dist', 'int', 'm'), T('restTime', 'Rest time', 'time'), T('restDistance', 'Rest dist', 'int', 'm'),
  T('intervalCount', 'Interval #', 'int'), T('splitAvgPace', 'Split avg pace', 'time'), T('splitAvgPower', 'Split avg power', 'int', 'W'),
  T('lastSplitTime', 'Last split time', 'time'), T('lastSplitDistance', 'Last split dist', 'int', 'm'), T('totalWorkDistance', 'Total work dist', 'int', 'm'),
  T('workoutType', 'Workout type', 'enum:WORKOUT_TYPE'), T('workoutState', 'Workout state', 'enum:WORKOUT_STATE'),
  T('rowingState', 'Rowing', 'enum:ROWING_STATE'), T('strokeState', 'Stroke state', 'enum:STROKE_STATE'),
  T('intervalType', 'Interval type', 'enum:INTERVAL_TYPE'), T('operationalState', 'Op state', 'enum:OPERATIONAL_STATE'),
  T('ergMachineType', 'Erg', 'enum:ERG_MACHINE_TYPE'), T('lastError', 'Last error', 'int'),
];

function fmt(v, f) {
  if (v == null) return '—';
  if (f === 'time') return fmtTime(Math.round(v * 10) / 10);
  if (f === 'int') return String(Math.round(v));
  if (f === 'n1') return v.toFixed(1);
  if (f === 'n2') return v.toFixed(2);
  if (f.startsWith('enum:')) return E[f.slice(5)]?.[v] ?? String(v);
  return String(v);
}

// CSAFE polling batch: [id, key, transform(field.value)]
const POLL = [
  [0xa0, 'elapsed'], [0xa3, 'distance'], [0xa8, 'pace'], [0xaf, 'avgPace'], [0xb3, 'strokeRate'], [0xa9, 'strokePower'],
  [0xb6, 'heartRate'], [0xc1, 'dragFactor'], [0xb2, 'totalCalories'], [0xbf, 'strokeState'], [0x8d, 'workoutState'],
];

export function mountDashboard(root, { ble, link, settings, onNotifyDecoded }) {
  const live = {};
  const tileEls = new Map();
  const panels = new Map();
  let curves = [];
  let pollTimer = null;
  let forcePollOn = false;
  let dirty = false;

  // ---- tiles ----
  const tilesBox = h('div', { class: 'tiles' }, TILES.map(t => {
    const v = h('div', { class: 'tile-val' }, '—');
    tileEls.set(t.key, v);
    return h('div', { class: 'tile', dataset: { key: t.key } }, h('div', { class: 'tile-label' }, t.label, t.unit ? h('small', {}, ` ${t.unit}`) : null), v);
  }));
  const renderTiles = () => {
    dirty = false;
    for (const t of TILES) tileEls.get(t.key).textContent = fmt(live[t.key], t.fmt);
  };
  const scheduleTiles = () => { if (!dirty) { dirty = true; requestAnimationFrame(renderTiles); } };

  // ---- force curve ----
  const canvas = h('canvas', { class: 'force', width: 600, height: 220 });
  const curveInfo = h('div', { class: 'dim' }, 'No force curve yet. Enable notification 0x3D, or turn on CSAFE force polling, then take a stroke.');
  const forceAsm = new ForceCurveAssembler((words) => addCurve(words, 'BLE'));
  function addCurve(words, src) {
    if (!words.length) return;
    curves.unshift(words);
    curves = curves.slice(0, 4);
    drawCurves();
    const peak = Math.max(...words);
    curveInfo.textContent = `Last curve (${src}): ${words.length} samples, peak ${peak} (raw units: lbf). Older curves faded.`;
  }
  function drawCurves() {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth || 600, hgt = canvas.clientHeight || 220;
    canvas.width = w * dpr; canvas.height = hgt * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, hgt);
    const style = getComputedStyle(document.documentElement);
    const max = Math.max(10, ...curves.flat());
    const pad = 24;
    ctx.strokeStyle = style.getPropertyValue('--line'); ctx.lineWidth = 1;
    ctx.fillStyle = style.getPropertyValue('--dim'); ctx.font = '11px system-ui';
    for (let g = 0; g <= 4; g++) {
      const y = hgt - pad - (g / 4) * (hgt - 2 * pad);
      ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(w - 8, y); ctx.stroke();
      ctx.fillText(String(Math.round((g / 4) * max)), 2, y - 2);
    }
    curves.slice().reverse().forEach((c, idx, arr) => {
      const age = arr.length - 1 - idx;
      ctx.strokeStyle = style.getPropertyValue('--accent');
      ctx.globalAlpha = age === 0 ? 1 : 0.25 / age;
      ctx.lineWidth = age === 0 ? 2.5 : 1.5;
      ctx.beginPath();
      c.forEach((v, i) => {
        const x = pad + (i / Math.max(1, c.length - 1)) * (w - pad - 8);
        const y = hgt - pad - (v / max) * (hgt - 2 * pad);
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      });
      ctx.stroke();
    });
    ctx.globalAlpha = 1;
  }

  // ---- per-characteristic panels ----
  const panelsBox = h('div', { class: 'panels' });
  function panelFor(key, title) {
    if (panels.has(key)) return panels.get(key);
    const meta = h('span', { class: 'dim' });
    const body = h('div');
    const el = h('details', { class: 'card panel', open: false }, h('summary', {}, h('b', {}, title), ' ', meta), body);
    put(panelsBox, el);
    const p = { el, meta, body, count: 0 };
    panels.set(key, p);
    return p;
  }

  // ---- notification controls ----
  const notifyBox = h('div', { class: 'notify-grid' });
  const rateSel = h('select', { onchange: async (e) => {
    try { await ble.writeSampleRate(Number(e.target.value)); settings.sampleRate = Number(e.target.value); settings.save(); toast(`Sample rate: ${SAMPLE_RATES[e.target.value]}`); }
    catch (err) { toast(err.message, 'bad'); }
  } }, Object.entries(SAMPLE_RATES).map(([v, l]) => h('option', { value: v }, l)));

  async function renderNotifyControls() {
    clear(notifyBox);
    if (!ble.connected) { put(notifyBox, h('p', { class: 'dim' }, 'Connect to choose notifications.')); return; }
    for (const id of ble.availableNotifyChars()) {
      const on = settings.notify[id] ?? (id !== 0x80);
      const chk = h('input', { type: 'checkbox', checked: on, onchange: async (e) => {
        settings.notify[id] = e.target.checked; settings.save();
        try { await ble.setNotify(id, e.target.checked); } catch (err) { toast(`${charName(id)}: ${err.message}`, 'bad'); e.target.checked = !e.target.checked; }
      } });
      put(notifyBox, h('label', { class: 'check' }, chk, h('span', { class: 'mono' }, hx(id, 4)), ' ', charName(id)));
    }
    try { const r = await ble.readSampleRate(); if (r != null) rateSel.value = String(r); } catch { /* ignore */ }
  }

  async function applyNotifications() {
    for (const id of ble.availableNotifyChars()) {
      const on = settings.notify[id] ?? (id !== 0x80);
      try { await ble.setNotify(id, on); } catch (e) { toast(`${charName(id)}: ${e.message}`, 'bad'); }
    }
    if (settings.sampleRate != null) { try { await ble.writeSampleRate(settings.sampleRate); } catch { /* ignore */ } }
    renderNotifyControls();
  }

  // ---- incoming notifications ----
  function onDecoded(d, raw) {
    Object.assign(live, d.values);
    if (d.force) forceAsm.push(d.id === 0x80 ? raw.slice(1) : raw);
    const key = d.id === 0x80 ? `mux-${d.muxId}` : d.id;
    const p = panelFor(key, `${d.id === 0x80 ? 'Mux ' + hx(d.muxId) : hx(d.id, 4)} · ${d.id === 0x80 ? charName(d.muxId) : d.name}`);
    p.count++;
    p.meta.textContent = `${p.count}× · ${timeStr(Date.now())}`;
    if (p.el.open) put(clear(p.body), fieldsTable(d.fields, d.extra?.length ? d.extra.map(b => b.toString(16).padStart(2, '0')).join(' ') : ''));
    else p.pending = d;
    scheduleTiles();
  }
  panelsBox.addEventListener('toggle', (e) => {
    const p = [...panels.values()].find(x => x.el === e.target);
    if (p?.el.open && p.pending) { put(clear(p.body), fieldsTable(p.pending.fields, '')); p.pending = null; }
  }, true);

  // ---- CSAFE polling ----
  const pollMs = h('input', { type: 'number', min: 100, step: 100, value: settings.pollMs ?? 500, class: 'w6' });
  const pollBtn = h('button', { class: 'btn', onclick: () => (pollTimer ? stopPoll() : startPoll()) }, 'Start CSAFE polling');
  const forceBtn = h('button', { class: 'btn', onclick: () => { forcePollOn = !forcePollOn; forceBtn.classList.toggle('active', forcePollOn); forceBtn.textContent = forcePollOn ? 'Stop force polling' : 'CSAFE force polling'; if (forcePollOn && !pollTimer) startPoll(); } }, 'CSAFE force polling');
  let lastStrokeState = null;
  async function pollOnce() {
    const items = POLL.map(([id]) => ({ ns: 'pm', id, wrapper: settings.pollWrapper ?? 0x7f }));
    const { nodes } = await query(link, items, { label: 'Poll', poll: true });
    const byId = new Map();
    for (const n of nodes) for (const c of n.children ?? []) byId.set(c.cmd, c);
    for (const [id, key] of POLL) {
      const n = byId.get(id);
      const f = n?.fields?.[0];
      if (f && !f.missing && typeof f.value === 'number') live[key] = f.value;
    }
    scheduleTiles();
    const ss = live.strokeState;
    if (forcePollOn && ss === 4 && lastStrokeState !== 4) await pollForce();
    lastStrokeState = ss;
  }
  async function pollForce() {
    const words = [];
    for (let i = 0; i < 20; i++) {
      const { nodes } = await query(link, [{ ns: 'pm', id: 0x6b, values: [32], wrapper: settings.pollWrapper ?? 0x7f }], { label: 'Force plot', poll: true });
      const n = nodes[0]?.children?.[0];
      const count = n?.fields?.[0]?.value ?? 0;
      const w = n?.fields?.find(f => f.series)?.value ?? [];
      words.push(...w);
      if (!count || count < 32) break;
    }
    addCurve(words, 'CSAFE');
  }
  function startPoll() {
    if (!link.connected) { toast('Not connected', 'warn'); return; }
    pollBtn.textContent = 'Stop CSAFE polling'; pollBtn.classList.add('active');
    settings.pollMs = Number(pollMs.value); settings.save();
    const loop = async () => {
      if (!pollTimer) return;
      const t0 = performance.now();
      try { await pollOnce(); } catch (e) { toast(e.message, 'bad'); stopPoll(); return; }
      pollTimer = setTimeout(loop, Math.max(0, Number(pollMs.value || 500) - (performance.now() - t0)));
    };
    pollTimer = setTimeout(loop, 0);
  }
  function stopPoll() { clearTimeout(pollTimer); pollTimer = null; pollBtn.textContent = 'Start CSAFE polling'; pollBtn.classList.remove('active'); }

  put(clear(root), 
    h('section', { class: 'tiles-wrap' }, tilesBox),
    h('section', { class: 'card' }, h('h2', {}, 'Force curve'), canvas, curveInfo,
      h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: () => { curves = []; drawCurves(); } }, 'Clear'))),
    h('section', { class: 'card' }, h('h2', {}, 'All notification data'), h('p', { class: 'dim' }, 'Latest decoded packet for each characteristic. Tap one to expand it.'), panelsBox),
    h('section', { class: 'card' },
      h('h2', {}, 'Notifications'),
      h('div', { class: 'row' }, h('span', {}, 'Sample rate'), rateSel),
      h('p', { class: 'dim' }, 'Multiplexed 0x0080 only carries IDs whose own notification is off.'),
      notifyBox),
    h('section', { class: 'card' },
      h('h2', {}, 'CSAFE polling'),
      h('p', { class: 'dim' }, 'Polls proprietary GET commands to fill the tiles. Useful for values with no notification, or if notifications are off.'),
      h('div', { class: 'row' }, pollBtn, h('span', {}, 'every'), pollMs, h('span', { class: 'dim' }, 'ms'), forceBtn)));

  window.addEventListener('resize', () => curves.length && drawCurves());
  renderTiles();
  renderNotifyControls();
  return { onDecoded, applyNotifications, renderNotifyControls, stopPoll, live };
}
