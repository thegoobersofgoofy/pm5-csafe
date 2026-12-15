// Info dump: read BLE device info + every safe GET command, one frame each.
import { h, put, clear, toast, download, copy, hx } from './dom.js';
import { infoCommands } from '../commands.js';
import { query } from '../proto.js';
import { hex } from '../csafe.js';

export function mountInfo(root, { ble, link }) {
  let results = [];
  let running = false;
  let stop = false;

  const progress = h('progress', { max: 1, value: 0, hidden: true });
  const statusTxt = h('span', { class: 'dim' });
  const tableBody = h('tbody');
  const devBody = h('tbody');
  const charsBody = h('tbody');
  const runBtn = h('button', { class: 'btn primary', onclick: () => (running ? (stop = true) : run()) }, 'Run full info dump');
  const onlyFailed = h('input', { type: 'checkbox', onchange: () => renderTable() });

  function renderTable() {
    put(clear(tableBody), results.filter(r => !onlyFailed.checked || !r.ok).map(r => h('tr', { class: r.ok ? '' : 'missing' },
      h('td', {}, h('div', { class: 'mono dim' }, `${r.wrapper ? hx(r.wrapper) + '→' : ''}${hx(r.id)}`), h('div', {}, r.name.replace(/^CSAFE_(PM_)?/, ''))),
      h('td', {}, r.text.map(t => h('div', {}, t))),
      h('td', { class: 'mono dim small' }, r.raw))));
  }

  async function readDevInfo() {
    if (!ble.connected) return;
    const info = await ble.readDevInfo();
    put(clear(devBody), info.map(d => h('tr', {}, h('th', {}, d.name), h('td', {}, d.value), h('td', { class: 'mono dim' }, d.raw ? hex(d.raw) : ''))));
    put(clear(charsBody), ble.listChars().map(c => h('tr', {},
      h('td', { class: 'mono' }, hx(c.id, 4)), h('td', {}, c.props.join(', ')),
      h('td', {}, c.props.includes('read') ? h('button', { class: 'btn small', onclick: async (e) => {
        const cell = e.target.closest('td');
        try { const v = await ble.readRaw(c.id); put(clear(cell), h('span', { class: 'mono' }, hex(v) || '(empty)')); }
        catch (err) { toast(err.message, 'bad'); }
      } }, 'Read') : ''))));
    return info;
  }

  async function run() {
    if (!link.connected) { toast('Not connected', 'warn'); return; }
    running = true; stop = false;
    runBtn.textContent = 'Stop';
    results = [];
    renderTable();
    try {
      statusTxt.textContent = 'Reading BLE device information…';
      const dev = await readDevInfo();
      results.devInfo = dev;
      const cmds = infoCommands();
      progress.hidden = false; progress.max = cmds.length; progress.value = 0;
      for (const c of cmds) {
        if (stop || !link.connected) break;
        statusTxt.textContent = `${c.name}…`;
        const item = { ns: c.ns, id: c.id, values: c.infoArgs ?? [], wrapper: 'auto' };
        let r;
        try {
          const { result, nodes } = await query(link, [item], { label: `Info: ${c.name}` });
          if (result.timeout) r = { ok: false, text: ['(no response)'], raw: '' };
          else {
            const node = nodes[0]?.children ? nodes[0].children[0] : nodes[0];
            const st = result.split?.status;
            const okStatus = st && st.prevStatusCode === 0;
            const texts = node?.fields?.length ? node.fields.map(f => `${f.name}: ${f.text}`) : [node?.note ?? (okStatus ? '(no data)' : '')];
            if (st && !okStatus) texts.push(`Status: ${st.prevStatus}`);
            r = { ok: okStatus && !!node && !node.fields?.some(f => f.missing), text: texts.filter(Boolean), raw: node?.hex ?? hex(result.frame) };
          }
        } catch (e) { r = { ok: false, text: [`Error: ${e.message}`], raw: '' }; }
        results.push({ id: c.id, ns: c.ns, wrapper: c.ns === 'pm' ? c.wrapper : null, name: c.name, ...r });
        progress.value++;
        renderTable();
      }
      statusTxt.textContent = `${stop ? 'Stopped' : 'Done'}: ${results.filter(r => r.ok).length}/${results.length} commands answered with data.`;
    } catch (e) {
      statusTxt.textContent = `Error: ${e.message}`;
    } finally {
      running = false;
      runBtn.textContent = 'Run full info dump';
    }
  }

  const exportJSON = () => download(`pm5-info-${Date.now()}.json`, JSON.stringify({
    time: new Date().toISOString(), device: ble.device?.name, devInfo: results.devInfo?.map(d => ({ name: d.name, value: d.value })),
    commands: results.map(r => ({ command: r.name, id: hx(r.id), wrapper: r.wrapper ? hx(r.wrapper) : null, ok: r.ok, decoded: r.text, raw: r.raw })),
  }, null, 2));
  const asText = () => results.map(r => `${r.name}: ${r.text.join('; ')}`).join('\n');

  put(clear(root), 
    h('section', { class: 'card' },
      h('h2', {}, 'Information dump'),
      h('p', { class: 'dim' }, 'Reads the BLE device-info characteristics, then sends every safe GET command (public and proprietary), one frame at a time. Takes about 10 s.'),
      h('div', { class: 'row' }, runBtn,
        h('button', { class: 'btn', onclick: exportJSON }, 'Export JSON'),
        h('button', { class: 'btn', onclick: () => copy(asText()) }, 'Copy as text'),
        h('label', { class: 'check' }, onlyFailed, 'Only failures')),
      progress, statusTxt),
    h('section', { class: 'card' }, h('h2', {}, 'BLE device information'), h('table', { class: 'fields' }, devBody),
      h('button', { class: 'btn small', onclick: () => readDevInfo().catch(e => toast(e.message, 'bad')) }, 'Refresh')),
    h('section', { class: 'card' }, h('h2', {}, 'CSAFE results'), h('table', { class: 'fields info' }, tableBody)),
    h('section', { class: 'card' }, h('h2', {}, 'GATT characteristics'), h('p', { class: 'dim' }, 'Every CE06xxxx characteristic the PM exposes.'), h('table', { class: 'fields' }, charsBody)));

  return { readDevInfo };
}
