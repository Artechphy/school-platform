/**
 * RP/1 静态门禁。
 *   结构    引用、图片、变量、画框尺寸、规范画面是否齐全且走得到
 *   真交互  只弹轻提示不算；必须改变画面、数据行、去向，或改变会被界面读到的变量
 *   守卫    写入类操作要先查封禁，高风险操作要先弹确认
 *   中继器  指定的四张表必须是原生中继器，并带有约定的数据动作
 */
import fs from 'node:fs';
import path from 'node:path';
import { OVERLAY_STATES, RUNTIME_STATES } from './rp-scenes.mjs';

const rpId = (s) => String(s).replace(/[^A-Za-z0-9_]/g, '_').replace(/^(\d)/, '_$1');
const stateId = (s) => `st_${rpId(s)}`;
const TOAST = 'rp_feedback';
/** 多行文本框不在内：zee-rp 静态检查会放行，但原生写入器不支持，全量生成会中途报错。 */
const TEXT_TARGETS = new Set(['label', 'button', 'badge', 'input']);
const FRAME = { mobile: { w: 390, h: 844 }, admin: { w: 1440, h: 900 }, spec: { w: 1440, h: 900 } };

/** 规范里只负责展示的交互：没有点击动作，靠内容随变量变化来兑现。其余交互必须有真正生效的事件。 */
export const DISPLAY_ONLY = new Set(['m-pub-form', 'm-ticket-qr', 'adm-dash-charts']);
export const BAN_GUARDED = ['m-chat-send', 'm-chat-quick-reply', 'm-rev-submit', 'm-pts-redeem-coupon', 'm-pts-redeem-priority', 'm-pts-redeem-merch',
  'm-pub-submit', 'm-checkout-pay', 'm-detail-register', 'm-detail-waitlist', 'm-ticket-refund', 'm-checkin-scan'];
export const CONFIRM_FIRST = ['m-ticket-refund', 'm-org-cancel-activity', 'adm-act-force-cancel', 'adm-usr-ban', 'm-checkin-settle-noshow'];
export const REPEATERS = {
  m_home: { id: 'home_activities', needs: ['data-filter', 'data-sort'] },
  admin_activities: { id: 'admin_activities', needs: ['data-filter', 'data-update', 'data-page'], pageSize: 5 },
  admin_orders: { id: 'admin_orders', needs: ['data-filter', 'data-update', 'data-page'], pageSize: 5 },
  admin_announcements: { id: 'admin_announcements', needs: ['data-add', 'data-update', 'data-page'], pageSize: 5 },
};

const casesOf = (event) => (Array.isArray(event) ? [{ actions: event }] : event?.cases || []);
function reads(value, into = new Set()) {
  if (value && typeof value === 'object') {
    if (typeof value.variable === 'string') into.add(value.variable);
    Object.values(value).forEach((x) => reads(x, into));
  }
  return into;
}

