#!/usr/bin/env node
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT_DIR, getCumulativePages, loadSpecs } from '../../../../checks/lib/meta.mjs';
import { assertBinding, matchesIds, rp1Dir, zeeCommit } from './build-inputs.mjs';
import { auditBundle } from './validate-rp1.mjs';
import { pageLoad, resolveInteraction, set, state, toRpId, toStateId, variables } from './interaction-rules.mjs';

const WIN_FONT = 'Microsoft YaHei';
const FEEDBACK_BAR_H = 32;
const BORDER_MASK = { left: 1, top: 2, right: 4, bottom: 8 };

function parseArgs(argv) {
  const opts = { ir: path.join(ROOT_DIR, 'handoff', 'rp-ir.json'), outDir: null, bundle: null };
  for (const arg of argv) {
    if (arg.startsWith('--ir=')) opts.ir = path.resolve(arg.slice('--ir='.length));
    else if (arg.startsWith('--out-dir=')) opts.outDir = path.resolve(arg.slice('--out-dir='.length));
    else if (arg.startsWith('--bundle=')) opts.bundle = arg.slice('--bundle='.length);
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return opts;
}

function normalizeHexColor(c) {
  if (!c || typeof c !== 'string') return null;
  const s = c.trim();
  if (/^#[0-9A-Fa-f]{6}$/.test(s) || /^#[0-9A-Fa-f]{8}$/.test(s)) return s.toUpperCase();
  if (/^#[0-9A-Fa-f]{3}$/.test(s)) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`.toUpperCase();
  }
  return null;
}

function sanitizeText(raw, fallback = '') {
  if (typeof raw !== 'string') return fallback;
  // Strip control chars except newline/tab; RP/1 rejects NUL and control characters
  const cleaned = raw.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').trim();
  return cleaned || fallback;
}

function isInteractiveMeta(meta) {
  if (!meta) return false;
  return Boolean(meta.interactionId || meta.href || meta.tabAttr || meta.confirmPay || meta.stickyAction);
}

/**
 * Convert an extracted IR DOM subtree into a valid zee-rp RP/1 AST subtree.
 */
function convertNode(irNode, parentAbsX, parentAbsY, parentW, stateCtx, pageCtx, bundlePageIds, stats) {
  if (!irNode) return null;

  // Collapse transparent single-child wrappers unless they carry interaction metadata
  let cur = irNode;
  while (
    cur.kind === 'box' &&
    !cur.fill &&
    !cur.stroke &&
    !cur.borderSides &&
    !cur.radius &&
    cur.opacity === undefined &&
    !isInteractiveMeta(cur.meta) &&
    Array.isArray(cur.children) &&
    cur.children.length === 1 &&
    cur !== stateCtx.rootRef
  ) {
    cur = cur.children[0];
  }

  const nextId = (prefix) => {
    let base = toRpId(`${prefix}_${++stateCtx.seq}`);
    while (stateCtx.usedIds.has(base)) {
      base = toRpId(`${prefix}_${++stateCtx.seq}`);
    }
    stateCtx.usedIds.add(base);
    return base;
  };

  const isRoot = cur === stateCtx.rootRef;
  const relX = isRoot ? 0 : Math.max(0, Math.round(cur.x - parentAbsX));
  const relY = isRoot ? 0 : Math.max(0, Math.round(cur.y - parentAbsY));
  const w = Math.max(4, Math.round(cur.w));
  const h = Math.max(4, Math.round(cur.h));

  const fill = normalizeHexColor(cur.fill);
  const stroke = normalizeHexColor(cur.stroke);
  const color = normalizeHexColor(cur.color) || '#0F172A';

  const eventFor = (id) => {
    const event = resolveInteraction(cur, pageCtx, bundlePageIds, id);
    return Array.isArray(event) && !event.length ? undefined : event;
  };
  const clickActions = cur.kind === 'input' ? undefined : eventFor();
  const borderSides = cur.borderSides?.reduce((mask, side) => mask | BORDER_MASK[side], 0);
  const widgetName = (label) => cur.meta?.interactionId
    ? `${cur.meta.interactionId} | ${label}` : label;
  const displayName =
    (cur.meta?.interactionId ? `${cur.meta.interactionId}` : '') ||
    (cur.text ? cur.text.slice(0, 24) : cur.kind);

  // Leaf: divider
  if (cur.kind === 'divider') {
    return {
      type: 'divider',
      id: nextId('div'),
      name: '分割线',
      x: relX,
      y: relY,
      w,
      h: Math.max(1, h),
      direction: w >= h ? 'horizontal' : 'vertical',
      color: normalizeHexColor(cur.color) || '#CBD5E1',
    };
  }

  // Leaf: image (2x rasterized PNG)
  if (cur.kind === 'image') {
    if (cur.rasterAsset) {
      const fileName = path.basename(cur.rasterAsset);
      stats.usedAssets.add(fileName);
      const imgNode = {
        type: 'image',
        id: nextId('img'),
        name: sanitizeText(cur.alt, '图片').slice(0, 32),
        x: relX,
        y: relY,
        w,
        h,
        src: `assets/${fileName}`,
      };
      if (cur.radius && cur.radius > 0) imgNode.radius = cur.radius;
      if (cur.opacity !== undefined) imgNode.opacity = cur.opacity;
      if (clickActions) imgNode.on = { click: clickActions };
      return imgNode;
    }
    // Fallback solid placeholder box if canvas capture failed
    return {
      type: 'box',
      id: nextId('img_ph'),
      name: '图片占位',
      layout: 'stack',
      x: relX,
      y: relY,
      w,
      h,
      fill: fill || '#E2E8F0',
      ...(cur.radius ? { radius: cur.radius } : {}),
    };
  }

  // Leaf: checkbox / radio
  if (cur.kind === 'checkbox' || cur.kind === 'radio') {
    const node = {
      type: cur.kind,
      id: nextId(cur.kind),
      name: sanitizeText(cur.text, cur.kind).slice(0, 32),
      x: relX,
      y: relY,
      w: Math.max(w, 24),
      h: Math.max(h, 24),
      text: sanitizeText(cur.text, cur.kind === 'checkbox' ? '复选框' : '单选项'),
      checked: Boolean(cur.checked),
      color,
      fontSize: cur.fontSize || 14,
      fontFamily: WIN_FONT,
    };
    if (cur.kind === 'radio' && cur.radioGroup) node.group = `grp_${pageCtx.rpPageId}_${toRpId(cur.radioGroup)}`;
    if (clickActions) node.on = { click: clickActions };
    return node;
  }

  // Leaf: combobox (select)
  if (cur.kind === 'combobox') {
    const opts = Array.isArray(cur.options) && cur.options.length
      ? cur.options.map((o) => sanitizeText(o, '选项')).filter(Boolean)
      : ['默认选项'];
    const node = {
      type: 'combobox',
      id: nextId('sel'),
      name: widgetName('下拉框'),
      x: relX,
      y: relY,
      w: Math.max(w, 60),
      h: Math.max(h, 28),
      options: opts.length ? opts : ['默认选项'],
      selectedIndex: Math.min(cur.selectedIndex || 0, Math.max(0, opts.length - 1)),
      color,
      fontSize: cur.fontSize || 14,
      fontFamily: WIN_FONT,
    };
    if (clickActions) node.on = { change: clickActions };
    return node;
  }

  // Leaf: native input / textarea
  if (cur.kind === 'input') {
    const node = {
      type: cur.multiline ? 'textarea' : 'input',
      id: pageCtx.rpPageId === 'm_chat' ? 'chat_input'
        : pageCtx.rpPageId === 'm_org_checkin' && !cur.multiline && !stateCtx.usedIds.has('checkin_code_input') ? 'checkin_code_input'
        : pageCtx.rpPageId === 'admin_announcements' && !cur.multiline ? 'announcement_title'
        : nextId(cur.multiline ? 'ta' : 'inp'),
      name: widgetName(sanitizeText(cur.placeholder || displayName, '输入框').slice(0, 32)),
      x: relX,
      y: relY,
      w: Math.max(w, 48),
      h: Math.max(h, 28),
      native: true,
      value: sanitizeText(cur.value, ''),
      placeholder: sanitizeText(cur.placeholder, '请输入'),
      fill: fill || '#FFFFFF',
      stroke: stroke || '#CBD5E1',
      strokeWidth: cur.strokeWidth || 1,
      radius: cur.radius ?? 8,
      color,
      fontSize: cur.fontSize || 14,
      fontWeight: cur.fontWeight || 400,
      fontFamily: WIN_FONT,
    };
    const change = eventFor(node.id);
    if (change) node.on = { change };
    return node;
  }

  // Leaf: button
  if (cur.kind === 'button') {
    const btnText = sanitizeText(cur.text, '操作');
    const fsPx = cur.fontSize || 14;
    const estW = Array.from(btnText).reduce((acc, ch) => acc + (ch.charCodeAt(0) > 127 ? fsPx * 1.08 : fsPx * 0.62), 0) + 16;
    const safeW = Math.min(Math.max(w, Math.ceil(estW)), Math.max(w, parentW - relX));
    const btnId = nextId('btn');
    const btnClick = (() => {
      const resolved = resolveInteraction(
        cur,
        {
          ...pageCtx,
          hasUnreadBadge: pageCtx.rpPageId === 'm_messages' && pageCtx.stateName === 'notifications',
        },
        bundlePageIds,
        btnId,
      );
      if (Array.isArray(resolved)) return resolved.length ? resolved : null;
      return resolved?.cases?.length ? resolved : null;
    })();
    const btnNode = {
      type: 'button',
      id: btnId,
      name: widgetName(btnText.slice(0, 32)),
      x: relX,
      y: relY,
      w: safeW,
      h: Math.max(h, Math.ceil(fsPx * 1.6)),
      text: btnText,
      color,
      fontSize: fsPx,
      fontWeight: cur.fontWeight || 500,
      fontFamily: WIN_FONT,
      align: cur.align || 'center',
    };
    if (fill) {
      btnNode.fill = fill;
    } else {
      // Prevent zee-rp from applying default primary ($brand=#2563EB) fill onto transparent ghost buttons!
      btnNode.variant = 'ghost';
    }
    if (stroke) {
      btnNode.stroke = stroke;
      btnNode.strokeWidth = cur.strokeWidth || 1;
      if (borderSides) btnNode.borderSides = borderSides;
    }
    if (cur.radius !== undefined) btnNode.radius = cur.radius;
    if (cur.opacity !== undefined) btnNode.opacity = cur.opacity;
    if (btnClick) {
      btnNode.on = { click: btnClick };
    }
    return btnNode;
  }

  // Leaf: label / paragraph
  if (cur.kind === 'label' || cur.kind === 'paragraph') {
    const txt = sanitizeText(cur.text, '');
    if (!txt) return null;
    const originalSize = cur.fontSize || 14;
    let fsPx = originalSize;
    const isBold = (cur.fontWeight || 400) >= 600;
    const cjkFactor = isBold ? 1.15 : 1.09;
    const asciiFactor = isBold ? 0.72 : 0.66;
    const calcEstW = (sz) =>
      Array.from(txt).reduce(
        (acc, ch) => acc + (ch.charCodeAt(0) > 127 ? sz * cjkFactor : sz * asciiFactor),
        0,
      ) + 12;
    let estSingleW = calcEstW(fsPx);
    const compactLabel = cur.kind === 'label' && cur.tag === 'SPAN' && /^[\p{Script=Han}]{2,4}$/u.test(txt)
      && w >= txt.length * fsPx * 0.9;
    // Inline labels already fit in one line in Chrome. Their CSS containers
    // reserve only glyph width, so give RP/1 room for its measurement padding.
    const maxAvailW = Math.max(w, parentW - relX, compactLabel ? Math.ceil(estSingleW) : 0);

    // Widen tight labels first. Allow a small adjustment for a single line, then wrap.
    if (cur.kind === 'label' && h < fsPx * 1.9 && estSingleW > maxAvailW) {
      while (fsPx > Math.max(12, originalSize - 2) && calcEstW(fsPx) > maxAvailW) {
        fsPx -= 1;
      }
      estSingleW = calcEstW(fsPx);
    }

    const fitsSingleLine = estSingleW <= maxAvailW && h < fsPx * 1.9;
    const isPara = cur.kind === 'paragraph' || !fitsSingleLine;
    const nodeKind = isPara ? 'paragraph' : 'label';
    const safeW = isPara
      ? Math.max(w, Math.min(maxAvailW, Math.ceil(w + 6)))
      : Math.min(Math.max(w, Math.ceil(estSingleW)), maxAvailW);
    let safeH = Math.max(Math.ceil(fsPx * 1.5) + 1, h);
    if (isPara) {
      const lineH = Math.max(cur.lineHeight || Math.ceil(fsPx * 1.45), Math.ceil(fsPx * 1.35));
      const estLines = Math.max(1, Math.ceil((estSingleW * 1.12) / Math.max(24, safeW - 4)));
      safeH = Math.max(safeH, Math.ceil(estLines * lineH + 4));
    }
    // The bundled font has a negative left bearing on some Latin identifiers.
    // Give these tokens a close-fitting centered box so both edges have ink clearance.
    const token = (!cur.align || cur.align === 'left') && /^[a-z]+(?:[-_][a-z0-9]+)+$/i.test(txt);
    const textW = token ? Math.min(safeW, Math.ceil(calcEstW(fsPx))) : safeW;
    const isUnreadBadge =
      pageCtx.rpPageId === 'm_messages' &&
      pageCtx.stateName === 'notifications' &&
      /^\d+\s*条未读$/.test(txt) &&
      !stateCtx.usedIds.has('unread_badge');
    const isFilteredCardBadge =
      pageCtx.rpPageId === 'm_home' &&
      pageCtx.stateName === 'category-filtered' &&
      txt === '演出 ¥15 起' &&
      !stateCtx.usedIds.has('filtered_card_badge');
    const isFilteredCardTitle =
      pageCtx.rpPageId === 'm_home' &&
      pageCtx.stateName === 'category-filtered' &&
      txt === '校园十佳歌手大赛总决赛' &&
      !stateCtx.usedIds.has('filtered_card_title');
    let txtId = nextId(nodeKind === 'paragraph' ? 'para' : 'lbl');
    if (isUnreadBadge) {
      txtId = 'unread_badge';
      stateCtx.usedIds.add(txtId);
    } else if (isFilteredCardBadge) {
      txtId = 'filtered_card_badge';
      stateCtx.usedIds.add(txtId);
    } else if (isFilteredCardTitle) {
      txtId = 'filtered_card_title';
      stateCtx.usedIds.add(txtId);
    }
    const boundText = isFilteredCardBadge
      ? { variable: 'filtered_card_badge_text' }
      : isFilteredCardTitle
        ? { variable: 'filtered_card_title_text' }
        : txt;
    const txtNode = {
      type: nodeKind,
      id: txtId,
      name: widgetName(txt.slice(0, 28)),
      x: relX,
      y: relY,
      w: Math.max(8, textW),
      h: safeH,
      text: boundText,
      color,
      fontSize: fsPx,
      fontWeight: cur.fontWeight || 400,
      fontFamily: WIN_FONT,
    };
    if (token) txtNode.align = 'center';
    else if (cur.align) txtNode.align = cur.align;
    if (cur.lineHeight && nodeKind === 'paragraph') txtNode.lineHeight = cur.lineHeight;
    if (fill) txtNode.fill = fill;
    if (stroke) {
      txtNode.stroke = stroke;
      txtNode.strokeWidth = cur.strokeWidth || 1;
      if (borderSides) txtNode.borderSides = borderSides;
    }
    if (cur.radius !== undefined) txtNode.radius = cur.radius;
    if (clickActions) {
      txtNode.on = { click: clickActions };
    }
    return txtNode;
  }

  // Container: box / modal
  const rawChildren = Array.isArray(cur.children) ? cur.children : [];
  const children = [];
  for (const ch of rawChildren) {
    const converted = convertNode(ch, cur.x, cur.y, w, stateCtx, pageCtx, bundlePageIds, stats);
    if (converted) children.push(converted);
  }

  if (!isRoot && !children.length && !fill && !stroke && !clickActions) {
    return null;
  }

  const boxId = isRoot ? stateCtx.rootId : nextId(cur.kind === 'modal' ? 'modal' : 'box');
  const firstChildText = children.find((c) => c.type === 'label' || c.type === 'paragraph');
  const boxClickActions = (() => {
    const resolved = resolveInteraction(
      cur,
      {
        ...pageCtx,
        childLabelId: firstChildText?.id || null,
        hasUnreadBadge: pageCtx.rpPageId === 'm_messages' && pageCtx.stateName === 'notifications',
      },
      bundlePageIds,
      boxId,
    );
    if (Array.isArray(resolved)) return resolved.length ? resolved : null;
    return resolved?.cases?.length ? resolved : null;
  })();
  const boxNode = {
    type: 'box',
    id: boxId,
    name: isRoot ? stateCtx.rootName : widgetName(sanitizeText(cur.kind === 'modal' ? '弹窗' : cur.tag, '容器')),
    layout: 'stack',
    x: relX,
    y: relY,
    w,
    h,
    children,
  };
  if (fill) boxNode.fill = fill;
  else if (cur.kind === 'modal') boxNode.fill = '#FFFFFF';
  if (stroke) {
    boxNode.stroke = stroke;
    boxNode.strokeWidth = cur.strokeWidth || 1;
    if (borderSides) boxNode.borderSides = borderSides;
  }
  if (cur.radius !== undefined) boxNode.radius = cur.radius;
  else if (cur.kind === 'modal') boxNode.radius = 16;
  if (cur.opacity !== undefined) boxNode.opacity = cur.opacity;
  if (boxClickActions) {
    boxNode.on = { click: boxClickActions };
  }
  return boxNode;
}

function topControls(pageId, available) {
  const go = (page) => available.has(toRpId(page)) ? [{ type: 'link', page: toRpId(page) }] : [];
  const controls = {
    'm-activity-detail': [
      ['未认证学生', [set('user_verified', 0), state('available')]],
      ['已认证学生', [set('user_verified', 1), state('available')]],
      ['满员活动', [state('full-waitlist')]],
    ],
    'm-auth-verify': [['查看已审核身份', [set('user_verified', 2), state('verified')]], ['去报名', go('m-home')]],
    'm-home': [
      ['满员活动 · 摄影外拍', go('m-activity-detail').length ? [set('open_full_activity', 1), ...go('m-activity-detail')] : []],
      ['登录', go('m-login')],
    ],
    'm-profile': [['信用档案', [state('credit-log')], 'm-prof-credit'], ['我的票券', go('m-tickets')]],
    'm-tickets': [['已核销电子票', go('m-ticket-detail').length ? [set('open_checked_ticket', 1), ...go('m-ticket-detail')] : []]],
    'm-messages': [['查看公告管理', go('admin-announcements')]],
    'admin-announcements': [['查看移动消息', go('m-messages')]],
    'admin-users': [['检查移动端登录', go('m-login')], ['查看学生认证', go('m-auth-verify')]],
    'admin-activities': [['查看退款订单', go('admin-orders')], ['查看学生票券', go('m-tickets')]],
    'm-org-dashboard': [['查看学生票券', go('m-tickets')]],
    'm-org-checkin': [['查看信用档案', go('m-profile')], ['查看电子票', go('m-ticket-detail')]],
  };
  return (controls[pageId] || []).filter(([, actions]) => actions.length);
}

function makeOngoing(upcoming) {
  const root = structuredClone(upcoming.root);
  const prune = (node) => {
    if (node.tag === 'MAIN') {
      const tabs = (child) => child.meta?.tabAttr === 'data-ticket-tab' || child.children?.some(tabs);
      const keepTabs = (container) => {
        // Keep the group's five actual tab elements and remove the upcoming ticket list.
        if (container.children?.some((child) => child.meta?.tabAttr === 'data-ticket-tab')) {
          const upcomingTab = container.children.find((child) => child.meta?.tabValue === 'upcoming');
          const ongoingTab = container.children.find((child) => child.meta?.tabValue === 'ongoing');
          if (upcomingTab && ongoingTab) {
            for (const prop of ['fill', 'color', 'stroke', 'strokeWidth']) {
              const tmp = upcomingTab[prop];
              upcomingTab[prop] = ongoingTab[prop];
              ongoingTab[prop] = tmp;
            }
          }
          return;
        }
        container.children = (container.children || []).filter(tabs);
        container.children.forEach(keepTabs);
      };
      const findTabY = (child) => child.meta?.tabAttr === 'data-ticket-tab' ? child.y + child.h
        : Math.max(0, ...(child.children || []).map(findTabY));
      const y = findTabY(node) + 28;
      keepTabs(node);
      node.children.push({ kind: 'label', x: 24, y, w: 342, h: 32, text: '进行中 · 暂无正在进行的活动票券', fontSize: 15 });
      return;
    }
    node.children?.forEach(prune);
  };
  prune(root);
  return { ...upcoming, state: 'ongoing', root };
}

function liftSticky(node, sticky) {
  const children = node.children || [];
  node.children = children.filter((child) => {
    if (child.meta?.stickyAction) {
      sticky.push(child);
      return false;
    }
    return true;
  });
  node.children.forEach((child) => liftSticky(child, sticky));
}

function compileBundle(bundleName, domain, irPages, iaRoutes) {
  const bundlePageIds = new Set(irPages.map((p) => toRpId(p.page_id)));
  const stats = { usedAssets: new Set() };
  const pages = irPages.map((irPage) => {
    const rpPageId = toRpId(irPage.page_id);
    const pageW = irPage.viewport.width;
    const controls = topControls(irPage.page_id, bundlePageIds);
    const headerHeight = FEEDBACK_BAR_H + (controls.length ? 32 : 0) + (rpPageId === 'm_chat' ? 66 : 0);
    const states = [...irPage.states];
    if (rpPageId === 'm_tickets') states.push(makeOngoing(states.find((s) => s.state === 'upcoming')));
    const stateNames = states.map((s) => s.state);
    const background = normalizeHexColor(states[0].background) || '#F8FAFC';
    const pageHeight = Math.max(irPage.viewport.height, ...states.map((s) => s.canvas.height)) + headerHeight;

    const renderState = (capture) => {
      const sid = toStateId(capture.state);
      const root = structuredClone(capture.root);
      const sticky = [];
      if (rpPageId === 'm_activity_detail') liftSticky(root, sticky);
      if (capture.state !== 'unverified-modal') {
        for (const bar of sticky) {
          const shiftX = bar.x;
          const targetY = Math.min(bar.y, irPage.viewport.height - headerHeight - bar.h - 8);
          // Insert an in-flow slot at the first sibling boundary that would overlap the CTA.
          // Keep foreground links and the price block above/below the CTA individually usable.
          const shift = (node, dy) => {
            node.y += dy;
            node.children?.forEach((child) => shift(child, dy));
          };
          const reserve = (node) => {
            for (const child of node.children || []) {
              if (child.x >= shiftX + bar.w || child.x + child.w <= shiftX) continue;
              if (child.y + child.h <= targetY || child.y >= capture.canvas.height) continue;
              if (child.y >= targetY || !child.children?.length) shift(child, bar.h + 12);
              else reserve(child);
            }
          };
          reserve(root);
          shift(bar, targetY - bar.y);
          root.children.push(bar);
        }
      }
      const ctx = { rpPageId, iaRoutes, stateNames, stateName: capture.state };
      const stateCtx = { rootRef: root, rootId: `${sid}_root`, rootName: capture.state, seq: 0, usedIds: new Set() };
      const content = convertNode(root, 0, 0, pageW, stateCtx, ctx, bundlePageIds, stats);
      content.y = headerHeight;
      content.w = pageW;
      content.h = pageHeight - headerHeight;
      content.fill ||= normalizeHexColor(capture.background) || background;
      return content;
    };

    const content = states.length === 1 ? renderState(states[0]) : {
      type: 'dynamic-panel', id: 'page_states', name: `${irPage.title} · 页面状态`,
      x: 0, y: 0, w: pageW, h: pageHeight,
      // Reserve the status strip inside each native state. Both the state preview
      // and the composed page then use the same coordinates for the content.
      states: states.map((capture) => ({
        id: toStateId(capture.state), name: capture.state,
        root: {
          type: 'box', id: 'state_frame', name: capture.state, layout: 'stack',
          x: 0, y: 0, w: pageW, h: pageHeight, children: [renderState(capture)],
        },
      })),
    };
    const header = [{
      type: 'label', id: 'rp_feedback', name: '业务状态', x: 8, y: 2,
      w: pageW - 16, h: 28, text: '', fontSize: 13, color: '#334155', fill: '#EAF2FF', fontFamily: WIN_FONT,
    }];
    if (rpPageId === 'm_chat') {
      header.push({
        type: 'label', id: 'chat_message', name: '最新发出的私信气泡',
        x: 48, y: headerHeight - 62, w: pageW - 56, h: 58, text: '',
        fontSize: 14, fill: '#DBEAFE', radius: 12, color: '#1E3A8A', fontFamily: WIN_FONT,
      });
    }
    controls.forEach(([label, actions, declaredId], i) => {
      const width = Math.floor((pageW - 16) / controls.length);
      header.push({
        type: 'button', id: `prototype_control_${i}`, name: declaredId ? `${declaredId} | ${label}` : label, text: label,
        x: 8 + width * i, y: FEEDBACK_BAR_H, w: width - 6, h: 29,
        fontSize: 13, fontFamily: WIN_FONT, fill: '#EFF6FF', color: '#1D4ED8', on: { click: actions },
      });
    });
    const load = pageLoad(irPage.page_id);
    return {
      id: rpPageId, name: irPage.title, canvas: { w: pageW, h: pageHeight },
      ...(load ? { on: { load } } : {}),
      root: { type: 'box', id: 'root', name: irPage.title, layout: 'stack',
        x: 0, y: 0, w: pageW, h: pageHeight, fill: background, children: [content, ...header] },
    };
  });

  return { spec: { language: 'rp/1', target: 9, name: bundleName, domain, theme: 'enterprise-light', variables, pages }, stats };
}

function assertCapture(rpIr, iaRoutes) {
  assertBinding(rpIr);
  const expected = getCumulativePages(iaRoutes, rpIr.slice);
  if (!matchesIds(rpIr.pages.map((page) => page.page_id), expected.map((page) => page.page_id))) {
    throw new Error(`IR slice ${rpIr.slice} page set does not match specs/ia-routes.json`);
  }
  for (const page of rpIr.pages) {
    const route = expected.find((entry) => entry.page_id === page.page_id);
    if (page.slice !== route.slice || page.end !== route.end
      || !matchesIds(page.states.map((capture) => capture.state), route.capture_states)) {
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
  if (!full && opts.bundle && opts.bundle !== partialName) {
    throw new Error(`Slice ${ir.slice} cannot produce ${opts.bundle}; only ${partialName} is allowed`);
  }
  const outDir = opts.outDir || (full
    ? (opts.bundle ? path.join(rp1Dir, 'single', opts.bundle) : rp1Dir)
    : path.join(rp1Dir, 'slices', ir.slice));
  if ((!full || opts.bundle) && fs.existsSync(path.join(outDir, 'xiaoju-all.rp1.json')) && opts.bundle !== 'xiaoju-all') {
    throw new Error('A partial or single-bundle compile needs a separate output directory from the full 4-bundle handoff/rp1');
  }
  const protectedDir = path.join(ROOT_DIR, 'axure-win');
  let physicalDir = outDir;
  while (!fs.existsSync(physicalDir)) physicalDir = path.dirname(physicalDir);
  const writeDir = path.resolve(fs.realpathSync(physicalDir), path.relative(physicalDir, outDir));
  if (writeDir === protectedDir || writeDir.startsWith(protectedDir + path.sep)) {
    throw new Error('axure-win is Windows-only');
  }
  const bundles = full ? [
    ['s0-probe', 'mobile', ir.pages.filter((p) => p.slice === 'S0')],
    ['xiaoju-mobile', 'mobile', ir.pages.filter((p) => p.end === 'mobile')],
    ['xiaoju-admin', 'web', ir.pages.filter((p) => p.end !== 'mobile')],
    ['xiaoju-all', 'web', ir.pages],
  ] : [[partialName, 'mobile', ir.pages]];
  if (opts.bundle && !bundles.some(([name]) => name === opts.bundle)) throw new Error(`Unknown bundle: ${opts.bundle}`);
  const compiled = bundles.filter(([name]) => !opts.bundle || opts.bundle === name).map(([name, domain, pages]) => {
    const file = `${name}.rp1.json`;
    return { ...compileBundle(`校聚 · ${name}`, domain, pages, iaRoutes), file };
  });
  const assetDir = path.join(outDir, 'assets');
  fs.mkdirSync(assetDir, { recursive: true });
  const assets = new Set(compiled.flatMap(({ stats }) => [...stats.usedAssets]));
  for (const name of assets) fs.copyFileSync(path.join(ROOT_DIR, 'handoff', 'assets-raster', name), path.join(assetDir, name));
  const summaries = compiled.map(({ spec, file }) => {
    const result = auditBundle(spec, path.join(outDir, file), iaRoutes);
    if (!result.ok) throw new Error(`${file}: ${result.errors.join('; ')}`);
    const sha256 = crypto.createHash('sha256').update(JSON.stringify(spec, null, 2)).digest('hex');
    return { file, sha256, ...result };
  });
  for (const { spec, file } of compiled) fs.writeFileSync(path.join(outDir, file), JSON.stringify(spec, null, 2));
  const { build_id, spec_rev, dist_hash, capture_provenance } = ir;
  const meta = { build_id, spec_rev, dist_hash, capture_provenance, slice: ir.slice, zee_rp_commit: zeeCommit, full_denominator: 72, bundles: summaries };
  fs.writeFileSync(path.join(outDir, 'build-meta.json'), JSON.stringify(meta, null, 2) + '\n');
  const rows = summaries.map((b) => `| ${b.file} | ${b.pages} | ${b.captured_states} | ${b.wired_interactions}/72 | ${b.observable_interactions}/72 | ${b.event_widgets} |`).join('\n');
  const checklist = `# 校聚 RP/1 编译与 Windows 验收清单

输入 \`${build_id}\` · \`${spec_rev}\` · dist \`${dist_hash}\`
采集来源 \`${capture_provenance?.method || 'unknown'}\` · 切片 \`${ir.slice}\` · 全量声明分母 72。

| 包 | 页 | 采集态 | 已接线 | 可观察 | 带事件控件 |
| --- | ---: | ---: | ---: | ---: | ---: |
${rows}

${summaries.map((b) => b.not_observable.length ? `- ${b.file} 未计入可观察分子：${b.not_observable.join('、')}` : '').filter(Boolean).join('\n')}

带事件控件含 click/change 等事件。可观察分子由实际事件与可达状态计算，包含可见内容更新、有效跨页跳转、状态切换、显隐和被其他页或分支消费的变量。票券「进行中」为额外原型态，单独于 54 个基准采集态。

## 样式

- 保留组件坐标、颜色、原生表单、字号字重、可映射边线方向、圆角和 PNG 图像。文本优先扩宽或换行。
- 复杂 CSS 渐变取首色实底，投影与混合模式省略，多边颜色/粗细统一为首个有效边样式。底部导航置于长画布末尾，详情主 CTA 保留首屏。
- 截图对比和 RP/1 静态检查是前置证据。实际字体、点击、交互及打开保存由 Windows 验收。

## Windows 原生验收

- [ ] 用 Windows Axure RP 9 新建单页空白工程，将页面命名为 Page 1 并保存模板。
- [ ] 生成并打开 S0，验证中文排版、七个分类、首屏 CTA、身份守卫和审核抽屉关闭。
- [ ] 浏览器预览 S0，原地保存、关闭并重新打开。通过后生成全量包。
- [ ] 验证公告发布/下线、封禁/解封、认证审核、活动取消退款、支付取消与成功去向、重复核销、私信和信用档案同步。
`;
  fs.writeFileSync(path.join(outDir, 'prebuild-checklist.md'), checklist);
  console.log(JSON.stringify({ ok: true, ...meta }, null, 2));
}

main();
