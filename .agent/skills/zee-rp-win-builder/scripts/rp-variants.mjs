/**
 * 把同一画面在不同业务状态下的多次采集合并成一棵带「变体」的树：
 *   variants  随变量切换的局部（原 data-rp-state）
 *   list      会增减、换序的卡片列表（原 data-rp-list）
 *   repeater  原生中继器：一份行模板 + 全量数据行（原 data-rp-repeater）
 * 全部坐标都换算成相对父节点，变体变高时把后面的内容顺次下推。
 */
export function toRelative(node, ox = 0, oy = 0) {
  const { x, y, children, ...rest } = node;
  return { ...rest, x: x - ox, y: y - oy, ...(children ? { children: children.map((c) => toRelative(c, x, y)) } : {}) };
}

const markOf = (n) => {
  const rp = n.rp || {};
  if (rp.state) return `state:${rp.state.variable}`;
  if (rp.list) return `list:${rp.list}`;
  if (rp.repeater) return `repeater:${rp.repeater}`;
  if (rp.empty) return `empty:${rp.empty}`;
  if (rp.option) return `option:${rp.option.variable}:${rp.option.value}`;
  if (rp.switch) return `switch:${rp.switch.column}`;
  if (rp.col) return `col:${rp.col}`;
  if (rp.slot) return `slot:${rp.slot}`;
  return null;
};
const marksIn = (n, out = []) => {
  const m = markOf(n);
  if (m) out.push(m);
  if (!m?.startsWith('state:') && !m?.startsWith('list:')) (n.children || []).forEach((c) => marksIn(c, out));
  return out;
};
const alike = (n) => `${n.tag}|${n.kind}|${n.meta?.interactionId || ''}|${n.meta?.action || ''}|${n.meta?.tabValue || ''}`;

/** 在另一次采集里找到与 child 对应的节点。 */
function counterpart(child, index, siblings, used) {
  const mark = markOf(child);
  const free = (i) => i >= 0 && i < siblings.length && !used.has(i);
  if (mark) return siblings.findIndex((s, i) => free(i) && markOf(s) === mark);
  const inner = marksIn(child)[0];
  if (inner) {
    const i = siblings.findIndex((s, k) => free(k) && !markOf(s) && marksIn(s).includes(inner));
    if (i >= 0) return i;
  }
  if (free(index) && !markOf(siblings[index]) && alike(siblings[index]) === alike(child)) return index;
  return siblings.findIndex((s, i) => free(i) && !markOf(s) && alike(s) === alike(child) && (s.text || '') === (child.text || ''));
}

/** 子节点变高后，按行把后续兄弟下推；返回容器的新高度。 */
function reflow(node, children, oldBoxes) {
  const order = children.map((c, i) => i).sort((a, b) => oldBoxes[a].y - oldBoxes[b].y);
  const shift = new Map();
  for (const i of order) {
    let dy = 0;
    for (const [j, sj] of shift) {
      const box = oldBoxes[j];
      if (box.y + box.h <= oldBoxes[i].y + 1) dy = Math.max(dy, sj + children[j].h - box.h);
    }
    shift.set(i, dy);
  }
  for (const [i, dy] of shift) children[i].y = oldBoxes[i].y + dy;
  const bottom = (boxes) => Math.max(0, ...boxes.map((b) => b.y + b.h));
  return node.h + Math.max(0, bottom(children) - bottom(oldBoxes));
}

