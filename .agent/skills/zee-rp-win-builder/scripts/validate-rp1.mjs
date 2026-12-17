import fs from 'node:fs';
import path from 'node:path';
import { matchesIds } from './build-inputs.mjs';
import { toRpId, toStateId } from './interaction-rules.mjs';

const textTargets = new Set(['label', 'button', 'badge', 'input', 'textarea', 'paragraph']);
const ref = (target) => typeof target === 'string' ? target : target?.ref;

function casesOf(event) {
  if (Array.isArray(event)) return [{ actions: event }];
  if (event?.cases) return event.cases;
  return event?.type ? [{ actions: [event] }] : [];
}

function variableReads(value, reads) {
  if (!value || typeof value !== 'object') return;
  if (typeof value.variable === 'string') reads.add(value.variable);
  for (const child of Object.values(value)) variableReads(child, reads);
}

export function auditBundle(spec, specPath, iaRoutes, expectedPages) {
  const errors = [];
  const routes = new Map(iaRoutes.pages.map((p) => [toRpId(p.page_id), p]));
  const denominator = iaRoutes.pages.flatMap((p) => p.interactions).length;
  if (routes.size !== 25 || iaRoutes.pages.flatMap((p) => p.capture_states).length !== 54 || denominator !== 72) {
    errors.push('unexpected_ia_inventory');
  }
  if (spec.language !== 'rp/1' || spec.target !== 9) errors.push('invalid_rp1_target');
  const pages = spec.pages || [];
  const pageIds = new Set(pages.map((page) => page.id));
  if (pageIds.size !== pages.length) errors.push('duplicate_page_id');
  if (expectedPages && !matchesIds(pages.map((page) => page.id), expectedPages.map((route) => toRpId(route.page_id)))) {
    errors.push('wrong_bundle_pages');
  }
  const wired = new Set();
  const observable = new Set();
  const events = [];
  const reads = new Map();
  let capturedStates = 0;
  let totalStates = 0;
  let totalNodes = 0;
  let totalImages = 0;
  let totalLinks = 0;
  let totalPanelSwitches = 0;
  let eventWidgets = 0;
  let changeWidgets = 0;
  for (const page of pages) {
    const route = routes.get(page.id);
    if (!route) {
      errors.push(`unknown_page:${page.id}`);
      continue;
    }
    const nodes = new Map();
    const panels = new Map();
    const pageEvents = [];
    const declared = new Set(route.interactions.map(({ id }) => id));
    const pageReads = new Set();
    reads.set(page.id, pageReads);

    const collectEvents = (owner, location) => {
      const triggerEntries = Object.entries(owner.on || {});
      const id = declared.has(owner.name?.split(' | ')[0]) ? owner.name.split(' | ')[0] : null;
      if (owner !== page && triggerEntries.some(([, ev]) => casesOf(ev).some((c) => c.actions?.length))) {
        eventWidgets++;
        if (triggerEntries.some(([key, ev]) => /^(on)?change$/i.test(key) && casesOf(ev).some((c) => c.actions?.length))) changeWidgets++;
      }
      for (const [key, event] of triggerEntries) {
        for (const branch of casesOf(event)) {
          variableReads(branch.when, pageReads);
          const actions = branch.actions || branch.do || [];
          pageEvents.push({ id, key, owner, location, actions });
          for (const action of actions) {
            variableReads(action.type === 'set-variable' ? action.value : action, pageReads);
          }
        }
      }
    };
    function walk(node, location) {
      if (!node) return;
      totalNodes++;
      const scope = location?.nodes || nodes;
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(node.id) || scope.has(node.id)) errors.push(`bad_or_duplicate_id:${page.id}:${node.id}`);
      scope.set(node.id, node);
      for (const key of ['x', 'y', 'w', 'h']) {
        if (!Number.isFinite(node[key]) || node[key] < (['w', 'h'].includes(key) ? 1 : 0)) errors.push(`invalid_geometry:${page.id}:${node.id}:${key}`);
      }
      if (node.type === 'image') {
        totalImages++;
        if (!/^assets\/[\w.-]+\.png$/.test(node.src) || !fs.existsSync(path.join(path.dirname(specPath), node.src))) {
          errors.push(`missing_image_file:${page.id}:${node.id}:${node.src}`);
        }
      }
      collectEvents(node, location);
      if (node.type === 'dynamic-panel') {
        const states = new Map();
        const panel = { id: node.id, states, first: node.states?.[0]?.id, location, reachable: new Set() };
        panels.set(node, panel);
        for (const st of node.states || []) {
          if (states.has(st.id)) errors.push(`duplicate_state:${page.id}:${node.id}:${st.id}`);
          const next = { panel, sid: st.id, nodes: new Map(), parent: location };
          states.set(st.id, next);
          walk(st.root, next);
        }
      }
      node.children?.forEach((child) => walk(child, location));
    }
    collectEvents(page, null);
    walk(page.root, null);

    const expected = route.capture_states.map(toStateId);
    const panelNode = nodes.get('page_states');
    const mainPanel = panels.get(panelNode);
    if (expected.length > 1 || mainPanel) {
      const actualStates = [...(mainPanel?.states.keys() || [])];
      const allowed = page.id === 'm_tickets' ? [...expected, 'st_ongoing'] : expected;
      if (!matchesIds(actualStates, allowed) || mainPanel?.first !== expected[0]) {
        errors.push(`wrong_capture_states:${page.id}`);
      }
      capturedStates += actualStates.filter((state) => expected.includes(state)).length;
      totalStates += actualStates.length;
    } else {
      capturedStates++;
      totalStates++;
    }

    const lookup = (id, location) => {
      for (let scope = location; scope; scope = scope.parent) {
        if (scope.nodes.has(id)) return scope.nodes.get(id);
      }
      return nodes.get(id);
    };
    for (const event of pageEvents) {
      event.targets = event.actions.map((action) => {
        const target = lookup(ref(action.target), event.location);
        const where = `${page.id}:${event.owner.id || 'page'}:${event.key}`;
        if (action.type === 'link') {
          totalLinks++;
          if (!pageIds.has(action.page)) errors.push(`broken_link:${where}:${action.page}`);
        } else if (action.type === 'set-panel-state') {
          totalPanelSwitches++;
          if (!panels.get(target)?.states.has(action.state)) errors.push(`missing_panel_state:${where}:${ref(action.target)}.${action.state}`);
        } else if (action.type === 'set-text' && (!target || !textTargets.has(target.type))) {
          errors.push(`missing_text_target:${where}:${ref(action.target)}`);
        } else if (['show', 'hide', 'toggle'].includes(action.type) && !target) {
          errors.push(`missing_visibility_target:${where}:${ref(action.target)}`);
        } else if (action.type === 'set-variable' && !Object.hasOwn(spec.variables || {}, action.variable)) {
          errors.push(`missing_variable:${where}:${action.variable}`);
        }
        return target;
      });
    }

    const reachable = (location) => !location || (location.panel.reachable.has(location.sid) && reachable(location.parent));
    // Fixed-point BFS over reachable source states and page onLoad branches. A nested
    // panel joins the frontier only after its parent state becomes reachable.
    const pending = new Set(pageEvents);
    const reach = (panel, sid) => panel.reachable.add(sid);
    for (;;) {
      let advanced = false;
      for (const panel of panels.values()) {
        if (panel.first && !panel.reachable.has(panel.first) && reachable(panel.location)) {
          reach(panel, panel.first);
          advanced = true;
        }
      }
      for (const event of pending) {
        if (!reachable(event.location) || event.owner.visible === false) continue;
        pending.delete(event);
        advanced = true;
        event.actions.forEach((action, i) => {
          const panel = panels.get(event.targets[i]);
          if (action.type === 'set-panel-state' && panel?.states.has(action.state)) reach(panel, action.state);
        });
        events.push({ ...event, pageId: page.id });
      }
      if (!advanced) break;
    }
    for (const panel of panels.values()) {
      for (const sid of panel.states.keys()) {
        if (!panel.reachable.has(sid)) errors.push(`unreachable_state:${page.id}:${panel.id}:${sid}`);
      }
    }
  }
  for (const { id, actions, targets, location, pageId } of events) {
    if (!id || !actions.length) continue;
    wired.add(id);
    const effect = actions.some((action, i) => {
      const target = targets[i];
      switch (action.type) {
        case 'link': return pageIds.has(action.page) && action.page !== pageId;
        case 'set-panel-state': return Boolean(target) && action.state !== location?.sid;
        case 'show': case 'hide': case 'toggle': return Boolean(target);
        case 'set-text':
          return Boolean(target && target.visible !== false && target.y < (routes.get(pageId).end === 'mobile' ? 844 : 900))
            && action.text !== '' && action.text !== target.text;
        case 'set-variable':
          return [...reads].some(([reader, variables]) => reader !== pageId && variables.has(action.variable));
        default: return false;
      }
    });
    if (effect) observable.add(id);
  }
  const required = iaRoutes.pages.filter((p) => pageIds.has(toRpId(p.page_id))).flatMap((p) => p.interactions.map((entry) => entry.id));
  const isFull = expectedPages?.length === 25 || path.basename(specPath) === 'xiaoju-all.rp1.json';
  if (isFull && (pages.length !== 25 || capturedStates !== 54)) errors.push('wrong_full_capture_inventory');
  if (isFull && observable.size / denominator < iaRoutes.coverage_threshold) errors.push(`observable_coverage:${observable.size}/${denominator}`);
  return {
    ok: !errors.length, pages: pages.length, captured_states: capturedStates, prototype_states: totalStates,
    event_widgets: eventWidgets, change_widgets: changeWidgets, nodes: totalNodes, images: totalImages,
    links: totalLinks, panel_switches: totalPanelSwitches, wired_interactions: wired.size,
    observable_interactions: observable.size, denominator,
    unwired: required.filter((id) => !wired.has(id)),
    not_observable: required.filter((id) => !observable.has(id)), errors,
  };
}
