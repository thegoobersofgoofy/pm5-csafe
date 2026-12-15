// Build CSAFE requests from catalog items and decode responses against the catalog.
import { encodeCommands, buildFrame, hex, WRAPPERS } from './csafe.js';
import { lookup, encodeArgs, decodeResponse, wrapperOrder, chooseWrapper } from './commands.js';
import { ERROR_CODES } from './data/errors.js';

const name = (ns, id) => lookup(ns, id)?.name ?? `0x${id.toString(16).toUpperCase().padStart(2, '0')}`;
export const cmdName = name;

/**
 * items: [{ns, id, values?, wrapper?}] (wrapper: 'auto' | 0x1a | 0x76 | 0x77 | 0x7e | 0x7f; pm only)
 * Consecutive pm items sharing a wrapper are packed into a single wrapper command.
 * Returns {contents:number[], commands:[{id, data}], plan:[{wrapper?, items:[{cmd, args}]}]}
 */
export function buildContents(items) {
  const commands = [];
  const plan = [];
  let group = null;
  for (const it of items) {
    const cmd = lookup(it.ns, it.id) ?? { ns: it.ns, id: it.id, name: name(it.ns, it.id), args: [], resp: [] };
    if (it.ns === 'public') {
      group = null;
      const data = it.id < 0x80 ? (it.rawData ?? encodeArgs(cmd, it.values ?? [], 'le')) : undefined;
      commands.push({ id: it.id, data });
      plan.push({ items: [{ cmd, values: it.values ?? [] }] });
    } else {
      const w = chooseWrapper(cmd, it.wrapper);
      const data = it.id < 0x80 ? (it.rawData ?? encodeArgs(cmd, it.values ?? [], wrapperOrder(w))) : undefined;
      if (!group || group.wrapper !== w) {
        group = { wrapper: w, sub: [] };
        commands.push(group);
        plan.push({ wrapper: w, items: [] });
      }
      group.sub.push({ id: it.id, data });
      plan[plan.length - 1].items.push({ cmd, values: it.values ?? [] });
    }
  }
  const flat = commands.map(c => (c.sub ? { id: c.wrapper, data: encodeCommands(c.sub) } : c));
  return { contents: encodeCommands(flat), commands: flat, plan };
}

export function buildRequestFrame(items, frameOpts = {}) {
  const b = buildContents(items);
  return { ...b, frame: buildFrame(b.contents, frameOpts) };
}

/**
 * Turn a split response into a display tree:
 * [{label, cmd, ns, wrapper?, bare, fields:[{name,text,hex}], extra, children?}]
 */
export function describeResponse(split, plan) {
  if (!split) return [];
  // args per (ns:id) from the request, so decoders that depend on args (GETCAPS) work
  const argMap = new Map();
  for (const g of plan ?? []) for (const it of g.items) argMap.set(`${it.cmd.ns}:${it.cmd.id}`, it.values);
  const nodes = [];
  for (const r of split.responses) {
    if (WRAPPERS.has(r.cmd) && r.sub) {
      const children = r.sub.map(s => decodeNode('pm', s, r.cmd, argMap));
      nodes.push({ label: name('public', r.cmd), cmd: r.cmd, ns: 'public', wrapper: true, hex: hex(r.data), children, subError: r.subError });
    } else {
      nodes.push(decodeNode('public', r, null, argMap));
    }
  }
  return nodes;
}

function decodeNode(ns, r, wrapper, argMap) {
  const cmd = lookup(ns, r.cmd);
  const node = { label: name(ns, r.cmd), cmd: r.cmd, ns, bare: !!r.bare, hex: hex(r.data), truncated: r.truncated };
  if (r.bare || r.data.length === 0) { node.fields = []; node.note = r.bare ? 'acknowledged (echoed id, no data)' : 'acknowledged (no data)'; return node; }
  const d = decodeResponse(cmd, r.data, { ns, wrapper, args: argMap.get(`${ns}:${r.cmd}`), errorNames: ERROR_CODES });
  node.fields = d.fields;
  node.extra = d.extra?.length ? hex(d.extra) : '';
  return node;
}

/** Flatten a description tree to {name → field} for quick lookups by command id. */
export function collectValues(nodes) {
  const out = {};
  const walk = (n) => {
    if (n.children) n.children.forEach(walk);
    else out[`${n.ns}:${n.cmd}`] = n;
  };
  nodes.forEach(walk);
  return out;
}

/** Convenience: send items, return {result, nodes} (nodes empty on timeout). */
export async function query(link, items, meta = {}, frameOpts = {}) {
  const { frame, plan } = buildRequestFrame(items, frameOpts);
  const result = await link.request(frame, { label: meta.label ?? items.map(i => name(i.ns, i.id)).join(' + '), plan, ...meta });
  const nodes = result.split ? describeResponse(result.split, plan) : [];
  return { result, nodes, plan, frame };
}
