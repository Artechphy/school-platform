#!/usr/bin/env node
/**
 * Full-fidelity RP-IR Extractor & 2x PNG Asset Rasterizer (macOS / Windows cross-platform).
 *
 * Reads specs/*.json and runs the built app/dist in headless Google Chrome (?capture=1),
 * walks the COMPLETE visible DOM tree (full scroll height, containers, typography, native form
 * controls, dialogs, images, inline SVGs) for all 25 pages / 54 states, rasterizes all SVGs &
 * images to 2x PNGs under `handoff/assets-raster/`, and writes `handoff/rp-ir.json`.
 *
 * Strictly additive: does NOT touch `handoff/manifest.json` or `handoff/acceptance-checklist.json`,
 * preserving PR-01..PR-07 and build_id invariants.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { currentBinding, distDir } from './build-inputs.mjs';
import {
  ROOT_DIR,
  getCumulativePages,
  launchChrome,
  loadSpecs,
  startDistServer,
} from '../../../../checks/lib/meta.mjs';

function parseArgs(argv) {
  const opts = {
    slice: 'ALL',
    out: null,
    rasterDir: path.join(ROOT_DIR, 'handoff', 'assets-raster'),
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--slice=')) opts.slice = arg.slice('--slice='.length);
    else if (arg === '--slice' && argv[i + 1]) opts.slice = argv[++i];
    else if (arg.startsWith('--out=')) opts.out = path.resolve(argv[i].slice('--out='.length));
    else if (arg === '--out' && argv[i + 1]) opts.out = path.resolve(argv[++i]);
    else if (arg.startsWith('--raster-dir=')) opts.rasterDir = path.resolve(arg.slice('--raster-dir='.length));
  }
  opts.out ||= opts.slice === 'ALL' ? path.join(ROOT_DIR, 'handoff', 'rp-ir.json')
    : path.join(ROOT_DIR, 'handoff', 'rp1', 'slices', opts.slice, 'rp-ir.json');
  return opts;
}

async function switchPersonaInBrowser(page, userId) {
  await page.evaluate((uid) => {
    const key = 'xiaoju-platform-store-v1';
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : { state: {}, version: 0 };
    parsed.state = { ...(parsed.state || {}), currentUserId: uid };
    window.localStorage.setItem(key, JSON.stringify(parsed));
  }, userId);
  await page.reload({ waitUntil: 'networkidle' });
}

async function prepareState(page, baseUrl, pageSpec, stateName) {
  const targetRoute = pageSpec.sample_route ?? pageSpec.route;

  if (pageSpec.page_id === 'm-home') {
    await page.goto(`${baseUrl}${targetRoute}?capture=1`, { waitUntil: 'networkidle' });
    if (stateName === 'category-filtered') {
      await page.locator('[data-interaction-id="m-home-category"]', { hasText: '演出' }).click();
      await page.waitForTimeout(120);
    }
    return targetRoute;
  }

  if (pageSpec.page_id === 'm-activity-detail') {
    if (stateName === 'full-waitlist') {
      const fullRoute = '/m/activity/act-photo';
      await page.goto(`${baseUrl}${fullRoute}?capture=1`, { waitUntil: 'networkidle' });
      await switchPersonaInBrowser(page, 'u-student-a');
      return fullRoute;
    }
    if (stateName === 'unverified-modal') {
      await page.goto(`${baseUrl}${targetRoute}?capture=1`, { waitUntil: 'networkidle' });
      await switchPersonaInBrowser(page, 'u-student-unverified');
      await page.locator('[data-interaction-id="m-detail-register"]').click();
      await page.locator('dialog[open]').waitFor({ state: 'visible', timeout: 5000 });
      await page.waitForTimeout(120);
      return targetRoute;
    }
    await page.goto(`${baseUrl}${targetRoute}?capture=1`, { waitUntil: 'networkidle' });
    await switchPersonaInBrowser(page, 'u-student-a');
    return targetRoute;
  }

  if (pageSpec.page_id === 'admin-activities') {
    await page.goto(`${baseUrl}${targetRoute}?capture=1`, { waitUntil: 'networkidle' });
    await switchPersonaInBrowser(page, 'u-admin');
    if (stateName === 'detail-drawer') {
      await page.locator('[data-interaction-id="adm-act-inspect"]').first().click();
      await page.locator('dialog[open]').waitFor({ state: 'visible', timeout: 5000 });
      await page.waitForTimeout(120);
    }
    return targetRoute;
  }

  if (pageSpec.page_id === 'm-login') {
    await page.goto(`${baseUrl}${targetRoute}?capture=1`, { waitUntil: 'networkidle' });
    if (stateName === 'banned-blocked') {
      await page.locator('[data-interaction-id="m-login-banned"]').click();
      await page.locator('[data-banned-banner="true"]').waitFor({ state: 'visible', timeout: 5000 });
      await page.waitForTimeout(2350);
    }
    return targetRoute;
  }

  if (pageSpec.page_id === 'm-auth-verify') {
    await page.goto(`${baseUrl}${targetRoute}?capture=1`, { waitUntil: 'networkidle' });
    if (stateName === 'unverified') await switchPersonaInBrowser(page, 'u-student-unverified');
    else if (stateName === 'pending') await switchPersonaInBrowser(page, 'u-org-music');
    else await switchPersonaInBrowser(page, 'u-student-a');
    return targetRoute;
  }

  if (pageSpec.page_id === 'm-interests') {
    await page.goto(`${baseUrl}${targetRoute}?capture=1`, { waitUntil: 'networkidle' });
    await switchPersonaInBrowser(page, 'u-student-a');
    return targetRoute;
  }

  if (pageSpec.page_id === 'm-checkout') {
    await page.goto(`${baseUrl}${targetRoute}?capture=1`, { waitUntil: 'networkidle' });
    await switchPersonaInBrowser(page, 'u-student-a');
    if (stateName === 'payment-modal' || stateName === 'success') {
      await page.locator('[data-interaction-id="m-checkout-pay"]').click();
      await page.locator('dialog[open]').waitFor({ state: 'visible', timeout: 5000 });
      await page.waitForTimeout(120);
      if (stateName === 'success') {
        await page.locator('[data-checkout-confirm-pay="true"]').click();
        await page.locator('[data-checkout-state="success"]').waitFor({ state: 'visible', timeout: 5000 });
        await page.waitForTimeout(2350);
      }
    }
    return targetRoute;
  }

  if (pageSpec.page_id === 'm-tickets') {
    await page.goto(`${baseUrl}${targetRoute}?capture=1`, { waitUntil: 'networkidle' });
    if (stateName === 'waitlisted') {
      await switchPersonaInBrowser(page, 'u-student-b');
      await page.locator('[data-ticket-tab="waitlisted"]').click();
      await page.waitForTimeout(120);
    } else if (stateName === 'ended') {
      await switchPersonaInBrowser(page, 'u-student-a');
      await page.locator('[data-ticket-tab="ended"]').click();
      await page.waitForTimeout(120);
    } else if (stateName === 'cancelled') {
      await switchPersonaInBrowser(page, 'u-student-a');
      await page.locator('[data-ticket-tab="cancelled"]').click();
      await page.waitForTimeout(120);
    } else {
      await switchPersonaInBrowser(page, 'u-student-a');
    }
    return targetRoute;
  }

  if (pageSpec.page_id === 'm-ticket-detail') {
    let route = targetRoute;
    if (stateName === 'checked-in') route = '/m/tickets/tkt-seed-checkedin';
    else if (stateName === 'refunded') route = '/m/tickets/tkt-seed-refunded';
    await page.goto(`${baseUrl}${route}?capture=1`, { waitUntil: 'networkidle' });
    await switchPersonaInBrowser(page, 'u-student-a');
    return route;
  }

  if (pageSpec.page_id === 'm-org-dashboard') {
    await page.goto(`${baseUrl}${targetRoute}?capture=1`, { waitUntil: 'networkidle' });
    await switchPersonaInBrowser(page, 'u-org-photo');
    return targetRoute;
  }

  if (pageSpec.page_id === 'm-org-publish') {
    await page.goto(`${baseUrl}${targetRoute}?capture=1`, { waitUntil: 'networkidle' });
    await switchPersonaInBrowser(page, 'u-org-photo');
    if (stateName === 'multi-tier') {
      await page.locator('[data-interaction-id="m-pub-tiers"]').click();
      await page.waitForTimeout(2350);
    }
    return targetRoute;
  }

  if (pageSpec.page_id === 'm-org-checkin') {
    await page.goto(`${baseUrl}${targetRoute}?capture=1`, { waitUntil: 'networkidle' });
    await switchPersonaInBrowser(page, 'u-org-photo');
    if (stateName === 'checkin-success' || stateName === 'duplicate-rejected') {
      await page.locator('[data-interaction-id="m-checkin-scan"]').click();
      await page.locator('[data-checkin-result="success"]').waitFor({ state: 'visible', timeout: 5000 });
      if (stateName === 'duplicate-rejected') {
        await page.locator('[data-interaction-id="m-checkin-scan"]').click();
        await page.locator('[data-checkin-result="duplicate-rejected"]').waitFor({ state: 'visible', timeout: 5000 });
      }
      await page.waitForTimeout(2350);
    }
    return targetRoute;
  }

  if (pageSpec.page_id === 'admin-users') {
    await page.goto(`${baseUrl}${targetRoute}?capture=1`, { waitUntil: 'networkidle' });
    await switchPersonaInBrowser(page, 'u-admin');
    if (stateName === 'org-audit') {
      await page.locator('[data-audit-tab="org-audit"]').click();
      await page.waitForTimeout(120);
    }
    return targetRoute;
  }

  if (pageSpec.page_id === 'm-youth-points') {
    await page.goto(`${baseUrl}${targetRoute}?capture=1`, { waitUntil: 'networkidle' });
    if (stateName === 'insufficient-blocked') {
      await switchPersonaInBrowser(page, 'u-student-lowcredit');
      await page.locator('[data-interaction-id="m-pts-redeem-merch"]').click();
      await page.locator('[data-points-error="INSUFFICIENT_POINTS"]').waitFor({ state: 'visible', timeout: 5000 });
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(2350);
    } else if (stateName === 'ledger') {
      await switchPersonaInBrowser(page, 'u-student-a');
      await page.locator('[data-points-tab="ledger"]').click();
      await page.waitForTimeout(120);
    } else {
      await switchPersonaInBrowser(page, 'u-student-a');
    }
    return targetRoute;
  }

  if (pageSpec.page_id === 'm-profile') {
    await page.goto(`${baseUrl}${targetRoute}?capture=1`, { waitUntil: 'networkidle' });
    if (stateName === 'credit-log') {
      await switchPersonaInBrowser(page, 'u-student-lowcredit');
      await page.locator('[data-profile-tab="credit-log"]').click();
      await page.waitForTimeout(120);
    } else if (stateName === 'favorites') {
      await switchPersonaInBrowser(page, 'u-student-a');
      await page.locator('[data-profile-tab="favorites"]').click();
      await page.waitForTimeout(120);
    } else {
      await switchPersonaInBrowser(page, 'u-student-a');
    }
    return targetRoute;
  }

  if (pageSpec.page_id === 'admin-orders') {
    await page.goto(`${baseUrl}${targetRoute}?capture=1`, { waitUntil: 'networkidle' });
    await switchPersonaInBrowser(page, 'u-admin');
    if (stateName === 'refunds') {
      await page.locator('[data-orders-tab="refunds"]').click();
      await page.waitForTimeout(120);
    } else if (stateName === 'complaints') {
      await page.locator('[data-orders-tab="complaints"]').click();
      await page.waitForTimeout(120);
    }
    return targetRoute;
  }

  if (pageSpec.page_id === 'admin-points') {
    await page.goto(`${baseUrl}${targetRoute}?capture=1`, { waitUntil: 'networkidle' });
    await switchPersonaInBrowser(page, 'u-admin');
    if (stateName === 'redemption-audit') {
      await page.locator('[data-points-admin-tab="redemption-audit"]').click();
      await page.waitForTimeout(120);
    }
    return targetRoute;
  }

  if (pageSpec.page_id === 'm-search') {
    await page.goto(`${baseUrl}${targetRoute}?capture=1`, { waitUntil: 'networkidle' });
    await switchPersonaInBrowser(page, 'u-student-a');
    if (stateName === 'empty') {
      await page.locator('[data-interaction-id="m-search-keyword"]').fill('不存在的神秘活动XYZ');
      await page.locator('[data-search-state="empty"]').waitFor({ state: 'visible', timeout: 3000 });
      await page.waitForTimeout(120);
    }
    return targetRoute;
  }

  if (pageSpec.page_id === 'm-messages') {
    await page.goto(`${baseUrl}${targetRoute}?capture=1`, { waitUntil: 'networkidle' });
    await switchPersonaInBrowser(page, 'u-student-a');
    if (stateName === 'chats') {
      await page.locator('[data-msg-tab="chats"]').click();
      await page.waitForTimeout(120);
    } else if (stateName === 'announcements') {
      await page.locator('[data-msg-tab="announcements"]').click();
      await page.waitForTimeout(120);
    }
    return targetRoute;
  }

  if (pageSpec.page_id === 'm-chat') {
    await page.goto(`${baseUrl}${targetRoute}?capture=1`, { waitUntil: 'networkidle' });
    await switchPersonaInBrowser(page, 'u-student-a');
    await page.waitForTimeout(120);
    return targetRoute;
  }

  if (pageSpec.page_id === 'm-review') {
    if (stateName === 'submit-review') {
      const reviewRoute = '/m/activity/act-ai-talk/review';
      await page.goto(`${baseUrl}${reviewRoute}?capture=1`, { waitUntil: 'networkidle' });
      await switchPersonaInBrowser(page, 'u-student-a');
      await page.waitForTimeout(120);
      return reviewRoute;
    }
    await page.goto(`${baseUrl}${targetRoute}?capture=1`, { waitUntil: 'networkidle' });
    await switchPersonaInBrowser(page, 'u-student-a');
    if (stateName === 'highlight-album') {
      await page.locator('[data-review-tab="highlight-album"]').click();
      await page.waitForTimeout(120);
    }
    return targetRoute;
  }

  if (pageSpec.page_id === 'admin-dashboard' || pageSpec.page_id === 'admin-announcements') {
    await page.goto(`${baseUrl}${targetRoute}?capture=1`, { waitUntil: 'networkidle' });
    await switchPersonaInBrowser(page, 'u-admin');
    await page.waitForTimeout(120);
    return targetRoute;
  }

  await page.goto(`${baseUrl}${targetRoute}?capture=1`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(120);
  return targetRoute;
}

/**
 * Walk full DOM inside [data-capture-root] in browser and emit rich RP-IR nodes
 * plus 2x rasterized PNG data URLs for every <img> and <svg>.
 */
