// App wiring: transport ↔ link ↔ UI, settings, PWA bits.
import { h, put, $, clear, toast, hx } from './ui/dom.js';
import { BleTransport } from './transport/ble.js';
import { HidTransport } from './transport/hid.js';
import { Link } from './link.js';
import { decodeFrame, hex } from './csafe.js';
import { describeResponse } from './proto.js';
import { decodeNotification, charName } from './ble-decoders.js';
import { setResponseOrderOverride } from './commands.js';
import { ERROR_CODES } from './data/errors.js';
import { LogStore, mountLog } from './ui/log.js';
import { mountDashboard } from './ui/dashboard.js';
import { mountInfo } from './ui/info.js';
import { mountComposer } from './ui/composer.js';
import { VERSION } from './version.js';

// ---------- settings ----------
const SETTINGS_KEY = 'pm5.settings';
const DEFAULTS = {
  responseOrder: 'doc', timeoutMs: 1000, gapMs: 50, logMax: 5000, confirmWrites: true, autoReconnect: true,
  logNotifications: true, logPolls: true, logChunks: false, keepAwake: true, theme: 'dark', notify: {}, sampleRate: null,
  pollMs: 500, pollWrapper: 0x7f,
};
const settings = Object.assign({}, DEFAULTS, safeParse(localStorage.getItem(SETTINGS_KEY)));
settings.save = () => { const { save, ...rest } = settings; localStorage.setItem(SETTINGS_KEY, JSON.stringify(rest)); };
function safeParse(s) { try { return JSON.parse(s) ?? {}; } catch { return {}; } }

function applySettings() {
  setResponseOrderOverride(settings.responseOrder === 'doc' ? null : settings.responseOrder);
  link.timeoutMs = Number(settings.timeoutMs) || 1000;
  link.gapMs = Math.max(0, Number(settings.gapMs) || 0);
  ble.autoReconnect = !!settings.autoReconnect;
  store.setMax(settings.logMax);
  document.documentElement.dataset.theme = settings.theme;
}

// ---------- core objects ----------
const ble = new BleTransport();
const link = new Link();
link.attach(ble);
const hid = new HidTransport();
let active = ble; // transport currently attached to the link
const store = new LogStore(settings.logMax);

// ---------- layout ----------
const statusPill = h('span', { class: 'pill off' }, 'Disconnected');
const statusText = h('span', { class: 'status-text dim' });
const busyPill = h('span', { class: 'pill busy', hidden: true });
const connectBtn = h('button', { class: 'btn primary', onclick: () => connect(false) }, 'Connect');
const connectAllBtn = h('button', { class: 'btn small', title: 'List every BLE device (use if your PM5 is not listed)', onclick: () => connect(true) }, 'All devices…');
const usbBtn = h('button', { class: 'btn small', hidden: !HidTransport.supported(), title: 'Connect over a USB cable (WebHID, desktop Chrome/Edge)', onclick: () => connectUsb() }, 'USB…');
const disconnectBtn = h('button', { class: 'btn', hidden: true, onclick: () => active.disconnect() }, 'Disconnect');
const banner = h('div', { class: 'banners' });

const TABS = [['live', 'Live'], ['info', 'Info'], ['send', 'Send'], ['log', 'Log'], ['settings', 'Settings']];
const views = Object.fromEntries(TABS.map(([k]) => [k, h('main', { class: 'view', id: `view-${k}`, hidden: true })]));
const tabBtns = TABS.map(([k, label]) => h('button', { class: 'tab', dataset: { tab: k }, onclick: () => showTab(k) }, label));

put(document.body, 
  h('header', { class: 'top' },
    h('div', { class: 'brand' }, h('img', { src: 'icon.svg', alt: '', width: 28, height: 28 }), h('span', {}, 'PM5 CSAFE')),
    statusPill, busyPill, h('span', { class: 'grow' }), connectBtn, connectAllBtn, usbBtn, disconnectBtn),
  h('nav', { class: 'tabs' }, tabBtns),
  h('div', { class: 'statusbar' }, statusText),
  banner,
  ...Object.values(views));

