/**
 * 采集树 → RP/1 节点。
 *   · 纯排版容器直接拆掉，只留有底色、描边或可点击的组合，图层层级尽量浅
 *   · 随状态变化的局部各出一份，用 when 条件显隐；条件部分一律提到最外层，避免显示外层组合时把里层一并带出来
 *   · 动态文字绑定变量，页面载入与变量变化时自动刷新
 */
import path from 'node:path';
import { DISPLAY_ONLY } from './validate-rp1.mjs';
import { ACT_KEYS, ANN_SLOTS, T, TICKETS, add, and, cat, eq, evaluate, it, or, v } from './rp-model.mjs';

export const FONT = 'Microsoft YaHei';
const BORDER = { left: 1, top: 2, right: 4, bottom: 8 };
export const rpId = (s) => String(s).replace(/[^A-Za-z0-9_]/g, '_').replace(/^(\d)/, '_$1');
export const stateId = (s) => `st_${rpId(s)}`;
const hex = (c) => (/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(c || '') ? c.toUpperCase() : null);
const clean = (s) => String(s ?? '').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').trim();
export const textsOf = (n) => (n.text ? [n.text] : []).concat(...(n.children || []).map(textsOf), ...(n.cases || []).slice(0, 1).map((c) => textsOf(c.node)));

/** 微软雅黑下的单行宽度估计，留出排版引擎需要的左右余量。 */
export function textWidth(text, size, weight, pad = 12) {
  const bold = (weight || 400) >= 600;
  return Array.from(text).reduce((n, ch) => n + size * (ch.charCodeAt(0) > 0x2000 ? (bold ? 1.12 : 1.06) : ' ·.,:|'.includes(ch) ? 0.42 : bold ? 0.7 : 0.62), 0) + pad;
}

/** 实际字宽（雅黑汉字恰为一个字高）；只在真的放不下时才缩小字号。 */
export function inkWidth(text, size, weight) {
  const bold = (weight || 400) >= 600;
  return Array.from(text).reduce((n, ch) => n + size * (ch.charCodeAt(0) > 0x2000 ? 1 : ' ·.,:|'.includes(ch) ? 0.32 : bold ? 0.62 : 0.56), 0);
}

/** 运行时才新增的列表项：模型里的键 → 采集时对应的样本键。 */
const LIST_KEYS = {
  announcements: [...[...ANN_SLOTS].reverse().map((n) => [n, 'new']), ['1', '1'], ['2', '2']],
  redemptions: [['merch', 'merch'], ['priority', 'priority_pass'], ['coupon_3', 'coupon'], ['coupon_2', 'coupon'], ['coupon_1', 'coupon'], ['2', '2']],
  admin_redemptions: [['merch', 'merch'], ['1', '1'], ['priority', 'priority_pass'], ['coupon_3', 'coupon'], ['coupon_2', 'coupon'], ['coupon_1', 'coupon'], ['2', '2']],
  ledger: [['merch_back', 'redeem_back'], ['merch', 'redeem_80'], ['priority', 'redeem_50'], ['coupon_3', 'redeem_30'], ['coupon_2', 'redeem_30'], ['coupon_1', 'redeem_30'], ['review', 'review'], ['checkin', 'checkin'], ['1', '1']],
};
LIST_KEYS.points_ledger = LIST_KEYS.ledger;

/** 第一格留空，载入时切到「内容」；设计稿里叠放的几份就不会糊在一起。 */
export function altPanel(n) {
  const { when, x, y, ...inner } = n;
  delete inner.visible;
  const body = n.type === 'box' && !n.fill && !n.stroke && !n.on ? inner.children : [{ ...inner, x: 0, y: 0 }];
  const root = (id, children) => ({ type: 'box', id, name: n.name, layout: 'stack', w: n.w, h: n.h, children });
  return { type: 'dynamic-panel', id: `alt_${n.id}`, name: n.name, x, y, w: n.w, h: n.h, visible: false, when, states: [{ id: 'blank', name: '留空', root: root('blank_body', []) }, { id: 'view', name: '内容', root: root('body', body) }] };
}


export class Renderer {
  constructor({ page, model, rules, assets, warn }) {
    Object.assign(this, { page, model, rules, assets, warn });
    this.repeaters = {};
    this.unruled = [];
    this.donors = new Map();
    for (const f of page.frames) for (const r of [f.body, f.footer, f.chrome]) if (r) this.collectDonors(r.root);
    for (const o of page.overlays) this.collectDonors(o.root);
  }

  collectDonors(node) {
    if (node.kind === 'variants') {
      const family = this.family(node.variable);
      for (const c of node.cases) {
        for (const name of [node.variable, family]) {
          const key = `${name}|${c.value}`;
          if (!this.donors.has(key)) this.donors.set(key, []);
          this.donors.get(key).push(c.node);
        }
      }
    }
    if (node.rp?.option && node.looks) {
      for (const [side, look] of Object.entries(node.looks)) {
        const key = `option:${node.rp.option.variable}|${side}`;
        if (!this.donors.has(key)) this.donors.set(key, []);
        this.donors.get(key).push({ ...look, other: node.looks[side === 'on' ? 'off' : 'on'] });
      }
    }
    for (const c of [...(node.children || []), ...(node.header || []), ...(node.cases || []).map((x) => x.node), ...(node.items || []).map((x) => x.node)]) this.collectDonors(c);
  }