export function auditBundle(spec, specPath, iaRoutes) {
  const errors = new Set();
  const fail = (code, ...where) => errors.add([code, ...where].join(':'));
  const routes = new Map(iaRoutes.pages.map((p) => [rpId(p.page_id), p]));
  const all = iaRoutes.pages.flatMap((p) => p.interactions);
  if (routes.size !== 25 || iaRoutes.pages.flatMap((p) => p.capture_states).length !== 54 || all.length !== 72) fail('unexpected_ia_inventory');
  if (spec.language !== 'rp/1' || spec.target !== 9) fail('invalid_rp1_target');
  const pages = spec.pages || [];
  const pageIds = new Set(pages.map((p) => p.id));
  if (pageIds.size !== pages.length) fail('duplicate_page_id');
  const variables = spec.variables || {};
  const ids = new Set(all.map((i) => i.id));
  const count = { nodes: 0, images: 0, links: 0, panels: 0, events: 0, changes: 0, repeaters: 0, captured: 0, states: 0 };
  // 变量在哪些页面上决定了画面：节点文字、显隐条件、载入分支、行筛选条件。
  const shownOn = new Map();
  const shows = (pageId, value) => reads(value).forEach((name) => { if (!shownOn.has(name)) shownOn.set(name, new Set()); shownOn.get(name).add(pageId); });
  const live = [];
  const displays = new Set();

  for (const page of pages) {
    const route = routes.get(page.id);
    if (!route) { fail('unknown_page', page.id); continue; }
    const size = FRAME[route.end] || FRAME.admin;
    if (page.canvas?.h !== size.h) fail('wrong_canvas_height', page.id, page.canvas?.h);
    const top = { nodes: new Map(), parent: null };
    const panels = new Map();
    const events = [];

    const listen = (owner, scope, peers = []) => {
      const on = Object.entries(owner.on || {});
      const id = ids.has(owner.name?.split(' | ')[0]) ? owner.name.split(' | ')[0] : null;
      const busy = on.filter(([, e]) => casesOf(e).some((c) => c.actions?.length));
      if (owner !== page && busy.length) count.events++;
      if (busy.some(([k]) => k === 'change')) count.changes++;
      for (const [key, event] of on) {
        if (key === 'load') casesOf(event).forEach((c) => shows(page.id, c.when));
        events.push({ id, key, owner, scope, pageId: page.id, branches: casesOf(event) });
      }
      // 展示类交互：内容读变量，或随业务画面切换的图文（如电子票二维码）。
      const pictured = scope.panel && (owner.children || []).some((c) => c.type === 'image');
      // 条件部分会提到外层，按位置把落在展示区里的同级节点一并算上。
      const inside = id && !busy.length ? peers.filter((p) => p.x >= owner.x - 2 && p.y >= owner.y - 2 && p.x + p.w <= owner.x + owner.w + 2 && p.y + p.h <= owner.y + owner.h + 2) : [];
      if (DISPLAY_ONLY.has(id) && !busy.length && (pictured || reads([owner.text, owner.when, owner.children, ...inside.map((p) => [p.text, p.when, p.children])]).size)) displays.add(id);
    };
    const walk = (node, scope, peers) => {
      if (!node) return;
      count.nodes++;
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(node.id || '') || scope.nodes.has(node.id)) fail('bad_or_duplicate_id', page.id, node.id);
      scope.nodes.set(node.id, { node, scope });
      for (const key of ['w', 'h']) if (!(node[key] >= 1)) fail('invalid_geometry', page.id, node.id, key);
      if (node.type === 'image') {
        count.images++;
        if (!/^assets\/[\w.-]+\.png$/.test(node.src) || !fs.existsSync(path.join(path.dirname(specPath), node.src))) fail('missing_image_file', page.id, node.src);
      }
      if (node.id !== TOAST) shows(page.id, [node.text, node.when]);
      if (typeof node.text === 'string' && /\b(m|adm|spec)-[a-z]+-[a-z-]{3,}\b/.test(node.text)) fail('debug_code_visible', page.id, node.id, node.text.slice(0, 40));
      reads([node.text, node.when]).forEach((name) => { if (!(name in variables)) fail('missing_variable', page.id, node.id, name); });
      listen(node, scope, peers);
      if (node.type === 'dynamic-panel') {
        const panel = { node, scope, states: new Map(), first: node.states?.[0]?.id, reached: new Set() };
        panels.set(node, panel);
        for (const s of node.states || []) {
          if (panel.states.has(s.id)) fail('duplicate_state', page.id, node.id, s.id);
          const inner = { nodes: new Map(), parent: scope, panel, sid: s.id };
          panel.states.set(s.id, inner);
          walk(s.root, inner);
        }
      }
      if (node.type === 'repeater') {
        count.repeaters++;
        if (!spec.datasets?.[node.dataset]) fail('missing_dataset', page.id, node.id);
        walk(node.template, { nodes: new Map(), parent: scope });
      }
      (node.children || []).forEach((c) => walk(c, scope, node.children));
    };
    listen(page, top);
    walk(page.root, top);

    // ---- 画框与固定区
    const rootKids = page.root?.children || [];
    const at = (id) => rootKids.find((n) => n.id === id);
    for (const n of rootKids) {
      if (n.id === 'review_note') { if (n.x <= size.w + 24) fail('note_inside_viewport', page.id); continue; }
      if (n.x + n.w > size.w + 1 || n.y + n.h > size.h + 1) fail('outside_viewport', page.id, n.id);
    }
    const toast = at(TOAST);
    if (!toast || toast.visible !== false || toast.y < size.h * 0.7) fail('toast_not_floating', page.id);
    if (route.end === 'mobile') {
      if (!at('status_bar')) fail('missing_status_bar', page.id);
      const body = at('page_states');
      if (body && body.y + body.h > size.h - 40) fail('no_fixed_footer', page.id);
    }

    // ---- 引用
    const find = (ref, scope) => {
      const [head, ...rest] = String(ref || '').split('/');
      let hit = null;
      for (let s = scope; s && !hit; s = s.parent) hit = s.nodes.get(head);
      for (const part of rest) {
        if (!hit) return null;
        if (hit.state) { const n = hit.state.nodes.get(part); hit = n || null; } else {
          const state = panels.get(hit.node)?.states.get(part);
          hit = state ? { state } : null;
        }
      }
      return hit?.node || null;
    };
    for (const event of events) {
      for (const b of event.branches) {
        reads([b.when, b.actions]).forEach((name) => { if (!(name in variables)) fail('missing_variable', page.id, event.owner.id, name); });
        b.targets = (b.actions || []).map((a) => {
          const target = a.target ? find(a.target.ref, event.scope) : null;
          const where = [page.id, event.owner.id || 'page', event.key, a.target?.ref || ''];
          if (a.type === 'link') { count.links++; if (!pageIds.has(a.page)) fail('broken_link', ...where, a.page); }
          else if (a.type === 'set-panel-state') { count.panels++; if (!panels.get(target)?.states.has(a.state)) fail('missing_panel_state', ...where, a.state); }
          else if (a.type === 'set-text') { if (!TEXT_TARGETS.has(target?.type)) fail('missing_text_target', ...where); }
          else if (['show', 'hide', 'toggle'].includes(a.type)) { if (!target) fail('missing_visibility_target', ...where); }
          else if (a.type === 'set-variable') { if (!(a.variable in variables)) fail('missing_variable', ...where, a.variable); }
          else if (a.type.startsWith('data-')) { if (target?.type !== 'repeater') fail('missing_repeater_target', ...where); if (a.where) shows(page.id, a.where); if (a.set || a.rows) shows(page.id, [a.set, a.rows]); }
          return target;
        });
      }
    }

    // ---- 从首屏出发能走到哪些画面
    const reachable = (scope) => !scope?.panel || (scope.panel.reached.has(scope.sid) && reachable(scope.panel.scope)) ;
    const pending = new Set(events);
    for (let moved = true; moved;) {
      moved = false;
      for (const p of panels.values()) if (p.first && !p.reached.size && reachable(p.scope)) { p.reached.add(p.first); moved = true; }
      for (const e of pending) {
        if (!reachable(e.scope) || e.owner.visible === false) continue;
        pending.delete(e);
        moved = true;
        e.branches.forEach((b) => b.actions?.forEach((a, i) => { if (a.type === 'set-panel-state') panels.get(b.targets[i])?.reached.add(a.state); }));
        live.push(e);
      }
    }
    for (const p of panels.values()) for (const sid of p.states.keys()) if (sid !== 'blank' && !p.reached.has(sid)) fail('unreachable_state', page.id, p.node.id, sid);

    // ---- 规范画面
    const mainStates = panels.get(at('page_states'));
    const overlayStates = panels.get(at('page_overlay'));
    count.states += (mainStates?.states.size || 1) + (overlayStates?.states.size || 0);
    route.capture_states.forEach((state, i) => {
      const runtime = RUNTIME_STATES[route.page_id]?.[state];
      let ok;
      if (runtime?.kind === 'variable') ok = shownOn.get(runtime.variable)?.has(page.id) && live.some((e) => e.pageId === page.id && e.branches.some((b) => b.actions?.some((a) => a.variable === runtime.variable && a.value === runtime.value)));
      else if (runtime) ok = live.some((e) => e.pageId === page.id && e.branches.some((b) => b.actions?.some((a) => (runtime.kind === 'filter' ? a.type === 'data-filter' : a.type === 'set-variable'))));
      else if (OVERLAY_STATES[route.page_id]?.includes(state)) ok = overlayStates?.reached.has(stateId(state));
      else ok = mainStates ? mainStates.reached.has(stateId(state)) : i === 0;
      if (ok) count.captured++; else fail('missing_capture_state', page.id, state);
    });

    // ---- 指定的中继器
    const wanted = REPEATERS[page.id];
    if (wanted) {
      const rep = [...panels.values()].flatMap((p) => [...p.states.values()]).concat(top).map((s) => s.nodes.get(wanted.id)?.node).find(Boolean);
      if (rep?.type !== 'repeater') fail('missing_native_repeater', page.id, wanted.id);
      else if (wanted.pageSize && rep.pageSize !== wanted.pageSize) fail('wrong_page_size', page.id, rep.pageSize);
      const did = new Set(events.flatMap((e) => e.branches.flatMap((b) => (b.actions || []).map((a) => a.type))));
      wanted.needs.filter((t) => !did.has(t)).forEach((t) => fail('repeater_action_missing', page.id, t));
    }
  }

  // ---- 每个声明交互是否接线、是否真的有可见结果
  const wired = new Set();
  const observable = new Set();
  const branchWorks = (e, b) => (b.actions || []).some((a, i) => {
    const target = b.targets?.[i];
    if (target?.id === TOAST || /^sync_/.test(target?.id || '')) return false;
    switch (a.type) {
      case 'link': return pageIds.has(a.page) && a.page !== e.pageId;
      case 'set-panel-state': return Boolean(target) && a.state !== e.scope?.sid;
      case 'show': case 'hide': case 'toggle': return Boolean(target);
      case 'set-text': return Boolean(target) && a.text !== target.text;
      case 'set-variable': return Boolean(shownOn.get(a.variable)?.size) && !(typeof a.value === 'object' && a.value?.variable === a.variable);
      default: return a.type?.startsWith('data-') && target?.type === 'repeater';
    }
  });
  for (const e of live) {
    if (!e.id || !e.branches.some((b) => b.actions?.length)) continue;
    wired.add(e.id);
    if (e.branches.some((b) => branchWorks(e, b))) observable.add(e.id);
  }
  displays.forEach((id) => { wired.add(id); observable.add(id); });
  const inBundle = new Set(iaRoutes.pages.filter((p) => pageIds.has(rpId(p.page_id))).flatMap((p) => p.interactions.map((i) => i.id)));
  for (const id of BAN_GUARDED.filter((x) => inBundle.has(x))) {
    const acts = live.filter((e) => e.id === id && e.key !== 'load' && e.branches.some((b) => branchWorks(e, b)));
    if (acts.some((e) => !reads(e.branches[0].when).has('user_banned') && e.branches.some((b) => b.actions.some((a) => a.type === 'set-variable' && !/^(selected|checkout|ticket_tab)/.test(a.variable))))) fail('missing_ban_guard', id);
  }
  for (const id of CONFIRM_FIRST.filter((x) => inBundle.has(x))) {
    const opens = (b) => b.actions.some((a, i) => a.type === 'show' && b.targets[i]?.id === 'page_overlay');
    const inOverlay = (scope) => Boolean(scope) && (scope.panel?.node.id === 'page_overlay' || inOverlay(scope.parent));
    const entries = live.filter((e) => e.id === id && !inOverlay(e.scope));
    // 每一处入口都要先弹确认；「解除封禁」是恢复操作，不在此列。
    const direct = entries.some((e) => !/解除/.test(e.owner.name) && e.branches.some((b) => !opens(b) && b.actions.some((a) => a.type === 'set-variable' && !/^(target_|selected_)/.test(a.variable))));
    if (!entries.some((e) => e.branches.some(opens)) || direct) fail('missing_confirm', id);
  }
  if (path.basename(specPath) === 'xiaoju-all.rp1.json') {
    if (pages.length !== 25 || count.captured !== 54) fail('wrong_full_capture_inventory', pages.length, count.captured);
    if (observable.size / all.length < iaRoutes.coverage_threshold) fail('observable_coverage', `${observable.size}/${all.length}`);
  }
  const required = [...inBundle];
  return {
    ok: !errors.size, pages: pages.length, captured_states: count.captured, prototype_states: count.states, event_widgets: count.events, change_widgets: count.changes,
    total_nodes: count.nodes, images: count.images, links: count.links, panel_switches: count.panels, repeaters: count.repeaters, variables: Object.keys(variables).length,
    wired_interactions: wired.size, observable_interactions: observable.size, denominator: all.length,
    unwired: required.filter((id) => !wired.has(id)), not_observable: required.filter((id) => !observable.has(id)), errors: [...errors],
  };
}