function showTab(k) {
  for (const [key, v] of Object.entries(views)) v.hidden = key !== k;
  tabBtns.forEach(b => b.classList.toggle('active', b.dataset.tab === k));
  location.hash = k;
  if (k === 'log') logView.render();
}

// ---------- mount views ----------
const dashboard = mountDashboard(views.live, { ble, link, settings });
const info = mountInfo(views.info, { ble, link });
const composer = mountComposer(views.send, { link, settings, log: store });
const logView = mountLog(views.log, store);
mountSettings(views.settings);
applySettings();
showTab(TABS.some(([k]) => k === location.hash.slice(1)) ? location.hash.slice(1) : 'live');

// ---------- capability banners ----------
function addBanner(text, kind = 'warn', actions = []) {
  const b = h('div', { class: `banner ${kind}` }, h('span', { class: 'grow' }, text), actions, h('button', { class: 'icon', onclick: () => b.remove() }, '✕'));
  put(banner, b);
  return b;
}
if (!window.isSecureContext) addBanner('This page is not served over HTTPS (or localhost), so Bluetooth and offline mode are disabled. Host it on HTTPS.', 'bad');
else if (!BleTransport.supported()) addBanner('Web Bluetooth is not available in this browser. Use Chrome on Android (or Chrome/Edge on desktop).', 'bad');
else BleTransport.available().then(ok => { if (!ok) addBanner('Bluetooth looks turned off or unavailable on this device.', 'warn'); });

// ---------- connection ----------
async function connect(acceptAll) {
  if (!BleTransport.supported()) { toast('Web Bluetooth not supported here', 'bad'); return; }
  try {
    connectBtn.disabled = true;
    await ble.connect({ acceptAll });
  } catch (e) {
    if (e.name !== 'NotFoundError') { toast(e.message, 'bad'); store.add({ kind: 'err', label: `Connect failed: ${e.message}` }); }
  } finally { connectBtn.disabled = false; }
}

ble.addEventListener('status', (e) => { statusText.textContent = e.detail; });

// ---------- USB (WebHID) ----------
async function connectUsb() {
  if (ble.connected) { toast('Disconnect Bluetooth first', 'warn'); return; }
  try { usbBtn.disabled = true; await hid.connect(); }
  catch (e) { if (e.name !== 'NotFoundError') { toast(e.message, 'bad'); store.add({ kind: 'err', label: `USB connect failed: ${e.message}` }); } }
  finally { usbBtn.disabled = false; }
}
hid.addEventListener('status', (e) => { statusText.textContent = e.detail; });
hid.addEventListener('connected', () => {
  link.attach(hid); active = hid;
  statusPill.textContent = `${hid.name} (USB)`; statusPill.className = 'pill on';
  connectBtn.hidden = true; connectAllBtn.hidden = true; usbBtn.hidden = true; disconnectBtn.hidden = false;
  store.add({ kind: 'info', label: `Connected over USB to ${hid.name} — no notifications over USB; use CSAFE polling on the Live tab` });
  wakeLock();
});
hid.addEventListener('disconnected', () => {
  link.clearQueue(); dashboard.stopPoll(); composer.stopRepeat();
  link.attach(ble); active = ble;
  statusPill.textContent = 'Disconnected'; statusPill.className = 'pill off';
  connectBtn.hidden = false; connectAllBtn.hidden = false; usbBtn.hidden = !HidTransport.supported(); disconnectBtn.hidden = true;
  store.add({ kind: 'info', label: 'USB disconnected' });
});
hid.addEventListener('written', (e) => { if (settings.logChunks) store.add({ kind: 'wr', channel: 'USB HID out', label: `Report #${e.detail[0]}`, bytes: e.detail }); });
hid.addEventListener('chunk', (e) => { if (settings.logChunks) store.add({ kind: 'wr', channel: 'USB HID in', label: 'Input report', bytes: e.detail }); });
ble.addEventListener('connected', async () => {
  statusPill.textContent = ble.name; statusPill.className = 'pill on';
  link.attach(ble); active = ble;
  connectBtn.hidden = true; connectAllBtn.hidden = true; usbBtn.hidden = true; disconnectBtn.hidden = false;
  store.add({ kind: 'info', label: `Connected to ${ble.name} — ${ble.chars.size} PM characteristics` });
  await dashboard.applyNotifications();
  info.readDevInfo().catch(() => {});
  wakeLock();
});
ble.addEventListener('disconnected', () => {
  statusPill.textContent = 'Disconnected'; statusPill.className = 'pill off';
  connectBtn.hidden = false; connectAllBtn.hidden = false; usbBtn.hidden = !HidTransport.supported(); disconnectBtn.hidden = true;
  link.clearQueue();
  dashboard.stopPoll();
  composer.stopRepeat();
  store.add({ kind: 'info', label: 'Disconnected' });
  dashboard.renderNotifyControls();
});

