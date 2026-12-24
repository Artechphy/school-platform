#!/usr/bin/env node
/**
 * 采集树（rp-ir.json）→ RP/1 工程源码。
 *   移动端  390×844 固定画框：状态栏 44 + 顶栏 + 可滚动内容面板 + 固定底栏
 *   后台    1440×900 固定画布，超出一屏的内容放进可滚动面板
 *   画布右侧放评审说明与身份切换，不占用主画面
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT_DIR, getCumulativePages, loadSpecs } from '../../../../checks/lib/meta.mjs';
import { assertBinding, matchesIds, rp1Dir, zeeCommit } from './build-inputs.mjs';
import { createRules } from './interaction-rules.mjs';
import { ACT_KEYS, and, buildModel, v } from './rp-model.mjs';
import { FONT, Renderer, altPanel, rpId, stateId, textWidth } from './rp-render.mjs';
import { auditBundle } from './validate-rp1.mjs';

const TOAST_MS = 1800;
const NOTE_GAP = 32;
const NOTE_W = 280;

function parseArgs(argv) {
  const opts = { ir: path.join(ROOT_DIR, 'handoff', 'rp-ir.json'), rasterDir: path.join(ROOT_DIR, 'handoff', 'assets-raster'), outDir: null, bundle: null, loose: false };
  for (const arg of argv) {
    if (arg.startsWith('--ir=')) opts.ir = path.resolve(arg.slice(5));
    else if (arg.startsWith('--raster-dir=')) opts.rasterDir = path.resolve(arg.slice(13));
    else if (arg.startsWith('--out-dir=')) opts.outDir = path.resolve(arg.slice(10));
    else if (arg.startsWith('--bundle=')) opts.bundle = arg.slice(9);
    else if (arg === '--verbose') opts.verbose = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return opts;
}

const box = (id, name, x, y, w, h, children = [], more = {}) => ({ type: 'box', id, name, layout: 'stack', x, y, w, h, ...more, children });
const label = (id, name, x, y, w, h, text, more = {}) => ({ type: 'label', id, name, x, y, w, h, text, fontFamily: FONT, fontSize: 13, color: '#0F172A', ...more });

function statusBar(w) {
  const bar = (id, x, h) => box(id, '信号', x, 28 - h, 3, h, [], { fill: '#0F172A', radius: 1 });
  return box('status_bar', '系统状态栏', 0, 0, w, 44, [
    label('status_time', '时间', 24, 12, 60, 22, '9:41', { fontSize: 15, fontWeight: 600 }),
    bar('signal_1', 312, 5), bar('signal_2', 317, 7), bar('signal_3', 322, 9), bar('signal_4', 327, 11),
    box('battery', '电池', 340, 17, 24, 12, [box('battery_level', '电量', 2, 2, 17, 8, [], { fill: '#0F172A', radius: 2 })], { stroke: '#0F172A', strokeWidth: 1, radius: 3 }),
    box('battery_tip', '电池头', 365, 21, 2, 4, [], { fill: '#0F172A', radius: 1 }),
  ], { fill: '#FFFFFF' });
}

/** 面板状态的根容器不能写 x/y，否则审计会把它当成绝对坐标。 */
const stateRoot = (id, name, w, h, children) => ({ type: 'box', id, name, layout: 'stack', w, h, children });

const walk = (node, visit) => {
  if (!node) return;
  visit(node);
  (node.children || []).forEach((c) => walk(c, visit));
  (node.cases || []).forEach((c) => walk(c.node, visit));
  (node.items || []).forEach((c) => walk(c.node, visit));
};
/** 去掉外边距后内容实际到达的底边。 */
function contentBottom(node, y = 0) {
  const visual = node.fill || node.stroke || !['box', 'variants', 'list', 'repeater'].includes(node.kind);
  if (visual && node.tag !== 'MAIN') return y + node.h;
  if (node.kind === 'list' || node.kind === 'repeater') return y + node.h;
  return Math.max(0, ...[...(node.children || []), ...(node.cases || []).map((c) => c.node)].map((c) => contentBottom(c, y + c.y)));
}