async function extractFullDomState(page, viewport) {
  return page.evaluate(async ({ vw, vh }) => {
    const demoShellCount = document.querySelectorAll('[data-demo-harness]').length;
    const root = document.querySelector('[data-capture-root]');
    if (!root) {
      return { missingRoot: true, demoShellCount };
    }

    window.scrollTo(0, 0);
    // RP/1 has no horizontal scrolling pill strip. Distribute the real pills in one row
    // using browser layout before reading their boxes, including the last offscreen pill.
    const categoryPills = [...root.querySelectorAll('[data-interaction-id="m-home-category"]')];
    if (categoryPills.length) {
      categoryPills[0].parentElement.style.gap = '2px';
      for (const pill of categoryPills) {
        Object.assign(pill.style, { flex: '1 1 0', minWidth: '0', paddingInline: '2px' });
      }
    }
    const rootRect = root.getBoundingClientRect();
    const originX = rootRect.left;
    const originY = rootRect.top;

    const SKIP = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'HEAD', 'TITLE', 'NOSCRIPT', 'TEMPLATE', 'OPTION', 'SOURCE', 'TRACK']);
    const INLINE_TEXT_ONLY = new Set(['SPAN', 'STRONG', 'EM', 'B', 'I', 'U', 'SMALL', 'CODE', 'MARK', 'ABBR', 'TIME', 'SUP', 'SUB']);
    const TAB_ATTRS = [
      'data-ticket-tab',
      'data-audit-tab',
      'data-points-tab',
      'data-profile-tab',
      'data-orders-tab',
      'data-points-admin-tab',
      'data-msg-tab',
      'data-review-tab',
    ];

    const toHex = (c) => {
      if (!c || typeof c !== 'string') return null;
      const m = c.match(/^rgba?\(\s*(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)(?:\s*[,/]\s*([\d.]+))?\s*\)$/i);
      if (!m) return c.startsWith('#') ? c.slice(0, 7).toUpperCase() : null;
      const a = m[4] === undefined ? 1 : Number(m[4]);
      if (a < 0.04) return null;
      const hex = [m[1], m[2], m[3]]
        .map((n) => Math.max(0, Math.min(255, Math.round(Number(n)))).toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase();
      if (a < 0.98) {
        return '#' + hex + Math.max(1, Math.min(255, Math.round(a * 255))).toString(16).padStart(2, '0').toUpperCase();
      }
      return '#' + hex;
    };

    const parseGradientFallback = (bgImg) => {
      if (!bgImg || bgImg === 'none' || !bgImg.includes('gradient')) return null;
      const colors = bgImg.match(/rgba?\([^)]+\)|#[0-9a-fA-F]{3,8}/g);
      if (!colors || !colors.length) return null;
      return toHex(colors[0]);
    };

    const imgToPng2x = async (el, w, h) => {
      try {
        const cw = Math.max(2, Math.min(1600, Math.round(w * 2)));
        const ch = Math.max(2, Math.min(1600, Math.round(h * 2)));
        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(el, 0, 0, cw, ch);
        return canvas.toDataURL('image/png');
      } catch {
        return null;
      }
    };

    const svgToPng2x = async (svgEl, w, h) => {
      try {
        const clone = svgEl.cloneNode(true);
        if (!clone.getAttribute('xmlns')) clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        const cw = Math.max(2, Math.min(1600, Math.round(w * 2)));
        const ch = Math.max(2, Math.min(1600, Math.round(h * 2)));
        clone.setAttribute('width', String(cw));
        clone.setAttribute('height', String(ch));
        const cs = getComputedStyle(svgEl);
        if (!clone.getAttribute('color') && cs.color) {
          clone.style.color = cs.color;
        }
        const xml = new XMLSerializer().serializeToString(clone);
        const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
        const img = new Image();
        await new Promise((resolveImg, rejectImg) => {
          img.onload = resolveImg;
          img.onerror = rejectImg;
          img.src = url;
        });
        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, cw, ch);
        return canvas.toDataURL('image/png');
      } catch {
        return null;
      }
    };

    const onlyInlineChildren = (el) => {
      if (el.children.length === 0) return true;
      return Array.from(el.children).every(
        (ch) => INLINE_TEXT_ONLY.has((ch.tagName || '').toUpperCase()) && ch.children.length === 0,
      );
    };

    const extractBorders = (cs) => {
      const sides = [
        ['top', parseFloat(cs.borderTopWidth) || 0, toHex(cs.borderTopColor)],
        ['right', parseFloat(cs.borderRightWidth) || 0, toHex(cs.borderRightColor)],
        ['bottom', parseFloat(cs.borderBottomWidth) || 0, toHex(cs.borderBottomColor)],
        ['left', parseFloat(cs.borderLeftWidth) || 0, toHex(cs.borderLeftColor)],
      ].filter(([, bw, col]) => bw > 0 && col);
      if (!sides.length) return {};
      if (sides.length === 4 && sides.every((s) => Math.abs(s[1] - sides[0][1]) < 0.6 && s[2] === sides[0][2])) {
        return { stroke: sides[0][2], strokeWidth: Math.max(1, Math.round(sides[0][1])) };
      }
      return {
        stroke: sides[0][2],
        strokeWidth: Math.max(1, Math.round(sides[0][1])),
        borderSides: sides.map((s) => s[0]),
      };
    };

    const parseRadius = (cs, w, h) => {
      const vals = [
        cs.borderTopLeftRadius,
        cs.borderTopRightRadius,
        cs.borderBottomRightRadius,
        cs.borderBottomLeftRadius,
      ].map((v) => parseFloat(v) || 0);
      const maxR = Math.max(...vals);
      if (maxR <= 0) return undefined;
      return Math.min(Math.round(maxR), Math.floor(Math.min(w, h) / 2));
    };

    const getInteractionMeta = (el) => {
      const stickyAction = el.classList.contains('xj-detail-sticky-bar');
      const interactionId = el.getAttribute('data-interaction-id') || null;
      const widgetHint = el.getAttribute('data-widget-type') || null;
      const href = el.tagName === 'A' ? el.getAttribute('href') || null : null;
      const confirmPay = el.getAttribute('data-checkout-confirm-pay') === 'true';
      let tabAttr = null;
      let tabValue = null;
      for (const attr of TAB_ATTRS) {
        const val = el.getAttribute(attr);
        if (val) {
          tabAttr = attr;
          tabValue = val;
          break;
        }
      }
      return {
        ...(interactionId ? { interactionId } : {}),
        ...(widgetHint ? { widgetHint } : {}),
        ...(href ? { href } : {}),
        ...(stickyAction ? { stickyAction: true } : {}),
        ...(confirmPay ? { confirmPay: true } : {}),
        ...(tabAttr ? { tabAttr, tabValue } : {}),
      };
    };

    let maxBottom = vh;

    // Detect open <dialog> rects so opaque modal overlays don't cause occluded background text overlaps
    const openDialogRects = Array.from(root.querySelectorAll('dialog[open]')).filter((d) => {
      const style = getComputedStyle(d);
      const fill = toHex(style.backgroundColor);
      return style.display !== 'none' && style.visibility !== 'hidden'
        && Number(style.opacity) >= 0.98 && fill?.length === 7;
    }).map((d) => {
      const r = d.getBoundingClientRect();
      return {
        left: Math.round(r.left - originX),
        top: Math.round(r.top - originY),
        right: Math.round(r.right - originX),
        bottom: Math.round(r.bottom - originY),
      };
    });

    const isOccludedByDialog = (x, y, w, h, insideDialog) => {
      if (insideDialog || !openDialogRects.length) return false;
      const r2 = x + w;
      const b2 = y + h;
      return openDialogRects.some((dr) => {
        const overlapW = Math.max(0, Math.min(r2, dr.right) - Math.max(x, dr.left));
        const overlapH = Math.max(0, Math.min(b2, dr.bottom) - Math.max(y, dr.top));
        return overlapW * overlapH >= w * h * 0.65;
      });
    };

    // Detect fixed bottom navigation bar / sticky mobile action bar (NEVER table cells TH/TD!)
    const isFixedBottomChrome = (el, cs, rect) => {
      const t = (el.tagName || '').toUpperCase();
      if (t === 'TH' || t === 'TD' || t === 'TR' || t === 'THEAD' || t === 'TABLE') return false;
      if (t === 'HEADER' || rect.top < vh * 0.45) return false;
      if (cs.position === 'fixed') {
        return rect.bottom >= vh - 24 && rect.height <= 180;
      }
      if (cs.position === 'sticky') {
        const cls = typeof el.className === 'string' ? el.className : '';
        const isBottomChrome = t === 'NAV' || t === 'FOOTER' || /bottom|sticky-panel|sticky-bar|action-bar|tabbar/i.test(cls);
        return isBottomChrome && rect.bottom >= vh - 180 && rect.bottom <= vh + 24 && rect.height <= 200;
      }
      return false;
    };

    const walk = async (el, insideDialog = false, clipRect = null) => {
      if (!el) return null;
      const tag = (el.tagName || '').toUpperCase();
      if (SKIP.has(tag)) return null;
      if (tag === 'DIALOG' && !el.hasAttribute('open')) return null;

      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) {
        return null;
      }

      const rect = el.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return null;

      // Skip items scrolled outside an overflow-hidden/scroll ancestor (e.g., horizontal pill rows)
      if (clipRect && !insideDialog) {
        if (rect.right <= clipRect.left + 2 || rect.left >= clipRect.right - 2) return null;
        if (rect.left < clipRect.left - 4 || rect.right > clipRect.right + 4) return null;
      }

      const nextClipRect =
        !insideDialog &&
        ['hidden', 'auto', 'scroll', 'clip'].includes(cs.overflowX) &&
        rect.width < vw + 4
          ? { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom }
          : clipRect;

      // Clamp horizontal coordinates inside viewport width so zero horizontal overflow carries to RP 9
      const rawX = Math.round(rect.left - originX);
      const rawY = Math.round(rect.top - originY);
      if (rawX >= vw - 2 || rawX + rect.width <= 2) return null;
      const x = Math.max(0, Math.min(vw - 2, rawX));
      const y = Math.max(0, rawY);
      const w = Math.max(2, Math.min(vw - x, Math.round(rect.width - Math.max(0, x - rawX))));
      const h = Math.max(2, Math.round(rect.height));
      const fixedBottom = !insideDialog && isFixedBottomChrome(el, cs, rect);
      if (!fixedBottom && y + h > maxBottom) maxBottom = y + h;

      const solidFill = toHex(cs.backgroundColor);
      const gradFill = parseGradientFallback(cs.backgroundImage);
      const fill = solidFill || gradFill || undefined;
      const radius = parseRadius(cs, w, h);
      const borders = extractBorders(cs);
      const opacity = parseFloat(cs.opacity) < 0.98 ? Number(parseFloat(cs.opacity).toFixed(2)) : undefined;
      const color = toHex(cs.color) || '#0F172A';
      const fontSize = Math.max(10, Math.min(48, Math.round(parseFloat(cs.fontSize) || 14)));
      const rawWeight = parseInt(cs.fontWeight, 10);
      const fontWeight = Number.isFinite(rawWeight) ? rawWeight : 400;
      const rawLh = parseFloat(cs.lineHeight);
      const lineHeight = Number.isFinite(rawLh) && rawLh > 0 ? Math.round(rawLh) : undefined;
      const textAlign = ['left', 'center', 'right'].includes(cs.textAlign) ? cs.textAlign : undefined;
      const meta = getInteractionMeta(el);
      const hasShadow = cs.boxShadow && cs.boxShadow !== 'none';

      const base = {
        tag,
        x,
        y,
        w,
        h,
        ...(fill ? { fill } : {}),
        ...(radius !== undefined ? { radius } : {}),
        ...borders,
        ...(hasShadow ? { shadowPreset: insideDialog || tag === 'DIALOG' ? 'lg' : 'sm' } : {}),
        ...(opacity !== undefined ? { opacity } : {}),
        ...(insideDialog ? { inModal: true } : {}),
        ...(fixedBottom ? { fixedBottom: true } : {}),
        meta,
      };

      // Unified <label><input type="radio|checkbox" /> text</label> -> single native radio/checkbox without duplicate text
      if (tag === 'LABEL') {
        const ctrl = el.querySelector('input[type="radio"], input[type="checkbox"]');
        if (ctrl && el.querySelectorAll('input').length === 1) {
          const itype = ctrl.type.toLowerCase();
          const txt = (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60);
          if (isOccludedByDialog(x, y, w, h, insideDialog)) return null;
          return {
            ...base,
            kind: itype,
            text: txt || (itype === 'checkbox' ? '复选框' : '单选项'),
            checked: Boolean(ctrl.checked),
            ...(itype === 'radio' ? { radioGroup: ctrl.name || '' } : {}),
            color,
            fontSize,
            meta: { ...meta, ...getInteractionMeta(ctrl) },
          };
        }
      }

      if (tag === 'HR') {
        return { ...base, kind: 'divider', color: borders.stroke || fill || '#CBD5E1' };
      }

      if (tag === 'IMG') {
        if (isOccludedByDialog(x, y, w, h, insideDialog)) return null;
        const dataUrl = await imgToPng2x(el, w, h);
        return {
          ...base,
          kind: 'image',
          dataUrl,
          srcHint: el.getAttribute('src') || '',
          alt: el.getAttribute('alt') || '',
        };
      }

      if (tag === 'SVG') {
        if (isOccludedByDialog(x, y, w, h, insideDialog)) return null;
        const dataUrl = await svgToPng2x(el, w, h);
        return {
          ...base,
          kind: 'image',
          isSvg: true,
          dataUrl,
          alt: el.getAttribute('aria-label') || 'icon',
        };
      }

      if (tag === 'INPUT') {
        const itype = (el.type || 'text').toLowerCase();
        if (itype === 'hidden') return null;
        if (isOccludedByDialog(x, y, w, h, insideDialog)) return null;
        if (itype === 'checkbox' || itype === 'radio') {
          const txt = (el.getAttribute('aria-label') || '').trim().slice(0, 40);
          return {
            ...base,
            w: Math.max(w, txt ? 80 : 24),
            h: Math.max(h, 24),
            kind: itype,
            text: txt || ' ',
            checked: Boolean(el.checked),
            ...(itype === 'radio' ? { radioGroup: el.name || '' } : {}),
            color,
            fontSize,
          };
        }
        if (itype === 'button' || itype === 'submit') {
          return {
            ...base,
            kind: 'button',
            text: (el.value || '提交').trim().slice(0, 80),
            color,
            fontSize,
            fontWeight,
          };
        }
        return {
          ...base,
          kind: 'input',
          value: String(el.value || '').slice(0, 120),
          placeholder: String(el.placeholder || '').slice(0, 80),
          color,
          fontSize,
          fontWeight,
        };
      }

      if (tag === 'TEXTAREA') {
        if (isOccludedByDialog(x, y, w, h, insideDialog)) return null;
        return {
          ...base,
          kind: 'input',
          multiline: true,
          value: String(el.value || '').slice(0, 200),
          placeholder: String(el.placeholder || '').slice(0, 80),
          color,
          fontSize,
          fontWeight,
        };
      }

      if (tag === 'SELECT') {
        if (isOccludedByDialog(x, y, w, h, insideDialog)) return null;
        const options = Array.from(el.options || [])
          .map((o) => (o.textContent || '').trim())
          .filter(Boolean);
        return {
          ...base,
          kind: 'combobox',
          options: options.length ? options : ['默认选项'],
          selectedIndex: el.selectedIndex >= 0 ? el.selectedIndex : 0,
          color,
          fontSize,
        };
      }

      // Interactive LEAF buttons / links ONLY when they don't contain composite card layouts
      if ((tag === 'BUTTON' || tag === 'A') && onlyInlineChildren(el)) {
        if (isOccludedByDialog(x, y, w, h, insideDialog)) return null;
        const txt = (el.innerText || el.textContent || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 100);
        if (txt || el.children.length === 0) {
          return {
            ...base,
            kind: 'button',
            text: txt || '操作',
            color,
            fontSize,
            fontWeight,
            ...(textAlign ? { align: textAlign } : { align: 'center' }),
          };
        }
      }

      // Inline text leaf
      if (onlyInlineChildren(el)) {
        if (isOccludedByDialog(x, y, w, h, insideDialog)) return null;
        const txt = (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 320);
        if (txt) {
          const isPara = h > fontSize * 1.75 || txt.length > 28;
          return {
            ...base,
            kind: isPara ? 'paragraph' : 'label',
            text: txt,
            color,
            fontSize,
            fontWeight,
            ...(lineHeight ? { lineHeight } : {}),
            ...(textAlign ? { align: textAlign } : {}),
          };
        }
      }

      // Composite container (card / section / nav / table / dialog / clickable card button/link)
      const isDialog = tag === 'DIALOG';
      const children = [];
      for (const ch of el.children) {
        const childNode = await walk(ch, insideDialog || isDialog, nextClipRect);
        if (childNode) children.push(childNode);
      }

      if (!children.length && !fill && !borders.stroke && !hasShadow && !meta.interactionId && !meta.href) {
        return null;
      }

      return {
        ...base,
        kind: isDialog ? 'modal' : 'box',
        children,
      };
    };

    const rootTree = await walk(root);

    // Reposition fixed bottom chrome sequentially at the bottom of the full scrollable page
    let nextBottomY = maxBottom + 12;
    const shiftFixedBottom = (node) => {
      if (!node) return;
      if (node.fixedBottom && !node.meta?.stickyAction && node.y < nextBottomY) {
        const dy = nextBottomY - node.y;
        const shiftSubtree = (n) => {
          n.y += dy;
          if (Array.isArray(n.children)) n.children.forEach(shiftSubtree);
        };
        shiftSubtree(node);
        nextBottomY = node.y + node.h + 10;
        if (node.y + node.h > maxBottom) maxBottom = node.y + node.h;
        return;
      }
      if (Array.isArray(node.children)) {
        node.children.forEach((ch) => shiftFixedBottom(ch));
      }
    };
    shiftFixedBottom(rootTree);

    const bodyBg = toHex(getComputedStyle(root).backgroundColor) || toHex(getComputedStyle(document.body).backgroundColor) || '#F8FAFC';

    const countNodes = (node) => node ? 1 + (node.children || []).reduce((n, child) => n + countNodes(child), 0) : 0;
    return {
      missingRoot: false,
      demoShellCount,
      viewport: { width: vw, height: vh },
      canvas: { width: vw, height: Math.max(vh, Math.min(4800, Math.ceil(maxBottom + 16))) },
      background: bodyBg,
      nodeCount: countNodes(rootTree),
      root: rootTree,
    };
  }, { vw: viewport.width, vh: viewport.height });
}