// ---------- logging ----------
link.addEventListener('tx', (e) => {
  const { bytes, meta } = e.detail;
  if (meta?.poll && !settings.logPolls) return;
  const d = decodeFrame(bytes);
  store.add({ kind: 'tx', channel: 'CSAFE', label: meta?.label ?? '', bytes, contents: d.contents, extended: d.extended, dst: d.dst, src: d.src, errors: d.errors });
});
link.addEventListener('rx', (e) => {
  const { bytes, decoded, split, request, rtt } = e.detail;
  if (request?.poll && !settings.logPolls) return;
  const nodes = split ? describeResponse(split, request?.plan) : [];
  store.add({
    kind: 'rx', channel: 'CSAFE', label: request ? `↳ ${request.label}` : 'Unsolicited frame', bytes, contents: decoded.contents,
    extended: decoded.extended, dst: decoded.dst, src: decoded.src, status: split?.status, nodes,
    errors: [...decoded.errors, ...(split?.errors ?? [])], rtt,
  });
});
link.addEventListener('timeout', (e) => store.add({ kind: 'err', channel: 'CSAFE', label: `No response after ${e.detail.ms} ms: ${e.detail.request?.label ?? ''}`, bytes: e.detail.bytes }));
link.addEventListener('junk', (e) => store.add({ kind: 'junk', channel: 'CSAFE', label: e.detail.reason, bytes: e.detail.bytes }));
link.addEventListener('busy', (e) => { busyPill.hidden = !e.detail.pending; busyPill.textContent = `${e.detail.pending} queued`; });
ble.addEventListener('written', (e) => { if (settings.logChunks) store.add({ kind: 'wr', channel: 'BLE 0x0021', label: 'GATT write', bytes: e.detail }); });
ble.addEventListener('chunk', (e) => { if (settings.logChunks) store.add({ kind: 'wr', channel: 'BLE 0x0022', label: 'GATT notify (CSAFE chunk)', bytes: e.detail }); });
ble.addEventListener('notify', (e) => {
  const { id, data } = e.detail;
  let d;
  try { d = decodeNotification(id, data, ERROR_CODES); } catch (err) { d = { id, name: charName(id), fields: [], values: {}, extra: Array.from(data), error: err.message }; }
  dashboard.onDecoded(d, data);
  if (settings.logNotifications) {
    store.add({ kind: 'ntf', channel: `BLE ${hx(id, 4)}`, label: d.name, bytes: data, fields: d.fields,
      extra: d.extra?.length ? hex(d.extra) : '', errors: d.error ? [d.error] : undefined });
  }
});