function compilePage(irPage, shared) {
  const { model, rules, assets, bundlePages, warn } = shared;
  const mobile = irPage.end === 'mobile';
  const W = irPage.viewport.width;
  const H = irPage.viewport.height;
  const top = mobile ? 44 : 0;
  const pid = rpId(irPage.page_id);
  const r = new Renderer({ page: irPage, model, rules, assets, warn });
  const inputs = new Map();
  const frames = irPage.frames;
  const actOf = (id) => {
    if (id === 'available') return 'singer';
    if (id === 'full-waitlist') return 'photo';
    if (id === 'detail-drawer') return 'hackathon';
    const m = /^(?:act|drawer|select|success|limit)-(.+?)(?:-(?:rejected|published|cancelled))?$/.exec(id);
    return m && ACT_KEYS.includes(m[1]) ? m[1] : null;
  };
  const isNew = (id) => /(^|[-_])new($|[-_](active|refunded|locked|album|rejected|published|cancelled))/.test(id) && !/^new_(singer|marathon|hackathon)/.test(id) && id !== 'new-thread';
  const levels = () => {
    let found = null;
    frames.forEach((f) => walk(f.body.root, (n) => { if (n.kind === 'combobox' && n.meta?.field === 'level') found = n.options.map((o, i) => [o, n.optionValues[i]]); }));
    return found;
  };
  const ctxOf = (f) => ({ frame: f.id, act: actOf(f.id), isNew: isNew(f.id), empties: f.empties, levels: levels() });

  const root = [];
  const load = rules.load(irPage.page_id);

  // ---- 顶栏 / 后台框架
  r.scope('page');
  const first = frames[0];
  const header = first.header;
  const chrome = first.chrome;
  let bodyTop = top;
  if (mobile) bodyTop = top + (header ? Math.round(header.h) : 0);

  // ---- 底栏：只有标签栏时直接放在页面上；画面之间不同则用面板切换
  const footers = frames.map((f) => f.footer);
  const minFooter = mobile ? Math.min(...footers.map((f) => (f ? Math.round(f.h) : 0))) : 0;
  const maxFooter = mobile ? Math.max(...footers.map((f) => (f ? Math.round(f.h) : 0))) : 0;
  const bodyY = mobile ? bodyTop : Math.round(first.body.y);
  const bodyX = Math.round(first.body.x);
  const bodyH = mobile ? H - bodyTop - minFooter : H - bodyY;
  const bodyW = Math.round(first.body.w);

  // ---- 内容
  const single = frames.length === 1 && contentBottom(first.body.root) <= bodyH;
  const renderBody = (f, x, y) => {
    const kids = r.renderRegion(f.body.root, x, y, f.body.w, f.body.h, ctxOf(f));
    return kids;
  };
  let content;
  if (single) {
    const kids = renderBody(first, bodyX, bodyY);
    inputs.set(first.id, { prefix: '', list: r.inputs });
    content = kids;
  } else {
    const states = frames.map((f) => {
      r.scope(f.id);
      const kids = renderBody(f, 0, 0);
      inputs.set(f.id, { prefix: `page_states/${stateId(f.id)}/`, list: r.inputs });
      const extra = mobile ? Math.round(f.footer?.h || 0) - minFooter : 0;
      const bottom = Math.max(bodyH, 16 + extra + Math.max(0, ...kids.map((k) => k.y + k.h)));
      if (bottom > bodyH) kids.push(box('end', '底部留白', 0, bottom - 2, 2, 2, []));
      return { id: stateId(f.id), name: f.id, root: stateRoot('content', f.id, bodyW, bottom, kids) };
    });
    content = [{ type: 'dynamic-panel', id: 'page_states', name: `${irPage.title} · 内容区（上下滚动）`, x: bodyX, y: bodyY, w: bodyW, h: bodyH, states }];
  }
  r.scope('page');
  // 中继器落在内容面板里时，由同一画面里的「数据同步」小面板在载入后写回数据。
  const syncIn = new Set();
  if (!single) {
    for (const [id, rep] of Object.entries(r.repeaters)) {
      const state = content[0].states.find((s) => s.id === stateId(rep.frame));
      state.root.children.push({
        type: 'dynamic-panel', id: `sync_${id}`, name: '数据同步（不可见）', x: 0, y: 0, w: 4, h: 4,
        states: ['s0', 's1'].map((s) => ({ id: s, name: s, root: stateRoot('dot', s, 4, 4, []) })),
        on: { statechange: { raw: rules.syncActions(id) } },
      });
      syncIn.add(id);
    }
  }

  if (chrome) root.push(...r.renderRegion(chrome.root, 0, 0, W, H, { frame: first.id, chrome: true }).map((n) => clampTo(n, H)));
  root.push(...content);
  if (mobile) root.push(statusBar(W));
  if (header) root.push(...r.renderRegion(header.root, 0, top, W, header.h, { frame: first.id }));
  if (mobile) {
    const tabBar = (f) => withDot(f.footer.root, shared.dot);
    const plain = frames.every((f) => f.footer_kind === 'tab-bar' || !f.footer);
    if (plain) root.push(...r.renderRegion(tabBar(first), 0, H - first.footer.h, W, first.footer.h, { frame: first.id }));
    else {
      root.push({
        type: 'dynamic-panel', id: 'page_footer', name: '底部固定栏', x: 0, y: H - maxFooter, w: W, h: maxFooter,
        states: frames.map((f) => {
          r.scope(`${f.id}_footer`);
          const y = maxFooter - Math.round(f.footer.h);
          return { id: stateId(f.id), name: f.id, root: stateRoot('bar', f.id, W, maxFooter, r.renderRegion(f.footer_kind === 'tab-bar' ? tabBar(f) : f.footer.root, 0, y, W, f.footer.h, { ...ctxOf(f), footer: true })) };
        }),
      });
      r.scope('page_end');
    }
  }

  // ---- 浮层
  if (irPage.overlays.length) {
    root.push({
      type: 'dynamic-panel', id: 'page_overlay', name: '弹窗与抽屉', x: 0, y: 0, w: W, h: H, visible: false,
      states: [{ id: 'closed', name: '收起', root: stateRoot('closed_layer', '收起', W, H, []) }].concat(irPage.overlays.map((o) => {
        r.scope(o.id);
        const kids = r.renderRegion(o.root, o.x, o.y + top, o.w, o.h, { frame: frames[0].id, overlay: o.id, act: actOf(o.id), isNew: isNew(o.id) });
        inputs.set(`overlay:${o.id}`, { prefix: `page_overlay/${stateId(o.id)}/`, list: r.inputs });
        return { id: stateId(o.id), name: o.id, root: stateRoot('layer', o.id, W, H, [box('dim', '遮罩', 0, 0, W, H, [], { fill: o.kind === 'popover' ? '#0F172A1A' : '#0F172A80' }), ...kids]) };
      })),
    });
  }

  // ---- 轻提示
  const toastW = mobile ? 342 : 560;
  root.push(label('rp_feedback', '轻提示', Math.round((W - toastW) / 2), H - (mobile ? maxFooter + 56 : 84), toastW, 40, ' ', { visible: false, fill: '#0F172AE6', color: '#FFFFFF', radius: 20, align: 'center', fontSize: 13 }));

  // ---- 画布右侧的评审说明
  const note = rules.note(irPage.page_id);
  let canvasW = W;
  if (note) {
    canvasW = W + NOTE_GAP + NOTE_W;
    const x = W + NOTE_GAP;
    const kids = [label('note_title', '说明标题', 16, 14, NOTE_W - 32, 24, '评审说明（不属于产品界面）', { fontSize: 13, fontWeight: 700, color: '#92400E' })];
    let y = 46;
    note.lines.forEach((line, i) => {
      const lines = Math.max(1, Math.ceil(textWidth(line, 12, 400, 0) / (NOTE_W - 40)));
      kids.push({ type: 'paragraph', id: `note_line_${i + 1}`, name: '说明', x: 16, y, w: NOTE_W - 32, h: lines * 19 + 2, text: line, fontFamily: FONT, fontSize: 12, lineHeight: 19, color: '#78350F' });
      y += lines * 19 + 6;
    });
    note.buttons.forEach((b, i) => {
      kids.push({ type: 'button', id: `note_btn_${i + 1}`, name: b.id ? `${b.id} | ${b.label}` : b.label, x: 16, y: y + 6, w: NOTE_W - 32, h: 34, text: b.label, fontFamily: FONT, fontSize: 12, fontWeight: 600, align: 'center', fill: '#FFFFFF', stroke: '#F59E0B', strokeWidth: 1, radius: 8, color: '#92400E', on: { click: b.event } });
      y += 42;
    });
    root.push(box('review_note', '评审说明', x, 0, NOTE_W, y + 16, kids, { fill: '#FFFBEB', stroke: '#FCD34D', strokeWidth: 1, radius: 12 }));
  }

  if (r.unruled.length) throw new Error(`有控件没有业务规则：\n${[...new Set(r.unruled)].join('\n')}`);

  // ======== 把简写动作展开成原生动作 ========
  const frameIds = new Set(frames.map((f) => f.id));
  const footerPanel = root.some((n) => n.id === 'page_footer');
  const resolveInput = (ref, scope) => {
    const inScope = scope.overlay ? `overlay:${scope.overlay}` : ref.frame || scope.frame;
    const entry = inputs.get(inScope) || inputs.get(frames[0].id);
    const hit = ref.ref === 'inp' ? entry.list.find((i) => i.field === ref.field) : entry.list.find((i) => i.id === ref.ref);
    if (!hit) throw new Error(`${irPage.page_id} 找不到输入框 ${JSON.stringify(ref)}（${inScope}）`);
    return entry.prefix + hit.id;
  };
  const deep = (value, scope) => {
    if (Array.isArray(value)) return value.map((x) => deep(x, scope));
    if (!value || typeof value !== 'object') return value;
    if (value.widget) return { widget: { ref: resolveInput(value.widget, scope) } };
    return Object.fromEntries(Object.entries(value).map(([k, x]) => [k, deep(x, scope)]));
  };
  const repPath = (id) => (syncIn.has(id) ? `page_states/${stateId(r.repeaters[id].frame)}/${id}` : id);
  const toFrame = (id) => {
    if (!frameIds.has(id)) throw new Error(`${irPage.page_id} 没有画面 ${id}`);
    return [
      ...(single || frames.length === 1 ? [] : [{ type: 'set-panel-state', target: { ref: 'page_states' }, state: stateId(id) }]),
      ...(footerPanel ? [{ type: 'set-panel-state', target: { ref: 'page_footer' }, state: stateId(id) }] : []),
    ];
  };
  const expandList = (actions, scope) => {
    const out = [];
    let toasted = false;
    let left = false;
    for (const a of actions.flat(9).filter(Boolean)) {
      if (!a.do) {
        if (a.type === 'set-text') out.push({ ...deep(a, scope), target: { ref: resolveInput(a.target, scope) } });
        else if (a.target?.ref && a.type.startsWith('data-')) out.push({ ...deep(a, scope), target: { ref: repPath(a.target.ref) } });
        else out.push(deep(a, scope));
      } else if (a.do === 'toast') {
        out.push({ type: 'set-text', target: { ref: 'rp_feedback' }, text: deep(a.text, scope) }, { type: 'show', target: { ref: 'rp_feedback' } });
        toasted = true;
      } else if (a.do === 'go') {
        const target = rpId(a.page);
        if (bundlePages.has(target)) { out.push({ type: 'link', page: target }); left = true; }
        else { out.push({ type: 'set-text', target: { ref: 'rp_feedback' }, text: '目标页面在完整原型里，本切片未包含' }, { type: 'show', target: { ref: 'rp_feedback' } }); toasted = true; }
      } else if (a.do === 'reload') { out.push({ type: 'link', page: pid }); left = true;
      } else if (a.do === 'frame') out.push(...toFrame(a.id));
      else if (a.do === 'open') {
        if (!irPage.overlays.some((o) => o.id === a.id)) throw new Error(`${irPage.page_id} 没有浮层 ${a.id}`);
        out.push({ type: 'set-panel-state', target: { ref: 'page_overlay' }, state: stateId(a.id) }, { type: 'show', target: { ref: 'page_overlay' } });
      } else if (a.do === 'close') out.push({ type: 'hide', target: { ref: 'page_overlay' } });
      else if (a.do === 'panel') out.push({ type: 'set-panel-state', target: { ref: `${single ? '' : `page_states/${stateId(a.frame)}/`}${a.id}` }, state: a.state });
      else if (a.do === 'carry') {
        const from = inputs.get(scope.frame);
        const to = inputs.get(a.to);
        to.list.forEach((i, n) => { if (i.kind !== 'combobox' && !i.multiline && from.list[n]?.kind === i.kind) out.push({ type: 'set-text', target: { ref: to.prefix + i.id }, text: { widget: { ref: from.prefix + from.list[n].id } } }); });
      } else if (a.do === 'sync') {
        if (syncIn.has(a.rep)) out.push({ type: 'set-panel-state', target: { ref: `page_states/${stateId(r.repeaters[a.rep].frame)}/sync_${a.rep}` }, state: 's1' });
        else out.push(...expandList(rules.syncActions(a.rep), scope));
      } else throw new Error(`未知动作 ${a.do}`);
    }
    if (toasted && !left) out.push({ type: 'wait', ms: TOAST_MS }, { type: 'hide', target: { ref: 'rp_feedback' } });
    return out;
  };
  /** 「重新选择画面」：把本次刚写入的变量代入条件，展开成多个分支。 */
  const chooseCases = (actions) => {
    const rest = actions.filter((a) => a.do !== 'choose');
    const now = Object.fromEntries(rest.filter((a) => a.type === 'set-variable' && typeof a.value !== 'object').map((a) => [a.variable, a.value]));
    const js = { '==': (a, b) => a === b, '!=': (a, b) => a !== b };
    const plug = (e) => {
      if (!e || typeof e !== 'object') return e;
      if (e.variable in now) return now[e.variable];
      if (e.op === '&&') return and(plug(e.left), plug(e.right));
      if (js[e.op]) { const [a, b] = [plug(e.left), plug(e.right)]; return typeof a !== 'object' && typeof b !== 'object' ? js[e.op](a, b) : { ...e, left: a, right: b }; }
      return e;
    };
    return rules.CHOICES[irPage.page_id].map(([name, when, id]) => ({ label: name, when: when && plug(when), actions: [...rest, { do: 'frame', id }] })).filter((c) => c.when !== false);
  };
  const expand = (event, scope) => {
    let list = event.cases || [{ label: '执行操作', when: null, actions: [event].flat(9) }];
    list = list.flatMap((c) => (c.actions.some?.((a) => a?.do === 'choose') ? chooseCases(c.actions) : [c]));
    const out = [];
    for (const c of list) {
      if (c.when === false) continue;
      const always = c.when === null || c.when === undefined || c.when === true;
      out.push({ label: c.label, ...(always ? { else: true } : { when: deep(c.when, scope) }), actions: expandList(c.actions, scope) });
      if (always) break;
    }
    if (out.length === 1 && out[0].else) return out[0].actions;
    return { cases: out };
  };
  const finish = (node, scope) => {
    if (node.on) {
      for (const [name, event] of Object.entries(node.on)) node.on[name] = expand(event.raw || event, scope);
    }
    (node.children || []).forEach((c) => finish(c, scope));
    if (node.template) finish(node.template, scope);
    (node.states || []).forEach((s) => {
      const overlay = node.id === 'page_overlay' ? irPage.overlays.find((o) => stateId(o.id) === s.id)?.id : scope.overlay;
      const frame = node.id === 'page_states' || node.id === 'page_footer' ? frames.find((f) => stateId(f.id) === s.id)?.id : scope.frame;
      finish(s.root, { frame, overlay });
    });
  };
  const scope0 = { frame: frames[0].id, overlay: null };
  const tree = box('root', irPage.title, 0, 0, canvasW, H, dedupeIds(root), { fill: hexOf(first.background) });
  finish(tree, scope0);
  if (mobile && !single) belowFold(content[0], bodyY, H - maxFooter);
  const views = altPanels(tree).map((ref) => ({ type: 'set-panel-state', target: { ref }, state: 'view' }));
  let loaded = load && expand(load, scope0);
  if (views.length) {
    if (!loaded) loaded = views;
    else if (Array.isArray(loaded)) loaded = [...loaded, ...views];
    else {
      loaded.cases.forEach((c) => c.actions.push(...views));
      if (!loaded.cases.at(-1).else) loaded.cases.push({ label: '其余情况', else: true, actions: views });
    }
  }
  return {
    page: { id: pid, name: irPage.title, canvas: { w: canvasW, h: H }, ...(loaded && (loaded.cases || loaded.length) ? { on: { load: loaded } } : {}), root: tree },
    repeaters: r.repeaters,
  };
}