function saveRasterDataUrls(node, rasterDir, assetCache) {
  if (!node) return;
  if (node.kind === 'image' && typeof node.dataUrl === 'string') {
    const m = node.dataUrl.match(/^data:image\/png;base64,(.+)$/i);
    if (m) {
      const buf = Buffer.from(m[1], 'base64');
      const sha = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 12);
      const prefix = node.isSvg ? 'svg' : 'img';
      const fileName = `${prefix}-${sha}.png`;
      const relPosix = `assets-raster/${fileName}`;
      if (!assetCache.has(relPosix)) {
        fs.mkdirSync(rasterDir, { recursive: true });
        fs.writeFileSync(path.join(rasterDir, fileName), buf);
        assetCache.add(relPosix);
      }
      node.rasterAsset = relPosix;
    }
    delete node.dataUrl;
  }
  if (Array.isArray(node.children)) {
    for (const ch of node.children) {
      saveRasterDataUrls(ch, rasterDir, assetCache);
    }
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const { iaRoutes, designTokens } = loadSpecs();
  const binding = currentBinding();
  const targetPages = getCumulativePages(iaRoutes, opts.slice);

  const browser = await launchChrome();
  let server;
  const assetCache = new Set();
  const irPages = [];
  let totalStates = 0;
  let totalNodes = 0;

  try {
    server = await startDistServer(distDir);
    for (const pageSpec of targetPages) {
      const vp = iaRoutes.viewports[pageSpec.end];
      const statesOut = [];

      for (const stateName of pageSpec.capture_states) {
        const context = await browser.newContext({ viewport: vp, deviceScaleFactor: 2 });
        const page = await context.newPage();
        try {
          const resolvedRoute = await prepareState(page, server.baseUrl, pageSpec, stateName);
          const extracted = await extractFullDomState(page, vp);
          if (extracted.missingRoot) {
            throw new Error(`Missing [data-capture-root] on ${pageSpec.page_id}__${stateName}`);
          }
          if (extracted.demoShellCount !== 0) {
            throw new Error(`Demo shell leaked on ${pageSpec.page_id}__${stateName}`);
          }
          saveRasterDataUrls(extracted.root, opts.rasterDir, assetCache);
          totalStates++;
          totalNodes += extracted.nodeCount;
          statesOut.push({
            state: stateName,
            route: resolvedRoute,
            screenshot: `screenshots/${pageSpec.end}/${pageSpec.page_id}__${stateName}.png`,
            canvas: extracted.canvas,
            background: extracted.background,
            node_count: extracted.nodeCount,
            root: extracted.root,
          });
        } finally {
          await context.close();
        }
      }

      irPages.push({
        page_id: pageSpec.page_id,
        end: pageSpec.end,
        module_id: pageSpec.module_id,
        slice: pageSpec.slice,
        route: pageSpec.route,
        title: pageSpec.title,
        viewport: vp,
        declared_interactions: pageSpec.interactions,
        states: statesOut,
      });
    }
  } finally {
    await browser.close();
    await server?.close();
  }

  if (JSON.stringify(binding) !== JSON.stringify(currentBinding())) {
    throw new Error('Build inputs changed during Chrome capture; rerun extraction.');
  }
  const rpIr = {
    schema_version: '1.0-rp-ir',
    target_axure_version: 9,
    target_os: 'windows',
    target_font: 'Microsoft YaHei',
    ...binding,
    capture_provenance: { method: 'chrome-dist' },
    slice: opts.slice,
    generated_at: new Date().toISOString(),
    design_tokens_summary: {
      colors: designTokens.colors || {},
      viewports: iaRoutes.viewports,
    },
    stats: {
      pages: irPages.length,
      states: totalStates,
      total_dom_nodes: totalNodes,
      raster_assets: assetCache.size,
      declared_interactions: targetPages.reduce((acc, p) => acc + p.interactions.length, 0),
    },
    pages: irPages,
  };

  fs.mkdirSync(path.dirname(opts.out), { recursive: true });
  fs.writeFileSync(opts.out, JSON.stringify(rpIr, null, 2), 'utf8');

  console.log(
    JSON.stringify({
      ok: true,
      out: path.relative(ROOT_DIR, opts.out),
      raster_dir: path.relative(ROOT_DIR, opts.rasterDir),
      ...binding,
      ...rpIr.stats,
    }),
  );
}

main().catch((err) => {
  console.error(JSON.stringify({ ok: false, error: String(err?.stack || err) }));
  process.exit(1);
});
