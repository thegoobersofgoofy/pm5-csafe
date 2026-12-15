// Render decoded CSAFE response trees and field lists.
import { h } from './dom.js';
import { hx } from './dom.js';

export function fieldsTable(fields, extra) {
  if (!fields?.length && !extra) return null;
  return h('table', { class: 'fields' },
    h('tbody', {},
      (fields ?? []).map(f => h('tr', { class: f.missing ? 'missing' : '' },
        h('th', {}, f.name),
        h('td', {}, f.text ?? ''),
        h('td', { class: 'mono dim' }, f.hex ?? ''))),
      extra ? h('tr', { class: 'extra' }, h('th', {}, 'Extra bytes'), h('td', { class: 'mono', colSpan: 2 }, extra)) : null));
}

export function statusLine(status) {
  if (!status) return null;
  const bad = status.prevStatusCode !== 0;
  return h('div', { class: 'status-line' },
    h('span', { class: 'chip' }, `Status ${hx(status.raw)}`),
    h('span', { class: `chip ${bad ? 'bad' : 'ok'}` }, `Prev frame: ${status.prevStatus}`),
    h('span', { class: 'chip' }, `State: ${status.state}`),
    h('span', { class: 'chip dim' }, `Toggle ${status.toggle}`));
}

export function responseTree(nodes) {
  if (!nodes?.length) return null;
  return h('div', { class: 'tree' }, nodes.map(renderNode));
}

function renderNode(n) {
  const head = h('div', { class: 'node-head' },
    h('span', { class: 'mono cmd' }, hx(n.cmd)),
    h('span', { class: 'cmd-name' }, n.label),
    n.note ? h('span', { class: 'dim' }, ` — ${n.note}`) : null,
    n.truncated ? h('span', { class: 'chip bad' }, 'truncated') : null,
    n.subError ? h('span', { class: 'chip warn' }, 'ambiguous') : null);
  return h('div', { class: 'node' }, head,
    n.children ? h('div', { class: 'children' }, n.children.map(renderNode)) : fieldsTable(n.fields, n.extra));
}