export function mergeCaptures(base, others, ctx) {
  const mark = markOf(base);

  if (mark?.startsWith('state:')) {
    const groups = new Map();
    for (const n of [base, ...others]) {
      const v = String(n.rp.state.value);
      if (!groups.has(v)) groups.set(v, []);
      groups.get(v).push(n);
    }
    const cases = [...groups].map(([value, [first, ...rest]]) => {
      const { rp: { state, ...rp }, ...plain } = first;
      const strip = rest.map((n) => { const { rp: { state: _s, ...r }, ...p } = n; return { ...p, rp: r }; });
      return { value, node: { ...mergeCaptures({ ...plain, rp }, strip, ctx), x: 0, y: 0 } };
    });
    return {
      kind: 'variants', tag: base.tag, meta: {}, variable: base.rp.state.variable, initial: String(base.rp.state.value),
      ...(base.rp.toggle ? { toggle: base.rp.toggle } : {}),
      x: base.x, y: base.y, w: Math.max(...cases.map((c) => c.node.w)), h: Math.max(...cases.map((c) => c.node.h)), cases,
    };
  }

  if (mark?.startsWith('list:')) {
    const id = base.rp.list;
    const all = [base, ...others];
    const pool = new Map();
    const sequences = [];
    let empty = null;
    let head = [];
    for (const [i, n] of all.entries()) {
      const seq = [];
      for (const c of n.children || []) {
        const key = c.rp?.listItem;
        if (key) { seq.push(key); if (!pool.has(key)) pool.set(key, []); pool.get(key).push(c); }
        else if (c.rp?.empty === id) empty ||= c;
        else if (i === 0) head.push(c);
      }
      sequences.push(seq);
    }
    empty ||= ctx.empty.get(id) || null;
    const boxes = [...(base.children || [])].filter((c) => c.rp?.listItem);
    const wide = boxes[0] || [...pool.values()][0]?.[0];
    const sorted = [...boxes].sort((a, b) => a.y - b.y);
    const gap = sorted.length > 1 ? Math.max(0, sorted[1].y - sorted[0].y - sorted[0].h) : ctx.listGap ?? 12;
    const items = [...pool].map(([key, [first, ...rest]]) => {
      const { rp: { listItem, ...rp }, ...plain } = first;
      const clean = rest.map((n) => { const { rp: { listItem: _l, ...r }, ...p } = n; return { ...p, rp: r }; });
      return { key, node: { ...mergeCaptures({ ...plain, rp }, clean, ctx), x: 0, y: 0 } };
    });
    const pitch = Math.max(0, ...items.map((i) => i.node.h)) + gap;
    const top = Math.min(...(boxes.length ? boxes.map((b) => b.y) : [0]));
    const rows = Math.max(...sequences.map((s) => s.length));
    const { rp, children, ...box } = base;
    const emptyMerged = empty ? { ...mergeCaptures({ ...empty, rp: {} }, [], ctx), x: 0, y: 0 } : null;
    return {
      ...box, kind: 'list', listId: id, header: head, itemX: wide?.x || 0, top, gap, pitch, rows, items,
      order: mergeOrder(sequences), sequences: sequences.map((s) => s.join('|')).filter((s, i, a) => a.indexOf(s) === i),
      initial: sequences[0], empty: emptyMerged,
      h: Math.max(base.h, top + rows * pitch - gap, emptyMerged?.h || 0),
    };
  }

  if (mark?.startsWith('repeater:')) {
    const id = base.rp.repeater;
    const rows = new Map();
    const switches = {};
    const visit = (n, row) => {
      if (n.rp?.switch) {
        const { column, value } = n.rp.switch;
        const slot = (switches[column] ||= {});
        const { rp, ...plain } = n;
        const sameSpot = (row.seen[column] = (row.seen[column] || 0) + 1);
        const key = `${sameSpot}`;
        ((slot[key] ||= {})[String(value)] ||= { ...plain, rp: {}, x: 0, y: 0 });
        row.cols[column] = String(value);
        plain.children?.forEach((c) => visit(c, row));
        return;
      }
      if (n.rp?.col) row.cols[n.rp.col] = n.text ?? (n.children || []).map((c) => c.text || '').join('');
      (n.children || []).forEach((c) => visit(c, row));
    };
    let template = null;
    const orders = [];
    for (const n of [base, ...others]) {
      const order = [];
      for (const item of n.children || []) {
        if (!item.rp?.item) continue;
        template ||= item;
        const { key, row } = item.rp.item;
        const parsed = { key, cols: {}, seen: {} };
        visit(item, parsed);
        const { seen, ...clean } = parsed;
        const values = { ...clean.cols, ...Object.fromEntries(Object.entries(row).map(([k, v]) => [k, v])) };
        order.push(key);
        if (!rows.has(key)) rows.set(key, { key, values, history: [] });
        else if (JSON.stringify(rows.get(key).values) !== JSON.stringify(values)) rows.get(key).history.push(values);
      }
      orders.push(order);
    }
    const items = base.children.filter((c) => c.rp?.item);
    const { rp, children, ...box } = base;
    const { rp: templateRp, ...templateNode } = template;
    return {
      ...box, kind: 'repeater', repeaterId: id, initial: orders[0], orders: orders.map((o) => o.join('|')).filter((s, i, a) => a.indexOf(s) === i),
      template: { ...templateNode, rp: {}, x: 0, y: 0 }, itemX: items[0]?.x || 0, top: items[0]?.y || 0,
      rowHeight: Math.max(...items.map((i) => i.h)), rowGap: items.length > 1 ? Math.max(0, items[1].y - items[0].y - items[0].h) : 0,
      rowsOnScreen: items.length, switches, rows: [...rows.values()], h: base.h,
    };
  }

  if (!base.children?.length) {
    for (const n of others) if (base.text !== undefined && n.text !== base.text && !base.segments && !base.rp?.col) ctx.drift(base, n);
    if (base.rp?.option) {
      const both = [base, ...others];
      return { ...base, looks: Object.fromEntries(both.map((n) => [n.rp?.option?.on ? 'on' : 'off', lookOf(n)])) };
    }
    return base;
  }

  const usedBy = others.map(() => new Set());
  const oldBoxes = base.children.map(({ x, y, w, h }) => ({ x, y, w, h }));
  const children = base.children.map((child, i) => {
    const matches = [];
    others.forEach((o, k) => {
      const j = counterpart(child, i, o.children || [], usedBy[k]);
      if (j >= 0) { usedBy[k].add(j); matches.push(o.children[j]); }
    });
    return mergeCaptures(child, matches, ctx);
  });
  let sent = null;
  others.forEach((o, k) => (o.children || []).forEach((c, i) => {
    if (usedBy[k].has(i) || c.rp?.empty) return;
    if (base.rp?.slot === 'chat_messages') sent ||= c;
    else ctx.extra(base, c);
  }));
  const h = reflow(base, children, oldBoxes);
  // 表格行里某一格因内容变多而变高时，其余格跟着拉齐，行线才连得上。
  if (base.tag === 'TR') children.forEach((c, i) => {
    if (c.h < h) children[i] = { ...c, h, ...(c.children ? { children: c.children.map((g) => ({ ...g, y: g.y + Math.round((h - c.h) / 2) })) } : {}) };
  });
  const looks = base.rp?.option ? Object.fromEntries([base, ...others].map((n) => [n.rp?.option?.on ? 'on' : 'off', { ...lookOf(n), children: n.children }])) : null;
  return { ...base, children, h, ...(looks ? { looks } : {}), ...(sent ? { sent } : {}) };
}

const lookOf = ({ fill, stroke, strokeWidth, color, fontWeight }) => ({ fill, stroke, strokeWidth, color, fontWeight });

/** 合并多次采集得到的卡片顺序；互相矛盾时以先出现的为准。 */
function mergeOrder(sequences) {
  const keys = [...new Set(sequences.flat())];
  const before = new Map(keys.map((k) => [k, new Set()]));
  const reaches = (a, b, seen = new Set()) => a === b || [...before.get(a)].some((p) => !seen.has(p) && (seen.add(p), reaches(p, b, seen)));
  for (const seq of sequences) for (let i = 1; i < seq.length; i++) if (!reaches(seq[i - 1], seq[i])) before.get(seq[i]).add(seq[i - 1]);
  const out = [];
  const visit = (k) => { if (out.includes(k)) return; [...before.get(k)].forEach(visit); out.push(k); };
  keys.forEach(visit);
  return out;
}

export function collectEmpties(node, map) {
  if (node.rp?.empty && !map.has(node.rp.empty)) map.set(node.rp.empty, node);
  (node.children || []).forEach((c) => collectEmpties(c, map));
}