/** 需要在载入时翻到「内容」一格的互斥画面。 */
function altPanels(node, prefix = '') {
  const out = [];
  if (node.type === 'dynamic-panel' && node.id.startsWith('alt_')) out.push(prefix + node.id);
  (node.children || []).forEach((c) => out.push(...altPanels(c, prefix)));
  (node.states || []).forEach((s) => out.push(...altPanels(s.root, `${prefix}${node.id}/${s.id}/`)));
  return out;
}
/**
 * 首个画面里，落在底栏后面、要滚动才看得到的文字，设计稿里先隐藏，载入时恒显示。
 * 只影响设计稿的静态外观，预览时与正常内容一致。
 */
function belowFold(panel, panelY, footerY) {
  const behind = (n, y) => (n.text !== undefined && y + n.h > footerY && y < 844) || (n.children || []).some((c) => behind(c, y + c.y));
  const visit = (n, y) => {
    if (n.visible === false || n.type === 'repeater') return;
    if (n.when) { if (behind(n, y)) n.visible = false; return; }
    if (n.text !== undefined && y + n.h > footerY && y < 844) { n.visible = false; n.when = { op: '==', left: 1, right: 1 }; return; }
    (n.children || []).forEach((c) => visit(c, y + c.y));
  };
  const { root } = panel.states[0];
  root.children = root.children.map((c) => {
    if (c.when && c.visible === false && c.type !== 'dynamic-panel' && behind(c, panelY + c.y)) return altPanel(c);
    visit(c, panelY + c.y);
    return c;
  });
}