// ---------- wake lock ----------
let lock = null;
async function wakeLock() {
  if (!settings.keepAwake || !('wakeLock' in navigator) || !link.connected || document.visibilityState !== 'visible') return;
  try { lock = await navigator.wakeLock.request('screen'); } catch { /* ignore */ }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') wakeLock(); });

// ---------- settings view ----------
function mountSettings(root) {
  const field = (label, input, help) => h('label', { class: 'field' }, h('span', {}, label), input, help ? h('small', { class: 'dim' }, help) : null);
  const sel = (key, opts, after) => h('select', { onchange: (e) => { settings[key] = isNaN(e.target.value) ? e.target.value : Number(e.target.value); settings.save(); applySettings(); after?.(); } },
    opts.map(([v, l]) => h('option', { value: v, selected: String(settings[key]) === String(v) }, l)));
  const num = (key, min, max) => h('input', { type: 'number', min, max, value: settings[key], class: 'w8', onchange: (e) => { settings[key] = Number(e.target.value); settings.save(); applySettings(); } });
  const chk = (key, label, help) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!settings[key], onchange: (e) => { settings[key] = e.target.checked; settings.save(); applySettings(); if (key === 'keepAwake') e.target.checked ? wakeLock() : lock?.release(); } }), label, help ? h('small', { class: 'dim' }, ` ${help}`) : null);

  put(clear(root), 
    h('section', { class: 'card' }, h('h2', {}, 'Protocol'),
      field('Response byte order (proprietary)', sel('responseOrder', [['doc', 'Per doc (0x1A: LSB first, 0x7E/0x7F: MSB first)'], ['le', 'Force LSB first'], ['be', 'Force MSB first']]),
        'The doc is inconsistent here. If decoded numbers look absurd, try another option. Raw hex is always shown.'),
      field('Polling wrapper', sel('pollWrapper', [[0x7f, '0x7F get data (MSB first)'], [0x1a, '0x1A user cfg1 (LSB first)']])),
      field('Response timeout (ms)', num('timeoutMs', 100, 10000)),
      field('Minimum gap between frames (ms)', num('gapMs', 0, 2000), 'The doc says 50 ms minimum.'),
      chk('confirmWrites', 'Ask before sending commands that change PM state or config')),
    h('section', { class: 'card' }, h('h2', {}, 'Connection'),
      chk('autoReconnect', 'Auto-reconnect when the connection drops'),
      chk('keepAwake', 'Keep the screen on while connected')),
    h('section', { class: 'card' }, h('h2', {}, 'Log'),
      field('Max entries', num('logMax', 100, 100000)),
      chk('logNotifications', 'Log BLE notifications'),
      chk('logPolls', 'Log CSAFE polling traffic'),
      chk('logChunks', 'Log raw 20-byte GATT chunks', '(very verbose)')),
    h('section', { class: 'card' }, h('h2', {}, 'Appearance'),
      field('Theme', sel('theme', [['dark', 'Dark'], ['light', 'Light']]))),
    h('section', { class: 'card' }, h('h2', {}, 'About'),
      h('p', {}, `PM5 CSAFE Explorer ${VERSION}. Works offline once loaded. Protocol per Concept2 "PM CSAFE Communication Definition" rev 0.27.`),
      h('div', { class: 'row' },
        h('button', { class: 'btn', onclick: () => { if (confirm('Reset all settings and saved packets?')) { localStorage.clear(); location.reload(); } } }, 'Reset everything'),
        h('button', { class: 'btn', onclick: () => checkForUpdate() }, 'Check for update'))));
}

// ---------- service worker / install ----------
let swReg = null;
if ('serviceWorker' in navigator && window.isSecureContext && VERSION !== 'dev') {
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    swReg = reg;
    const track = (w) => w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) showUpdate(w); });
    if (reg.waiting && navigator.serviceWorker.controller) showUpdate(reg.waiting);
    reg.addEventListener('updatefound', () => track(reg.installing));
  }).catch((e) => console.warn('SW registration failed', e));
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloading) { reloading = true; location.reload(); } });
}
function showUpdate(worker) {
  addBanner('A new version is ready.', 'info', [h('button', { class: 'btn small primary', onclick: () => worker.postMessage({ type: 'SKIP_WAITING' }) }, 'Reload')]);
}
async function checkForUpdate() {
  if (!swReg) { toast('Offline support not active'); return; }
  try { await swReg.update(); toast(swReg.installing || swReg.waiting ? 'Update found' : 'You have the latest version'); }
  catch { toast('Could not check (offline?)', 'warn'); }
}

let deferredInstall = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstall = e;
  addBanner('Install this app for offline use and full-screen mode.', 'info', [h('button', { class: 'btn small primary', onclick: async () => { deferredInstall.prompt(); deferredInstall = null; } }, 'Install')]);
});

// debugging handle
window.pm5 = { ble, hid, link, store, settings };