  family(name) { return name.replace(/^(seat|org|verify|annread|review_photo)_.+$/, '$1_*').replace(/^tk_1$/, 'seat_*'); }

  /** 开始一个独立作用域（一个画面、一个浮层或页面本身）。 */
  scope(where) {
    this.used = new Map();
    this.where = where;
    this.inputs = [];
    this.radioSeq = 0;
  }
  id(prefix) {
    const n = (this.used.get(prefix) || 0) + 1;
    this.used.set(prefix, n);
    return `${prefix}_${n}`;
  }

  renderRegion(root, x, y, w, h, ctx) {
    const base = { x: 0, y: 0, children: [] };
    this.place(root, x, y, { base, group: base, conds: [], limit: [x, x + w], ...ctx, bottom: ctx.footer ? y + h : null });
    return this.settle(base.children.filter(Boolean));
  }

  /**
   * 初始不可见的条件部分先标为隐藏，设计稿打开就是真实首屏；
   * 几份互斥画面叠在同一位置时，除第一份外各自收进动态面板，互不干扰，也便于在大纲里单独编辑。
   */
  settle(nodes) {
    this.initial ||= Object.fromEntries(Object.entries(this.model.variables).map(([k, x]) => [k, x.value]));
    const hidden = [];
    const hit = (a, b) => a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1;
    return nodes.map((n) => {
      if (!n.when || evaluate(n.when, this.initial)) return n;
      const clash = hidden.some((o) => hit(o, n));
      hidden.push(n);
      if (!clash || n.type === 'dynamic-panel' || n.type === 'repeater') return { ...n, visible: false };
      return altPanel(n);
    });
  }