const hexOf = (c) => (/^#[0-9a-f]{6}/i.test(c || '') ? c.slice(0, 7).toUpperCase() : '#F8FAFC');
function clampTo(n, h) { return n.y + n.h > h ? { ...n, h: h - n.y } : n; }
/** 页面层由几次独立渲染拼成，补上不重复的编号。 */
function dedupeIds(nodes) {
  const used = new Set();
  const visit = (n) => {
    let { id } = n;
    for (let i = 2; used.has(id); i++) id = `${n.id}_${i}`;
    used.add(id);
    n.id = id;
    (n.children || []).forEach(visit);
  };
  nodes.forEach(visit);
  return nodes;
}
/** 采集时恰好没有未读的页面也要有角标位置，借用首页的那一个。 */
function withDot(root, dot) {
  let has = false;
  walk(root, (n) => { if (n.rp?.slot === 'unread_dot') has = true; });
  if (has || !dot) return root;
  const copy = structuredClone(root);
  walk(copy, (n) => {
    if (n.meta?.href === '/m/messages') { const host = n.children.find((c) => c.children?.some((x) => x.kind === 'image')) || n; host.children.push(structuredClone(dot)); }
  });
  return copy;
}

function compileBundle(bundleName, domain, irPages, shared) {
  const assets = new Set();
  const warnings = new Set();
  const bundlePages = new Set(irPages.map((p) => rpId(p.page_id)));
  const compiled = irPages.map((p) => compilePage(p, { ...shared, assets, bundlePages, warn: (w) => warnings.add(w) }));
  const models = {};
  const datasets = {};
  for (const { repeaters } of compiled) {
    for (const [id, rep] of Object.entries(repeaters)) {
      models[`M_${id}`] = rep.types;
      datasets[id] = { model: `M_${id}`, rows: rep.rows };
    }
  }
  const pages = compiled.map((c) => c.page);
  // 切片里只保留用得到的变量。
  const used = new Set();
  const read = (x) => { if (!x || typeof x !== 'object') return; if (typeof x.variable === 'string') used.add(x.variable); Object.values(x).forEach(read); };
  read(pages);
  const variables = Object.fromEntries(Object.entries(shared.model.variables).filter(([k]) => used.has(k)));
  return { spec: { language: 'rp/1', target: 9, name: bundleName, domain, theme: 'enterprise-light', models, datasets, variables, pages }, stats: { usedAssets: assets }, warnings: [...warnings] };
}

function assertCapture(rpIr, iaRoutes) {
  assertBinding(rpIr);
  const expected = getCumulativePages(iaRoutes, rpIr.slice);
  if (!matchesIds(rpIr.pages.map((page) => page.page_id), expected.map((page) => page.page_id))) {
    throw new Error(`IR slice ${rpIr.slice} page set does not match specs/ia-routes.json`);
  }
  for (const page of rpIr.pages) {
    const route = expected.find((entry) => entry.page_id === page.page_id);
    if (page.slice !== route.slice || page.end !== route.end || !matchesIds(page.states.map((s) => s.state), route.capture_states)) {
      throw new Error(`IR capture state set is incomplete or invalid for ${page.page_id}`);
    }
  }
  if (rpIr.slice === 'ALL' && (expected.length !== 25 || expected.flatMap((p) => p.capture_states).length !== 54)) {
    throw new Error('Full bundle requires 25 pages and 54 canonical captures');
  }
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const ir = JSON.parse(fs.readFileSync(opts.ir, 'utf8'));
  const { iaRoutes } = loadSpecs();
  assertCapture(ir, iaRoutes);
  const full = ir.slice === 'ALL';
  const partialName = ir.slice === 'S0' ? 's0-probe' : `slice-${ir.slice.toLowerCase()}`;
  if (!full && opts.bundle && opts.bundle !== partialName) throw new Error(`Slice ${ir.slice} cannot produce ${opts.bundle}; only ${partialName} is allowed`);
  const outDir = opts.outDir || (full ? (opts.bundle ? path.join(rp1Dir, 'single', opts.bundle) : rp1Dir) : path.join(rp1Dir, 'slices', ir.slice));
  if ((!full || opts.bundle) && fs.existsSync(path.join(outDir, 'xiaoju-all.rp1.json')) && opts.bundle !== 'xiaoju-all') {
    throw new Error('A partial or single-bundle compile needs a separate output directory from the full 4-bundle handoff/rp1');
  }
  const protectedDir = path.join(ROOT_DIR, 'axure-win');
  let physicalDir = outDir;
  while (!fs.existsSync(physicalDir)) physicalDir = path.dirname(physicalDir);
  const writeDir = path.resolve(fs.realpathSync(physicalDir), path.relative(physicalDir, outDir));
  if (writeDir === protectedDir || writeDir.startsWith(protectedDir + path.sep)) throw new Error('axure-win is Windows-only');

  const model = buildModel(ir);
  const rules = createRules(model, ir);
  let dot = null;
  walk(ir.pages.find((p) => p.page_id === 'm-home')?.frames[0].footer.root, (n) => { if (n.rp?.slot === 'unread_dot') dot ||= n; });
  const shared = { model, rules, dot };

  const bundles = full ? [
    ['s0-probe', 'mobile', ir.pages.filter((p) => p.slice === 'S0')],
    ['xiaoju-mobile', 'mobile', ir.pages.filter((p) => p.end === 'mobile')],
    ['xiaoju-admin', 'web', ir.pages.filter((p) => p.end !== 'mobile')],
    ['xiaoju-all', 'web', ir.pages],
  ] : [[partialName, 'mobile', ir.pages]];
  if (opts.bundle && !bundles.some(([name]) => name === opts.bundle)) throw new Error(`Unknown bundle: ${opts.bundle}`);
  const compiled = bundles.filter(([name]) => !opts.bundle || opts.bundle === name)
    .map(([name, domain, pages]) => ({ ...compileBundle(`校聚 · ${name}`, domain, pages, shared), file: `${name}.rp1.json` }));
  const warnings = [...new Set(compiled.flatMap((c) => c.warnings))];
  if (warnings.length) console.error(`提醒 ${warnings.length} 条\n${warnings.join('\n')}`);

  const assetDir = path.join(outDir, 'assets');
  fs.rmSync(assetDir, { recursive: true, force: true });
  fs.mkdirSync(assetDir, { recursive: true });
  for (const name of new Set(compiled.flatMap(({ stats }) => [...stats.usedAssets]))) fs.copyFileSync(path.join(opts.rasterDir, name), path.join(assetDir, name));
  const texts = compiled.map(({ spec, file }) => ({ spec, file, text: JSON.stringify(spec, null, 1) }));
  for (const { file, text } of texts) fs.writeFileSync(path.join(outDir, file), text);
  const summaries = texts.map(({ spec, file, text }) => {
    const result = auditBundle(spec, path.join(outDir, file), iaRoutes, ir);
    if (!result.ok) throw new Error(`${file}: ${result.errors.join('; ')}`);
    return { file, sha256: crypto.createHash('sha256').update(text).digest('hex'), ...result };
  });
  const { build_id, spec_rev, dist_hash, capture_provenance } = ir;
  const meta = { build_id, spec_rev, dist_hash, capture_provenance, slice: ir.slice, zee_rp_commit: zeeCommit, full_denominator: 72, warnings, bundles: summaries };
  fs.writeFileSync(path.join(outDir, 'build-meta.json'), `${JSON.stringify(meta, null, 2)}\n`);
  fs.writeFileSync(path.join(outDir, 'prebuild-checklist.md'), checklist(meta));
  console.log(JSON.stringify(opts.verbose ? { ok: true, ...meta } : { ok: true, slice: ir.slice, bundles: summaries.map(({ file, pages, captured_states, wired_interactions, observable_interactions, event_widgets, total_nodes, repeaters }) => ({ file, pages, captured_states, wired_interactions, observable_interactions, event_widgets, total_nodes, repeaters })) }, null, 1));
}

function checklist(meta) {
  const rows = meta.bundles.map((b) => `| ${b.file} | ${b.pages} | ${b.captured_states} | ${b.wired_interactions}/72 | ${b.observable_interactions}/72 | ${b.event_widgets} | ${b.repeaters} |`).join('\n');
  return `# 校聚 RP/1 编译与 Windows 验收清单

输入 \`${meta.build_id}\` · \`${meta.spec_rev}\` · dist \`${meta.dist_hash}\`
采集来源 \`${meta.capture_provenance?.method || 'unknown'}\` · 切片 \`${meta.slice}\` · 全量声明分母 72。

| 包 | 页 | 采集态 | 已接线 | 可观察 | 带事件控件 | 中继器 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
${rows}

「可观察」只计算会改变画面、数据或去向的交互；只弹轻提示的不算。

## Windows 上要亲自确认的事

- [ ] 打开工程，移动页是 390×844 画框：顶部状态栏、中间内容上下滚动、底部栏固定不动。
- [ ] 中文字体为微软雅黑，标签文字没有折行或截断。
- [ ] 首页分类与排序、活动审核、订单分页、公告发布与下线，操作后表格立即变化。
- [ ] 报名付款后回到我的票券，新票出现；退票后移到「已取消」，后台订单同步变为已退款。
- [ ] 预览时切换页面，已修改的数据仍然保留。
- [ ] 原地保存、关闭、重新打开，内容一致。
`;
}

main();