  // ---------------------------------------------------------------- 条件与文字
  rename(name, ctx) {
    if (!ctx.item) return name;
    if (name === 'ann_level') return /^n\d$/.test(ctx.item) ? `ann_level_${ctx.item}` : null;
    return name.replace(/^(annread|rdm)_(new|coupon|priority_pass)$/, (_, a) => `${a}_${ctx.item}`);
  }
  cond(name, value, ctx, only) {
    const real = this.rename(name, ctx);
    if (!real) return true;
    if (only && /^(rdm_(2|coupon|priority)|refund_(?!singer_eb_2)|reply_(1|new)|submitted_(?!unverified))/.test(real)) return true;
    return this.model.when(real, value);
  }
  bound(seg, ctx) {
    const { t, bind } = seg;
    if (!bind) return this.fresh(t, ctx);
    if (bind.variable === 'scan_message' && ctx.variant?.value === 'ready') return ['核销成功后，持票同学自动获得 +', T(v('rule_checkin')), ' 青春值'];
    if (/^award_(1|redeem_\w+)$/.test(bind.variable)) return [t];
    const at = bind.value === '' ? 0 : t.indexOf(bind.value);
    if (at < 0) return [t];
    const name = this.rename(bind.variable, ctx) || bind.variable;
    const expr = this.model.expr(name, { value: bind.value, thread: ctx.frame === 'new-thread' ? 'other' : 'photo' });
    return [t.slice(0, at), this.model.isText(name) ? expr : T(expr), t.slice(at + bind.value.length)];
  }
  /** 文字里出现运行中新发布活动的标题、地点、时间时改为读变量。 */
  fresh(text, ctx) {
    const { title, location, start, category } = this.model.acts.new;
    if (ctx.isNew && text === category) return [v('new_category')];
    if (text.endsWith('…') && text.length > 6 && title.startsWith(text.slice(0, -1))) return [v('new_title')];
    let parts = [text];
    const swap = (needle, name) => { parts = parts.flatMap((p) => (typeof p === 'string' && p.includes(needle) ? p.split(needle).flatMap((s, i) => (i ? [v(name), s] : [s])) : [p])); };
    swap(title, 'new_title');
    if (ctx.isNew) { swap(location, 'new_location'); swap(start, 'new_start'); }
    const n = /^ann_new_(title|text)$/.exec(ctx.field || '');
    return n ? [v(`ann_${n[1]}_${ctx.item}`)] : parts;
  }
  textOf(node, ctx) {
    if (ctx.row && node.rp?.col) {
      const col = node.rp.col;
      const type = this.repeaters[ctx.row].types[col];
      return type === 'number' ? T(it(col)) : it(col);
    }
    if (/^n\d$/.test(ctx.item || '') && this.page.page_id === 'm-messages') {
      if (node.tag === 'H2') return v(`ann_title_${ctx.item}`);
      if (node.tag === 'P') return v(`ann_text_${ctx.item}`);
    }
    if (ctx.refund && /^¥\d+$/.test(node.text || '')) return cat('¥', T(v(`paid_${ctx.refund}`)));
    const parts = (node.segments || [{ t: node.text || '' }]).flatMap((s) => this.bound(s, ctx));
    return cat(...parts.map((p) => (typeof p === 'string' ? p.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '') : p)));
  }

  // ---------------------------------------------------------------- 点击
  isClickable(node) {
    const m = node.meta || {};
    return Boolean(m.interactionId || m.href || m.action || m.tabAttr || m.closeButton || m.confirmPay || m.demo || m.entry || m.pager || m.popoverHide || node.rp?.option || node.tag === 'BUTTON' || node.tag === 'A');
  }
  clickOf(node, ctx) {
    if (['input', 'combobox', 'radio', 'checkbox'].includes(node.kind) || ctx.static || DISPLAY_ONLY.has(node.meta?.interactionId) || !this.isClickable(node)) return null;
    const c = {
      page: this.page.page_id, frame: ctx.frame, overlay: ctx.overlay, meta: node.meta || {}, arg: node.meta?.arg, item: ctx.item, act: ctx.act,
      option: node.rp?.option, variant: ctx.variant, pager: node.meta?.pager, texts: ctx.texts || textsOf(node), levels: ctx.levels,
    };
    if (node.meta?.disabled && !c.pager) return null;
    const event = this.rules.click(c);
    if (event === undefined) {
      this.unruled.push(`${this.page.page_id}/${ctx.overlay ? `浮层 ${ctx.overlay}` : ctx.frame} 「${textsOf(node).join(' ')}」 ${JSON.stringify(node.meta)}`);
      return null;
    }
    return event;
  }
  label(node, fallback) {
    const id = node.meta?.interactionId;
    const text = clean(textsOf(node).join(' ')).slice(0, 28) || fallback;
    return id ? `${id} | ${text}` : text;
  }

  // ---------------------------------------------------------------- 摆放
  push(node, ax, ay, ctx) {
    ctx.group.children.push({ ...node, x: Math.round(ax - ctx.group.x), y: Math.round(ay - ctx.group.y) });
  }

  /** 条件部分：先在最外层占位，内容画完后再填；没有内容就去掉。 */
  conditional(cond, name, ctx, draw) {
    if (cond === false) return;
    const conds = and(...ctx.conds, cond);
    if (conds === false) return;
    if (conds === true) { draw(ctx); return; }
    const slot = ctx.base.children.length;
    ctx.base.children.push(null);
    const box = { x: ctx.base.x, y: ctx.base.y, children: [] };
    draw({ ...ctx, conds: [conds], group: box });
    const kids = box.children;
    if (!kids.length) return;
    const click = ctx.click;
    if (kids.length === 1) {
      const only = kids[0];
      ctx.base.children[slot] = { ...only, when: conds, ...(click && !only.on ? { on: { click } } : {}) };
      return;
    }
    const x = Math.min(...kids.map((k) => k.x));
    const y = Math.min(...kids.map((k) => k.y));
    ctx.base.children[slot] = {
      type: 'box', id: this.id('view'), name, layout: 'stack', x, y,
      w: Math.max(...kids.map((k) => k.x + k.w)) - x, h: Math.max(...kids.map((k) => k.y + k.h)) - y,
      when: conds, ...(click ? { on: { click } } : {}), children: kids.map((k) => ({ ...k, x: k.x - x, y: k.y - y })),
    };
  }

  place(node, ax, ay, ctx) {
    if (node.kind === 'variants') return this.placeVariants(node, ax, ay, ctx);
    if (node.kind === 'list') return this.placeList(node, ax, ay, ctx);
    if (node.kind === 'repeater') return this.placeRepeater(node, ax, ay, ctx);
    if (ctx.row && node.rp?.switch && !ctx.inSwitch) return this.placeSwitch(node, ax, ay, ctx);
    if (node.rp?.option && !node.meta?.tabAttr && !ctx.looked) return this.placeOption(node, ax, ay, ctx);
    if (node.rp?.slot === 'chat_messages') return this.placeChat(node, ax, ay, ctx);
    if (node.rp?.slot === 'unread_dot' && !ctx.dotted) {
      return this.conditional(this.model.when('has_unread', '1'), '未读角标', ctx, (c) => this.place(node, ax, ay, { ...c, dotted: true }));
    }
    const next = { ...ctx, looked: false, inSwitch: false };
    if (node.kind === 'box') return this.placeBox(node, ax, ay, next);
    if (node.kind === 'label' || node.kind === 'paragraph') return this.placeText(node, ax, ay, next);
    if (node.kind === 'button') return this.placeButton(node, ax, ay, next);
    if (node.kind === 'image') return this.placeImage(node, ax, ay, next);
    if (node.kind === 'divider') return this.push({ type: 'divider', id: this.id('line'), name: '分割线', w: Math.max(1, Math.round(node.w)), h: Math.max(1, Math.round(node.h)), direction: node.w >= node.h ? 'horizontal' : 'vertical', color: hex(node.color || node.fill) || '#E2E8F0' }, ax, ay, next);
    return this.placeField(node, ax, ay, next);
  }

  look(node) {
    const out = {};
    const fill = hex(node.fill);
    const stroke = hex(node.stroke);
    if (fill) out.fill = fill;
    if (stroke) {
      out.stroke = stroke; out.strokeWidth = node.strokeWidth || 1;
      if (node.borderSides?.length) out.borderSides = node.borderSides.reduce((m, s) => m | BORDER[s], 0);
    }
    if (node.radius) out.radius = node.radius;
    if (node.opacity !== undefined && node.opacity !== 1) out.opacity = node.opacity;
    return out;
  }

  placeBox(node, ax, ay, ctx) {
    const kids = node.children || [];
    const look = this.look(node);
    const click = this.clickOf(node, ctx);
    const only = kids.length === 1 ? kids[0] : null;
    // 胶囊标签：底色与文字合成一个元件，文字居中。
    if (only?.kind === 'label' && look.fill && !only.fill && node.h <= 30 && Math.abs(only.x - (node.w - only.x - only.w)) <= 4) {
      return this.placeText({ ...only, ...node, kind: 'label', tag: 'SPAN', text: only.text, segments: only.segments, color: only.color, fontSize: only.fontSize, fontWeight: only.fontWeight, rp: only.rp, meta: node.meta, pill: true }, ax, ay, ctx);
    }
    const visual = look.fill || look.stroke;
    if (!visual && !click && !DISPLAY_ONLY.has(node.meta?.interactionId)) {
      this.placeChildren(node, ax, ay, ctx);
      return;
    }
    if (visual && !click && !ctx.row && this.growingPlate(node, ax, ay, ctx)) {
      this.placeChildren(node, ax, ay, { ...ctx, corner: { x: ax, y: ay, w: node.w, h: node.h, r: look.radius || 0 }, limit: [ax, ax + node.w] });
      return;
    }
    const box = {
      type: 'box', id: this.id(click ? 'act' : 'box'), name: this.label(node, node.tag === 'IMG' ? '图片' : '容器'), layout: 'stack',
      w: Math.max(4, Math.round(node.w)), h: Math.max(4, Math.round(node.h)), ...look, ...(click ? { on: { click } } : {}), children: [],
    };
    const patch = this.cornerPatch(box, ax, ay, ctx);
    this.push(box, ax, ay, ctx);
    const placed = ctx.group.children.at(-1);
    if (patch) placed.children.push(patch);
    const corner = look.radius >= 8 && visual ? { x: ax, y: ay, w: node.w, h: node.h, r: look.radius } : ctx.corner;
    this.placeChildren(node, ax, ay, { ...ctx, corner, group: { x: Math.round(ax - ctx.group.x) + ctx.group.x, y: Math.round(ay - ctx.group.y) + ctx.group.y, children: placed.children }, click: click || ctx.click, limit: [ax, ax + node.w] });
  }

  /** 方角底色贴着圆角卡片的上沿或下沿时，把贴边的一侧改圆，另一侧用方块补平。 */
  cornerPatch(box, ax, ay, ctx) {
    const c = ctx.corner;
    if (!c || !box.fill || box.radius || Math.abs(ax - c.x) > 2 || Math.abs(ax + box.w - c.x - c.w) > 3) return null;
    const top = Math.abs(ay - c.y) <= 2; const bottom = Math.abs(ay + box.h - c.y - c.h) <= 3;
    const r = Math.min(c.r - 1, Math.floor(box.h / 2));
    if (top === bottom || r < 4) return null;
    const { fill, stroke, strokeWidth, borderSides } = box;
    box.radius = r;
    for (const k of ['stroke', 'strokeWidth', 'borderSides']) delete box[k];
    return { type: 'box', id: this.id('box'), name: '直角一侧', layout: 'stack', x: 0, y: top ? r : 0, w: box.w, h: box.h - r, fill, ...(stroke ? { stroke, strokeWidth, ...(borderSides ? { borderSides } : {}) } : {}), children: [] };
  }

  placeChildren(node, ax, ay, ctx) {
    const kids = node.children || [];
    kids.forEach((c, i) => {
      // 同一行里左右邻居之间的可用宽度，留给字体变宽时扩展。
      const row = kids.filter((o, j) => j !== i && o.w > 1 && o.y < c.y + c.h - 1 && o.y + o.h > c.y + 1);
      const right = Math.min(ctx.limit[1], ax + node.w > ctx.limit[1] ? ctx.limit[1] : Math.max(ax + node.w, this.look(node).fill ? 0 : ctx.limit[1]), ...row.filter((o) => o.x >= c.x + c.w - 2).map((o) => ax + o.x));
      const left = Math.max(ctx.limit[0], ...row.filter((o) => o.x + o.w <= c.x + 2).map((o) => ax + o.x + o.w));
      this.place(c, ax + c.x, ay + c.y, { ...ctx, limit: [left, right] });
    });
  }

  // ---------------------------------------------------------------- 随变量变化的局部
  placeVariants(node, ax, ay, ctx) {
    const only = node.cases.length === 1;
    const cases = [...node.cases];
    const family = this.family(node.variable);
    const known = new Set(cases.map((c) => c.value));
    const need = this.model.domain(this.page.page_id === 'm-org-checkin' && node.variable === 'tk_1' ? 'tk_1@checkin' : this.rename(node.variable, ctx) || node.variable);
    const sample = cases.find((c) => c.node.w > 2)?.node;
    for (const value of need) {
      if (known.has(value) || !sample || ctx.only) continue;
      const options = [...(this.donors.get(`${node.variable}|${value}`) || []), ...(this.donors.get(`${family}|${value}`) || [])];
      const fit = options.find((o) => o.w > 2 && Math.abs(o.w - sample.w) <= Math.max(40, sample.w * 0.4) && Math.abs(o.h - sample.h) <= Math.max(6, sample.h * 0.3))
        || options.find((o) => o.w > 2 && Math.abs(o.w - sample.w) <= 8 && o.h <= sample.h)
        || this.patch(node, value, sample);
      if (fit) { cases.push({ value, node: fit }); known.add(value); }
      else this.warn(`${this.page.page_id}/${ctx.overlay || ctx.frame} 的 ${node.variable} 缺少「${value}」时的画面`);
    }
    for (const c of cases) {
      const cond = this.cond(node.variable, c.value, ctx, only);
      const dy = ctx.bottom ? ctx.bottom - ay - c.node.h : 0;
      const vctx = { ...ctx, bottom: null, variant: { variable: node.variable, value: c.value, toggle: node.toggle, only } };
      this.conditional(cond, `${node.variable} = ${c.value}`, vctx, (cx) => this.place(c.node, c.node.anchor === 'right' && c.node.w > 2 ? ax + node.w - c.node.w : ax, ay + dy, cx));
    }
  }
  /** 采集不到的组合状态，用同款徽标换文字补齐。 */
  patch(node, value, sample) {
    if (!/^(seat_|tk_1$)/.test(node.variable)) return null;
    const words = { refunded: '已退票', rejected: '已拒绝', no_show: '已爽约' }[value];
    const gray = { fill: '#F1F5F9', color: '#475569' };
    const swap = (n) => (n.kind === 'label' ? { ...n, ...gray, text: words, segments: undefined } : { ...n, children: n.children?.map(swap) });
    return words ? swap(sample) : null;
  }

  placeOption(node, ax, ay, ctx) {
    const { variable, value } = node.rp.option;
    const cond = this.model.when(variable, value);
    const sides = [['on', cond], ['off', this.model.negate(cond)]];
    const kidsBefore = ctx.click;
    for (const [side, when] of sides) {
      let look = node.looks?.[side];
      let shaped = node;
      if (look) shaped = this.recolor(node, look);
      else {
        const donor = this.donors.get(`option:${variable}|${side}`)?.find((d) => Boolean(d.children) === Boolean(node.children));
        if (!donor) { this.warn(`${this.page.page_id}/${ctx.frame} 选项 ${variable}=${value} 缺少 ${side} 样式`); if (side !== 'on') continue; look = {}; }
        else shaped = this.recolor(node, { ...donor, children: undefined }, this.colorMap(donor));
      }
      this.conditional(when, `${value} · ${side === 'on' ? '选中' : '未选中'}`, { ...ctx, click: kidsBefore }, (c) => this.place(shaped, ax, ay, { ...c, looked: true }));
    }
  }
  colorMap(donor) {
    const map = new Map();
    const zip = (a, b) => { if (a?.color && b?.color) map.set(a.color, b.color); (a?.children || []).forEach((c, i) => zip(c, b?.children?.[i])); };
    if (donor.other) zip({ children: donor.other.children }, { children: donor.children });
    return map;
  }
  recolor(node, look, map) {
    const paint = (n, raw) => {
      const color = raw?.color ?? map?.get(n.color) ?? n.color;
      const same = raw && raw.kind === n.kind;
      return {
        ...n, color, ...(same ? { fill: raw.fill, stroke: raw.stroke, fontWeight: raw.fontWeight ?? n.fontWeight, ...(raw.raster ? { raster: raw.raster } : {}) } : {}),
        ...(n.children ? { children: n.children.map((c, i) => paint(c, raw?.children?.length === n.children.length ? raw.children[i] : null)) } : {}),
      };
    };
    return { ...node, fill: look.fill, stroke: look.stroke, strokeWidth: look.strokeWidth ?? node.strokeWidth, color: look.color ?? node.color, fontWeight: look.fontWeight ?? node.fontWeight, children: node.children?.map((c, i) => paint(c, look.children?.length === node.children.length ? look.children[i] : null)) };
  }

  // ---------------------------------------------------------------- 会增减的卡片列表
  listPlan(node, ctx) {
    const { listId } = node;
    const nodes = new Map(node.items.map((i) => [i.key, i.node]));
    let items = node.order.map((key) => ({ key, node: nodes.get(key) }));
    if (LIST_KEYS[listId]) items = LIST_KEYS[listId].filter(([, from]) => nodes.has(from)).map(([key, from]) => ({ key, node: nodes.get(from) }));
    if (listId === 'refund_rows') {
      const extra = Object.keys(TICKETS).filter((k) => k.startsWith('new_')).map((k) => ({ key: `${k}_batch`, node: this.transplant(nodes.get(k), nodes.get('1'), nodes.get('1_batch')) }));
      items.push(...extra);
    }
    const plan = this.model.list(listId, items, ctx.frame);
    const vis = new Map(items.map((i) => [i.key, plan.vis(i.key)]));
    return { items, plan, vis };
  }
  /** 卡片底板跟着列表条数变高变矮：按条数各备一块，条件显示。 */
  growingPlate(node, ax, ay, ctx) {
    const find = (n, y) => {
      if (n.kind === 'list') return [{ list: n, y: y + n.top }];
      return (n.kind === 'variants' ? [] : n.children || []).flatMap((c) => find(c, y + c.y));
    };
    const [hit, ...rest] = find(node, 0);
    if (!hit || rest.length || hit.list.rows < 2) return false;
    const { list, y } = hit;
    const tail = node.h - (y + list.rows * list.pitch - list.gap);
    if (tail < -2 || tail > 40) return false;
    const total = add(...this.listPlan(list, ctx).vis.values());
    const look = this.look(node);
    for (let n = 0; n <= list.rows; n++) {
      const h = n ? y + n * list.pitch - list.gap + tail : y + (list.empty?.h || 0) + tail;
      this.conditional(eq(total, n), `底板 · ${n} 条`, { ...ctx, click: null }, (c) => this.push({ type: 'box', id: this.id('box'), name: '底板', layout: 'stack', w: Math.round(node.w), h: Math.round(h), ...look, children: [] }, ax, ay, c));
    }
    return true;
  }
  placeList(node, ax, ay, ctx) {
    const { listId } = node;
    const look = this.look(node);
    if (look.fill || look.stroke) this.push({ type: 'box', id: this.id('box'), name: '列表底板', layout: 'stack', w: node.w, h: node.h, ...look, children: [] }, ax, ay, ctx);
    node.header.forEach((h) => this.place(h, ax + h.x, ay + h.y, ctx));
    const { items, plan, vis } = this.listPlan(node, ctx);
    for (const item of items) {
      const shown = vis.get(item.key);
      if (shown === 0) continue;
      const spots = new Map();
      // 同一张票的「用户退票」与「批量退款」两种单据互斥，只占一个位置。
      const twin = (k) => k.replace(/_batch$/, '');
      for (const order of plan.orders) {
        const ahead = order.keys.slice(0, order.keys.indexOf(item.key)).filter((k) => vis.get(k) !== 0 && twin(k) !== twin(item.key));
        const before = ahead.map((k) => vis.get(k));
        const sum = add(...before);
        const least = before.filter((x) => x === 1).length;
        const most = new Set(ahead.map(twin)).size;
        for (let p = least; p <= most; p++) {
          const at = eq(sum, p);
          if (at === false) continue;
          if (!spots.has(p)) spots.set(p, []);
          spots.get(p).push(and(order.when, at));
        }
      }
      for (const [p, ways] of spots) {
        const act = ACT_KEYS.includes(item.key) ? item.key : TICKETS[item.key]?.act;
        const inner = {
          ...ctx, item: item.key, act: act || ctx.act, isNew: item.key === 'new' || act === 'new' || ctx.isNew,
          ...(listId === 'refund_rows' ? { refund: item.key.replace(/_batch$/, '') in TICKETS ? item.key.replace(/_batch$/, '') : null } : {}),
        };
        this.conditional(and(eq(shown, 1), or(...ways)), `${clean(textsOf(item.node)[0]).slice(0, 16)} · 第 ${p + 1} 位`, inner,
          (c) => this.place(item.node, ax + node.itemX, ay + node.top + p * node.pitch, c));
      }
    }
    if (node.empty) this.conditional(eq(add(...vis.values()), 0), '暂无内容', ctx, (c) => this.place(node.empty, ax + node.itemX, ay + node.top, c));
  }
  /** 把「同一张票在两种单据里的差别」移植到另一张票上。 */
  transplant(target, from, to) {
    if (!target?.children) return from?.text !== to?.text && !/^(RF|TK|\d{4}-)/.test(to?.text || '') && to ? { ...to } : target;
    if (from?.children?.length !== target.children.length || to?.children?.length !== target.children.length) return target;
    return { ...target, children: target.children.map((c, i) => this.transplant(c, from.children[i], to.children[i])) };
  }

  // ---------------------------------------------------------------- 原生中继器
  placeRepeater(node, ax, ay, ctx) {
    const { repeaterId } = node;
    const paged = { admin_activities: 'admin_activities', admin_orders: 'admin_order_rows', admin_announcements: 'admin_announcements' }[repeaterId];
    const data = this.rules.dataset(repeaterId, node);
    this.repeaters[repeaterId] = { ...data, node, frame: ctx.frame };
    const w = Math.round(node.template.w);
    const root = { x: 0, y: 0, children: [] };
    const outer = this.used;
    this.used = new Map();
    const seen = {};
    const count = (n) => { if (n.rp?.switch) { const c = n.rp.switch.column; n.ordinal = seen[c] = (seen[c] || 0) + 1; return; } (n.children || []).forEach(count); };
    const template = structuredClone(node.template);
    count(template);
    this.place(template, 0, 0, { base: root, group: root, conds: [], limit: [0, w], frame: ctx.frame, row: repeaterId, switches: node.switches });
    this.used = outer;
    const rowsShown = paged ? 5 : node.rowsOnScreen;
    this.push({
      type: 'repeater', id: repeaterId, name: `中继器 · ${data.name}`, dataset: repeaterId, key: 'id', w, h: rowsShown * (node.rowHeight + node.rowGap) - node.rowGap,
      rowHeight: Math.round(node.rowHeight), rowGap: Math.round(node.rowGap), ...(paged ? { pageSize: 5 } : {}),
      template: { type: 'box', id: 'row', name: '行模板', layout: 'stack', w, h: Math.round(node.rowHeight), children: root.children.filter(Boolean) },
    }, ax + node.itemX, ay + node.top, ctx);
    this.repeaters[repeaterId].slot = ctx.group.children.length;
    const empty = ctx.empties?.[repeaterId];
    if (empty) this.conditional(eq(this.model.repeaterCount(repeaterId), 0), '暂无内容', ctx, (c) => this.place({ ...empty, rp: {} }, ax + node.itemX, ay + node.top, c));
  }
  placeSwitch(node, ax, ay, ctx) {
    const { column } = node.rp.switch;
    const looks = ctx.switches[column][node.ordinal];
    for (const [value, look] of Object.entries(looks)) {
      this.conditional(eq(it(column), value), `${column} = ${value}`, ctx, (c) => this.place(look, look.anchor === 'right' ? ax + node.w - look.w : ax, ay, { ...c, inSwitch: true }));
    }
  }

  // ---------------------------------------------------------------- 私信：新气泡始终贴在会话底部
  placeChat(node, ax, ay, ctx) {
    const thread = ctx.frame === 'new-thread' ? 'other' : 'photo';
    const slots = this.model.CHAT_SLOTS;
    const height = Math.round(node.h);
    const base = node.children || [];
    const sample = node.sent || this.chatSample;
    this.chatSample ||= node.sent;
    const states = Array.from({ length: slots + 1 }, (_, n) => {
      const bubbles = [...base.map((b) => ({ node: b })), ...Array.from({ length: n }, (_x, i) => ({ node: this.sentBubble(sample, node.w), slot: i + 1 }))];
      const gap = 12;
      let first = 0;
      const total = (from) => bubbles.slice(from).reduce((h, b) => h + b.node.h + gap, 4);
      while (first < bubbles.length - 1 && total(first) > height) first += 1;
      const group = { x: 0, y: 0, children: [] };
      const outer = this.used;
      this.used = new Map();
      let y = first === 0 ? 4 : Math.max(4, height - total(first) + gap - 4);
      for (const b of bubbles.slice(first)) {
        this.place(b.node, b.node.x || 0, y, { ...ctx, base: group, group, conds: [], limit: [0, node.w], chatSlot: b.slot ? `chat_${thread}_${b.slot}` : null });
        y += b.node.h + gap;
      }
      this.used = outer;
      return { id: `s${n}`, name: `已发 ${n} 条`, root: { type: 'box', id: 'thread', layout: 'stack', w: Math.round(node.w), h: height, children: group.children.filter(Boolean) } };
    });
    this.push({ type: 'dynamic-panel', id: 'chat_scroll', name: '会话消息（新消息在底部）', w: Math.round(node.w), h: height, states }, ax, ay, ctx);
  }
  sentBubble(sample, w) {
    const swap = (n) => (n.kind === 'paragraph' || (n.kind === 'label' && n.fill) ? { ...n, kind: 'paragraph', slotText: true, h: 58, w: 266, x: w - 8 - 266 } : { ...n, children: n.children?.map(swap) });
    if (!sample) throw new Error('缺少已发送气泡的样式采样');
    return { ...swap(sample), h: 76 };
  }

  // ---------------------------------------------------------------- 文字、按钮、图片、表单
  placeText(node, ax, ay, ctx) {
    const expr = node.slotText && ctx.chatSlot ? v(ctx.chatSlot) : this.textOf(node, ctx);
    const raw = clean(node.text);
    if (expr === '' || (!raw && typeof expr === 'string')) return;
    const size = node.fontSize || 14;
    const weight = node.fontWeight || 400;
    const look = this.look(node);
    const click = this.clickOf(node, ctx);
    const est = textWidth(raw, size, weight);
    const oneLine = node.kind === 'label' && node.h < Math.max(size * 1.9, 24) + (node.pill || look.fill ? 12 : 0) || (node.kind === 'label' && est <= node.w);
    const text = { fontFamily: FONT, fontSize: size, fontWeight: weight, color: hex(node.color) || '#0F172A' };
    const name = this.label(node, '文字');
    const padX = node.padX || 0;
    const visual = look.fill || look.stroke;
    const pill = node.pill || (visual && oneLine && node.h <= 40 && (node.align === 'center' || textWidth(raw, size, weight, 0) + padX * 2 >= node.w * 0.8));

    if (visual && !pill) {
      // 整块提示、表头、气泡：底板与文字分开，文字按内边距摆放。
      this.push({ type: 'box', id: this.id('box'), name: '底板', layout: 'stack', w: Math.round(node.w), h: Math.round(node.h), ...look, ...(click ? { on: { click } } : {}), children: [] }, ax, ay, ctx);
      const padY = node.kind === 'label' ? 0 : node.padY || 0;
      const inner = { ...node, fill: null, stroke: null, radius: 0, padX: 0, padY: 0, meta: {}, w: node.w - padX * 2, h: node.h - padY * 2 };
      return this.placeText(inner, ax + padX, ay + padY, { ...ctx, limit: [ax, ax + node.w - padX / 2], ...(click ? { static: true } : {}) });
    }
    if (pill) {
      const w = Math.max(node.w, Math.min(textWidth(raw, size, weight, 6), ctx.limit[1] - ctx.limit[0]));
      let x = node.anchor === 'right' ? Math.max(ctx.limit[0], ax + node.w - w) : ax;
      if (x + w > ctx.limit[1]) x = Math.max(ctx.limit[0], ctx.limit[1] - w);
      return this.push({ type: 'label', id: this.id('tag'), name, w: Math.ceil(w), h: Math.round(node.h), text: expr, ...text, align: 'center', ...look, ...(click ? { on: { click } } : {}) }, x, ay, ctx);
    }
    const align = node.align || (node.anchor === 'right' && oneLine ? 'right' : 'left');
    // 居中文字向两侧对称放宽，靠左文字向右放宽。
    const middle = ax + node.w / 2;
    const room = align === 'center' ? Math.max(node.w, 2 * Math.min(middle - ctx.limit[0], ctx.limit[1] - middle)) : align === 'right' ? Math.max(node.w, ax + node.w - ctx.limit[0]) : Math.max(node.w, ctx.limit[1] - ax);
    if (oneLine) {
      let fs = size;
      while (fs > Math.max(11, size - 2) && inkWidth(raw, fs, weight) > room) fs -= 1;
      if (inkWidth(raw, fs, weight) <= room || node.ellipsis || ctx.row || !/[\p{Script=Han}]/u.test(raw)) {
        const want = typeof expr === 'string' ? Math.max(node.w, textWidth(raw, fs, weight)) : Math.max(node.w, textWidth(raw, fs, weight) + 24);
        const w = Math.min(Math.max(want, 8), Math.max(room, node.w));
        const h = Math.max(Math.round(node.h), Math.ceil(fs * 1.5) + 1);
        return this.push({ type: 'label', id: this.id('text'), name, w: Math.ceil(w), h, text: expr, ...text, fontSize: fs, align, ...(click ? { on: { click } } : {}) }, align === 'center' ? middle - w / 2 : align === 'right' ? ax + node.w - w : ax, ay - Math.round((h - node.h) / 2), ctx);
      }
    }
    const lineHeight = Math.max(Math.round(node.lineHeight || size * 1.45), Math.ceil(size * 1.35));
    const w = Math.max(node.w, Math.min(room, node.w + 6));
    const lines = Math.max(1, Math.ceil(textWidth(raw, size, weight, 0) / Math.max(24, w - 4)));
    return this.push({ type: 'paragraph', id: this.id('para'), name, w: Math.ceil(w), h: Math.max(Math.round(node.h), lines * lineHeight + 2), text: expr, ...text, lineHeight, align, ...(click ? { on: { click } } : {}) }, ax, ay, ctx);
  }

  placeButton(node, ax, ay, ctx) {
    const click = this.clickOf(node, ctx);
    const expr = this.textOf(node, ctx);
    const look = this.look(node);
    const size = node.fontSize || 14;
    let fs = size;
    const est = (s) => inkWidth(clean(node.text), s, node.fontWeight || 600) + 4;
    const room = Math.max(node.w, ctx.limit[1] - ax);
    while (fs > Math.max(11, size - 1) && est(fs) > node.w) fs -= 1;
    const w = Math.min(Math.max(node.w, Math.ceil(est(fs))), room);
    this.push({
      type: 'button', id: this.id('btn'), name: this.label(node, '按钮'), w: Math.round(w), h: Math.round(node.h), text: expr,
      fontFamily: FONT, fontSize: fs, fontWeight: node.fontWeight || 600, color: hex(node.color) || '#0F172A', align: node.align || 'center',
      ...(look.fill ? {} : { variant: 'ghost' }), ...look, ...(click ? { on: { click } } : {}),
    }, ax, ay, ctx);
  }

  placeImage(node, ax, ay, ctx) {
    const click = this.clickOf(node, ctx);
    if (!node.raster) { this.warn(`${this.page.page_id}/${ctx.frame} 有图片没有导出`); return; }
    const file = path.basename(node.raster);
    this.assets.add(file);
    this.push({ type: 'image', id: this.id('img'), name: clean(node.alt || '').slice(0, 28) || (node.tag === 'SVG' || node.tag === 'svg' ? '图标' : '图片'), w: Math.max(2, Math.round(node.w)), h: Math.max(2, Math.round(node.h)), src: `assets/${file}`, ...(node.radius ? { radius: node.radius } : {}), ...(node.opacity !== undefined && node.opacity !== 1 ? { opacity: node.opacity } : {}), ...(click ? { on: { click } } : {}) }, ax, ay, ctx);
  }

  placeField(node, ax, ay, ctx) {
    const meta = node.meta || {};
    const common = { fontFamily: FONT, fontSize: node.fontSize || 14, color: hex(node.color) || '#0F172A' };
    if (node.kind === 'radio' || node.kind === 'checkbox') {
      const group = `${this.page.page_id}_${this.where}_${node.radioGroup || 'g'}`;
      if (node.stroke) this.push({ type: 'box', id: this.id('box'), name: '选项底板', layout: 'stack', w: Math.round(node.w), h: Math.round(node.h), fill: '#FFFFFF', stroke: '#CBD5E1', strokeWidth: 1, ...(node.radius ? { radius: node.radius } : {}), children: [] }, ax, ay, ctx);
      const text = clean(node.text);
      while (common.fontSize > 11 && textWidth(text, common.fontSize, 400, 22) > node.w - 12) common.fontSize -= 1;
      return this.push({ type: node.kind, id: this.id(node.kind), name: this.label(node, '选项'), w: Math.round(node.w) - 10, h: Math.min(24, Math.round(node.h)), text, checked: Boolean(node.checked), ...common, color: '#0F172A', ...(node.kind === 'radio' ? { group: rpId(group) } : {}) }, ax + 8, ay + Math.max(0, (node.h - 24) / 2), ctx);
    }
    const id = `inp_${this.inputs.length + 1}`;
    this.inputs.push({ id, field: meta.field, kind: node.kind, multiline: Boolean(node.multiline) });
    const c = { page: this.page.page_id, frame: ctx.frame, overlay: ctx.overlay, meta, inputId: id };
    const change = this.rules.change(c);
    const on = change ? { on: { change } } : {};
    const box = { id, name: this.label(node, clean(node.placeholder || '').slice(0, 24) || '输入框'), w: Math.round(node.w), h: Math.round(node.h), ...common };
    if (node.kind === 'combobox') return this.push({ type: 'combobox', ...box, options: node.options.map(clean), selectedIndex: Math.max(0, node.selectedIndex || 0), ...on }, ax, ay, ctx);
    return this.push({
      type: node.multiline ? 'textarea' : 'input', ...box, native: true, value: clean(node.value), placeholder: clean(node.placeholder), fontWeight: node.fontWeight || 400,
      ...this.look(node), ...(node.padLeft > 20 ? { textPaddingX: Math.round(node.padLeft) } : {}), ...on,
    }, ax, ay, ctx);
  }
}
