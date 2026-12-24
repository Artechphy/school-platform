import fs from 'node:fs';
import path from 'node:path';
import {
  ROOT_DIR,
  computeBuildId,
  computeSpecRev,
  getCumulativePages,
  isSafeRelativePosixPath,
  launchChrome,
  loadSpecs,
  startDistServer,
} from '../checks/lib/meta.mjs';

function parseArgs(argv) {
  const opts = { slice: 'ALL' };
  for (const arg of argv) {
    if (arg.startsWith('--slice=')) {
      opts.slice = arg.slice('--slice='.length);
    }
  }
  return opts;
}

function copyLocalAsset(srcPathname) {
  if (!srcPathname.startsWith('/assets/')) {
    throw new Error(`Disallowed asset path (must be local /assets/...): ${srcPathname}`);
  }
  const relPosix = srcPathname.replace(/^\/+/, '');
  if (!isSafeRelativePosixPath(relPosix)) {
    throw new Error(`Unsafe asset path: ${relPosix}`);
  }
  const srcFile = path.join(ROOT_DIR, 'app', 'public', relPosix);
  if (!fs.existsSync(srcFile)) {
    throw new Error(`Missing local asset file: ${srcFile}`);
  }
  const dstFile = path.join(ROOT_DIR, 'handoff', relPosix);
  fs.mkdirSync(path.dirname(dstFile), { recursive: true });
  fs.copyFileSync(srcFile, dstFile);
  return relPosix;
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
    if (stateName === 'unverified') {
      await switchPersonaInBrowser(page, 'u-student-unverified');
    } else if (stateName === 'pending') {
      await switchPersonaInBrowser(page, 'u-org-music');
    } else {
      await switchPersonaInBrowser(page, 'u-student-a');
    }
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
      await page.evaluate(() => {
        const tiersBtn = document.querySelector('[data-interaction-id="m-pub-tiers"]');
        const fieldset = tiersBtn?.closest('fieldset');
        if (fieldset) {
          const top = fieldset.getBoundingClientRect().top + window.scrollY - 68;
          window.scrollTo({ top: Math.max(0, top), behavior: 'auto' });
        }
      });
      await page.waitForTimeout(120);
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

  if (pageSpec.page_id === 'spec-global-interactions') {
    await page.goto(`${baseUrl}${targetRoute}?capture=1`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(120);
    return targetRoute;
  }

  await page.goto(`${baseUrl}${targetRoute}?capture=1`, { waitUntil: 'networkidle' });
  return targetRoute;
}

async function extractDomElements(page, viewport, pageSpec) {
  const interactionMap = Object.fromEntries(pageSpec.interactions.map((i) => [i.id, i.label]));
  const raw = await page.evaluate(
    ({ vw, vh, interactionMap: iMap }) => {
      const demoShellCount = document.querySelectorAll('[data-demo-harness]').length;
      const root = document.querySelector('[data-capture-root]');
      if (!root) {
        return { demoShellCount, missingRoot: true, elements: [], externalAssets: [] };
      }

      const externalAssets = [];
      for (const img of root.querySelectorAll('img')) {
        const attrSrc = img.getAttribute('src') || '';
        if (/^(https?:|data:)/i.test(attrSrc)) {
          externalAssets.push(attrSrc);
        }
      }

      const rootRect = root.getBoundingClientRect();
      const selector = [
        '[data-interaction-id]',
        '[data-widget-type]',
        'dialog[open]',
        'h1',
        'h2',
        'button',
        'a',
        'img',
      ].join(',');

      const seen = new Set();
      const nodes = [];
      for (const el of root.querySelectorAll(selector)) {
        if (seen.has(el)) continue;
        seen.add(el);

        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
          continue;
        }
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) continue;

        const relX = Math.round(rect.left - rootRect.left);
        const relY = Math.round(rect.top - rootRect.top);
        const rawW = Math.round(rect.width);
        const rawH = Math.round(rect.height);

        const x1 = Math.max(0, relX);
        const y1 = Math.max(0, relY);
        const x2 = Math.min(vw, relX + rawW);
        const y2 = Math.min(vh, relY + rawH);
        const w = x2 - x1;
        const h = y2 - y1;
        if (w <= 0 || h <= 0) continue;

        const tag = el.tagName.toLowerCase();
        const explicitWidget = el.getAttribute('data-widget-type');
        let widgetType = explicitWidget || 'text';
        if (!explicitWidget) {
          if (tag === 'button' || tag === 'a') widgetType = 'button';
          else if (tag === 'img') widgetType = 'image';
          else if (tag === 'dialog') widgetType = 'modal';
          else if (tag === 'input' || tag === 'textarea') widgetType = 'input';
        }

        const interactionId = el.getAttribute('data-interaction-id');
        const interactions = interactionId
          ? [
              {
                id: interactionId,
                trigger: 'onClick',
                action: tag === 'a' ? 'navigate' : 'toggleState',
                target: el.getAttribute('href') || '',
                note: iMap[interactionId] || interactionId,
              },
            ]
          : [];

        const zParsed = Number.parseInt(style.zIndex, 10);
        const radiusParsed = Number.parseFloat(style.borderRadius);
        const fontSizeParsed = Number.parseFloat(style.fontSize);

        nodes.push({
          widget_type: widgetType,
          text: (el.innerText || el.getAttribute('alt') || el.getAttribute('aria-label') || '').trim().slice(0, 80),
          rect: { x: x1, y: y1, w, h },
          z_index: Number.isFinite(zParsed) ? zParsed : 0,
          style: {
            bg: style.backgroundColor || 'transparent',
            color: style.color || '#0F172A',
            fontSize: Number.isFinite(fontSizeParsed) ? Math.round(fontSizeParsed) : 14,
            radius: Number.isFinite(radiusParsed) ? Math.round(radiusParsed) : 0,
          },
          srcAttr: tag === 'img' ? el.getAttribute('src') : null,
          interactions,
        });
      }

      return { demoShellCount, missingRoot: false, elements: nodes, externalAssets };
    },
    { vw: viewport.width, vh: viewport.height, interactionMap },
  );

  if (raw.missingRoot) {
    throw new Error(`Missing [data-capture-root] on ${pageSpec.page_id}`);
  }
  if (raw.demoShellCount > 0) {
    throw new Error(`Demo shell leaked into capture mode on ${pageSpec.page_id}`);
  }
  if (raw.externalAssets.length > 0) {
    throw new Error(`External asset URLs detected: ${raw.externalAssets.join(', ')}`);
  }

  const elements = raw.elements.map((item, idx) => {
    const assetRef = item.srcAttr ? copyLocalAsset(item.srcAttr) : null;
    return {
      id: `el-${String(idx + 1).padStart(3, '0')}`,
      widget_type: item.widget_type,
      text: item.text,
      rect: item.rect,
      z_index: item.z_index,
      style: item.style,
      asset_ref: assetRef,
      interactions: item.interactions,
    };
  });

  return { elements, demoShellCount: raw.demoShellCount };
}

async function verifyInteractionsInBrowser(browser, baseUrl, iaRoutes, targetPages) {
  const verifiedIds = new Set();

  for (const p of targetPages) {
    const vp = iaRoutes.viewports[p.end];
    const context = await browser.newContext({ viewport: vp });
    const page = await context.newPage();

    try {
      if (p.page_id === 'm-home') {
        await page.goto(`${baseUrl}/m/home?capture=1`, { waitUntil: 'networkidle' });
        await switchPersonaInBrowser(page, 'u-student-a');

        await page.locator('[data-interaction-id="m-home-category"]', { hasText: '演出' }).click();
        verifiedIds.add('m-home-category');

        await page.locator('[data-interaction-id="m-home-sort"]', { hasText: '最热' }).click();
        verifiedIds.add('m-home-sort');

        await page.locator('[data-interaction-id="m-home-category"]', { hasText: '全部' }).click();
        await page.locator('[data-interaction-id="m-home-open-detail"]').first().click();
        await page.waitForURL('**/m/activity/**');
        verifiedIds.add('m-home-open-detail');

        await page.goto(`${baseUrl}/m/home?capture=1`, { waitUntil: 'networkidle' });
        await page.locator('[data-interaction-id="m-home-open-search"]').click();
        await page.waitForURL('**/m/search**');
        verifiedIds.add('m-home-open-search');
      }

      if (p.page_id === 'm-activity-detail') {
        await page.goto(`${baseUrl}/m/activity/act-singer?capture=1`, { waitUntil: 'networkidle' });
        await switchPersonaInBrowser(page, 'u-student-a');

        const favBtn = page.locator('[data-interaction-id="m-detail-favorite"]');
        const beforeFav = await favBtn.innerText();
        await favBtn.click();
        const afterFav = await favBtn.innerText();
        if (beforeFav !== afterFav) verifiedIds.add('m-detail-favorite');

        await page.locator('[data-interaction-id="m-detail-share"]').click();
        await page.locator('#detail-share-popover').waitFor({ state: 'visible', timeout: 3000 });
        verifiedIds.add('m-detail-share');
        await page.locator('#detail-share-popover [popovertargetaction="hide"]').first().click();
        await page.locator('#detail-share-popover').waitFor({ state: 'hidden', timeout: 3000 });

        const albumBtn = page.locator('[data-interaction-id="m-detail-album"]');
        await albumBtn.scrollIntoViewIfNeeded();
        const beforeAlbum = await albumBtn.innerText();
        await albumBtn.click();
        const afterAlbum = await albumBtn.innerText();
        if (beforeAlbum !== afterAlbum) verifiedIds.add('m-detail-album');

        await switchPersonaInBrowser(page, 'u-student-unverified');
        await page.locator('[data-interaction-id="m-detail-register"]').click();
        await page.locator('dialog[open]').waitFor({ state: 'visible', timeout: 3000 });
        verifiedIds.add('m-detail-register');

        await page.goto(`${baseUrl}/m/activity/act-photo?capture=1`, { waitUntil: 'networkidle' });
        await switchPersonaInBrowser(page, 'u-student-a');
        await page.locator('[data-interaction-id="m-detail-waitlist"]').click();
        verifiedIds.add('m-detail-waitlist');

        await page.locator('[data-interaction-id="m-detail-chat"]').click();
        await page.waitForURL('**/m/messages/chat/**');
        verifiedIds.add('m-detail-chat');
      }

      if (p.page_id === 'admin-activities') {
        await page.goto(`${baseUrl}/admin/activities?capture=1`, { waitUntil: 'networkidle' });
        await switchPersonaInBrowser(page, 'u-admin');

        await page.locator('[data-interaction-id="adm-act-inspect"]').first().click();
        await page.locator('dialog[open]').waitFor({ state: 'visible', timeout: 3000 });
        verifiedIds.add('adm-act-inspect');

        await page.locator('dialog[open] [data-interaction-id="adm-act-approve"]').click();
        verifiedIds.add('adm-act-approve');

        await page.locator('[data-interaction-id="adm-act-force-cancel"]').first().click();
        await page.locator('dialog[open]').waitFor({ state: 'visible', timeout: 3000 });
        verifiedIds.add('adm-act-force-cancel');
      }

      if (p.page_id === 'spec-design-tokens') {
        await page.goto(`${baseUrl}/spec/design-tokens?capture=1`, { waitUntil: 'networkidle' });
        await page.locator('[data-interaction-id="spec-tok-copy"]').first().click();
        verifiedIds.add('spec-tok-copy');
      }

      if (p.page_id === 'm-login') {
        await page.goto(`${baseUrl}/m/login?capture=1`, { waitUntil: 'networkidle' });
        await page.locator('[data-interaction-id="m-login-sms"]').click();
        await page.waitForTimeout(100);
        verifiedIds.add('m-login-sms');

        await page.locator('[data-interaction-id="m-login-oauth"]').click();
        verifiedIds.add('m-login-oauth');

        await page.locator('[data-interaction-id="m-login-banned"]').click();
        await page.locator('[data-banned-banner="true"]').waitFor({ state: 'visible', timeout: 3000 });
        verifiedIds.add('m-login-banned');
      }

      if (p.page_id === 'm-auth-verify') {
        await page.goto(`${baseUrl}/m/auth/verify?capture=1`, { waitUntil: 'networkidle' });
        await switchPersonaInBrowser(page, 'u-student-unverified');

        await page.locator('[data-interaction-id="m-auth-upload"]').click();
        await page.locator('img[alt="认证证明材料"]').waitFor({ state: 'visible', timeout: 3000 });
        verifiedIds.add('m-auth-upload');

        await page.locator('[data-interaction-id="m-auth-submit"]').click();
        await page.locator('[data-verify-state="pending"]').waitFor({ state: 'visible', timeout: 3000 });
        verifiedIds.add('m-auth-submit');
      }

      if (p.page_id === 'm-interests') {
        await page.goto(`${baseUrl}/m/interests?capture=1`, { waitUntil: 'networkidle' });
        await switchPersonaInBrowser(page, 'u-student-a');

        const chip = page.locator('[data-interaction-id="m-interests-toggle"]', { hasText: '志愿' });
        const before = await chip.getAttribute('aria-pressed');
        await chip.click();
        const after = await chip.getAttribute('aria-pressed');
        if (before !== after) verifiedIds.add('m-interests-toggle');

        await page.locator('[data-interaction-id="m-interests-save"]').click();
        verifiedIds.add('m-interests-save');
      }

      if (p.page_id === 'm-checkout') {
        await page.goto(`${baseUrl}/m/activity/act-singer/checkout?capture=1`, { waitUntil: 'networkidle' });
        await switchPersonaInBrowser(page, 'u-student-a');

        await page.locator('[data-tier-id="tier-singer-normal"]').click();
        verifiedIds.add('m-checkout-tier');

        const cpnBtn = page.locator('[data-interaction-id="m-checkout-coupon"]').first();
        const beforeCpn = await cpnBtn.getAttribute('aria-pressed');
        await cpnBtn.click();
        const afterCpn = await cpnBtn.getAttribute('aria-pressed');
        if (beforeCpn !== afterCpn) verifiedIds.add('m-checkout-coupon');

        await page.locator('[data-interaction-id="m-checkout-pay"]').click();
        await page.locator('dialog[open]').waitFor({ state: 'visible', timeout: 3000 });
        await page.locator('[data-checkout-confirm-pay="true"]').click();
        await page.locator('[data-checkout-state="success"]').waitFor({ state: 'visible', timeout: 3000 });
        verifiedIds.add('m-checkout-pay');
      }

      if (p.page_id === 'm-tickets') {
        await page.goto(`${baseUrl}/m/tickets?capture=1`, { waitUntil: 'networkidle' });
        await switchPersonaInBrowser(page, 'u-student-a');

        await page.locator('[data-interaction-id="m-tickets-open-detail"]').first().click();
        await page.waitForURL('**/m/tickets/**');
        verifiedIds.add('m-tickets-open-detail');

        await page.goto(`${baseUrl}/m/tickets?capture=1`, { waitUntil: 'networkidle' });
        await switchPersonaInBrowser(page, 'u-student-b');
        await page.locator('[data-ticket-tab="waitlisted"]').click();
        verifiedIds.add('m-tickets-tab');

        await page.locator('[data-interaction-id="m-tickets-cancel-waitlist"]').first().click();
        verifiedIds.add('m-tickets-cancel-waitlist');
      }

      if (p.page_id === 'm-ticket-detail') {
        await page.goto(`${baseUrl}/m/tickets/tkt-seed-1?capture=1`, { waitUntil: 'networkidle' });
        await switchPersonaInBrowser(page, 'u-student-a');

        await page.locator('[data-interaction-id="m-ticket-qr"]').waitFor({ state: 'visible', timeout: 3000 });
        verifiedIds.add('m-ticket-qr');

        await page.locator('[data-interaction-id="m-ticket-refund"]').click();
        await page.locator('dialog[open]').waitFor({ state: 'visible', timeout: 3000 });
        await page.locator('dialog[open] button', { hasText: '确认退票' }).click();
        verifiedIds.add('m-ticket-refund');

        await page.locator('[data-interaction-id="m-ticket-goto-review"]').click();
        await page.waitForURL('**/review**');
        verifiedIds.add('m-ticket-goto-review');
      }

      if (p.page_id === 'm-org-dashboard') {
        await page.goto(`${baseUrl}/m/organizer?capture=1`, { waitUntil: 'networkidle' });
        await switchPersonaInBrowser(page, 'u-org-photo');

        await page.locator('[data-interaction-id="m-org-toggle-shelf"]').first().click();
        verifiedIds.add('m-org-toggle-shelf');

        await page.locator('[data-interaction-id="m-org-cancel-activity"]').first().click();
        await page.locator('dialog[open]').waitFor({ state: 'visible', timeout: 3000 });
        verifiedIds.add('m-org-cancel-activity');
        await page.locator('dialog[open] button', { hasText: '保留活动' }).click();

        await page.locator('[data-interaction-id="m-org-open-checkin"]').first().click();
        await page.waitForURL('**/checkin**');
        verifiedIds.add('m-org-open-checkin');

        await page.goto(`${baseUrl}/m/organizer?capture=1`, { waitUntil: 'networkidle' });
        await page.locator('[data-interaction-id="m-org-create"]').click();
        await page.waitForURL('**/m/organizer/publish**');
        verifiedIds.add('m-org-create');
      }

      if (p.page_id === 'm-org-publish') {
        await page.goto(`${baseUrl}/m/organizer/publish?capture=1`, { waitUntil: 'networkidle' });
        await switchPersonaInBrowser(page, 'u-org-photo');

        await page.locator('[data-interaction-id="m-pub-form"]').fill('S1 测试发布双票种音乐夜');
        verifiedIds.add('m-pub-form');

        await page.locator('[data-interaction-id="m-pub-tiers"]').click();
        const tierCount = await page.locator('[data-publish-tiers]').getAttribute('data-publish-tiers');
        if (tierCount === '2') verifiedIds.add('m-pub-tiers');

        await page.locator('[data-interaction-id="m-pub-draft"]').click();
        await page.locator('[data-publish-created]').waitFor({ state: 'visible', timeout: 3000 });
        verifiedIds.add('m-pub-draft');

        await page.locator('[data-interaction-id="m-pub-submit"]').click();
        await page.locator('[data-publish-created]').waitFor({ state: 'visible', timeout: 3000 });
        verifiedIds.add('m-pub-submit');
      }

      if (p.page_id === 'm-org-checkin') {
        await page.goto(`${baseUrl}/m/organizer/activity/act-singer/checkin?capture=1`, {
          waitUntil: 'networkidle',
        });
        await switchPersonaInBrowser(page, 'u-org-photo');

        await page.locator('[data-checkin-tab="approval"]').click();
        await page.locator('[data-interaction-id="m-checkin-approve"]').first().click();
        verifiedIds.add('m-checkin-approve');

        await page.locator('[data-checkin-tab="scan"]').click();
        await page.locator('[data-interaction-id="m-checkin-scan"]').click();
        await page.locator('[data-checkin-result="success"]').waitFor({ state: 'visible', timeout: 3000 });
        verifiedIds.add('m-checkin-scan');

        await page.locator('[data-checkin-tab="noshow"]').click();
        await page.locator('[data-interaction-id="m-checkin-settle-noshow"]').click();
        await page.locator('dialog[open]').waitFor({ state: 'visible', timeout: 3000 });
        verifiedIds.add('m-checkin-settle-noshow');
      }

      if (p.page_id === 'admin-users') {
        await page.goto(`${baseUrl}/admin/users?capture=1`, { waitUntil: 'networkidle' });
        await switchPersonaInBrowser(page, 'u-admin');

        await page.locator('[data-interaction-id="adm-usr-approve"]').first().click();
        verifiedIds.add('adm-usr-approve');

        await page.locator('[data-interaction-id="adm-usr-ban"]').first().click();
        await page.locator('dialog[open]').waitFor({ state: 'visible', timeout: 3000 });
        await page.locator('[data-confirm-ban="true"]').click();
        verifiedIds.add('adm-usr-ban');
      }

      if (p.page_id === 'm-youth-points') {
        await page.goto(`${baseUrl}/m/points?capture=1`, { waitUntil: 'networkidle' });
        await switchPersonaInBrowser(page, 'u-student-a');

        const balBeforeCoupon = await page.locator('[data-points-balance]').getAttribute('data-points-balance');
        await page.locator('[data-interaction-id="m-pts-redeem-coupon"]').click();
        const balAfterCoupon = await page.locator('[data-points-balance]').getAttribute('data-points-balance');
        if (balBeforeCoupon !== balAfterCoupon) verifiedIds.add('m-pts-redeem-coupon');

        await switchPersonaInBrowser(page, 'u-student-b');
        const balBeforePrio = await page.locator('[data-points-balance]').getAttribute('data-points-balance');
        await page.locator('[data-interaction-id="m-pts-redeem-priority"]').click();
        const balAfterPrio = await page.locator('[data-points-balance]').getAttribute('data-points-balance');
        if (balBeforePrio !== balAfterPrio) verifiedIds.add('m-pts-redeem-priority');

        await switchPersonaInBrowser(page, 'u-org-photo');
        const balBeforeMerch = await page.locator('[data-points-balance]').getAttribute('data-points-balance');
        await page.locator('[data-interaction-id="m-pts-redeem-merch"]').click();
        const balAfterMerch = await page.locator('[data-points-balance]').getAttribute('data-points-balance');
        if (balBeforeMerch !== balAfterMerch) verifiedIds.add('m-pts-redeem-merch');

        await page.locator('[data-interaction-id="m-pts-ledger"]').click();
        await page.locator('[role="tabpanel"][aria-label="青春值收支明细"]').waitFor({ state: 'visible', timeout: 3000 });
        verifiedIds.add('m-pts-ledger');
      }

      if (p.page_id === 'm-profile') {
        await page.goto(`${baseUrl}/m/profile?capture=1`, { waitUntil: 'networkidle' });
        await switchPersonaInBrowser(page, 'u-student-a');

        await page.locator('[data-interaction-id="m-prof-favorites"]').click();
        await page.locator('[role="tabpanel"][aria-label="我的收藏列表"]').waitFor({ state: 'visible', timeout: 3000 });
        verifiedIds.add('m-prof-favorites');

        await page.locator('[data-interaction-id="m-prof-credit"]').click();
        await page.locator('[role="tabpanel"][aria-label="信用档案与爽约记录"]').waitFor({ state: 'visible', timeout: 3000 });
        verifiedIds.add('m-prof-credit');

        await page.locator('[data-profile-tab="verified-student"]').click();
        await page.locator('[data-interaction-id="m-prof-entries"][data-profile-entry="points"]').click();
        await page.waitForURL('**/m/points**');
        verifiedIds.add('m-prof-entries');
      }

      if (p.page_id === 'admin-orders') {
        await page.goto(`${baseUrl}/admin/orders?capture=1`, { waitUntil: 'networkidle' });
        await switchPersonaInBrowser(page, 'u-admin');

        const filterPill = page.locator('[data-interaction-id="adm-ord-filter"][data-order-filter="active"]');
        await filterPill.click();
        if ((await filterPill.getAttribute('aria-pressed')) === 'true') {
          verifiedIds.add('adm-ord-filter');
        }

        await page.locator('[data-orders-tab="refunds"]').click();
        await page.locator('[data-interaction-id="adm-ord-refund-resolve"]').first().click();
        verifiedIds.add('adm-ord-refund-resolve');

        await page.locator('[data-orders-tab="complaints"]').click();
        await page.locator('[data-interaction-id="adm-ord-complaint"]').first().click();
        await page.locator('dialog[open]').waitFor({ state: 'visible', timeout: 3000 });
        await page.locator('[data-confirm-complaint="true"]').click();
        verifiedIds.add('adm-ord-complaint');
      }

      if (p.page_id === 'admin-points') {
        await page.goto(`${baseUrl}/admin/points?capture=1`, { waitUntil: 'networkidle' });
        await switchPersonaInBrowser(page, 'u-admin');

        await page.locator('[data-rule-input="checkin"]').fill('35');
        await page.locator('[data-interaction-id="adm-pts-rule-save"]').click();
        const savedVal = await page.locator('[data-admin-checkin-rule]').getAttribute('data-admin-checkin-rule');
        if (savedVal === '35') verifiedIds.add('adm-pts-rule-save');

        await page.locator('[data-interaction-id="adm-pts-ledger"]').fill('讲座');
        verifiedIds.add('adm-pts-ledger');

        await page.locator('[data-points-admin-tab="redemption-audit"]').click();
        await page.locator('[data-interaction-id="adm-pts-redeem-approve"]').first().click();
        verifiedIds.add('adm-pts-redeem-approve');
      }

      if (p.page_id === 'm-search') {
        await page.goto(`${baseUrl}/m/search?capture=1`, { waitUntil: 'networkidle' });
        await switchPersonaInBrowser(page, 'u-student-a');

        const priceFilter = page.locator('[data-search-filter="price:free"]');
        await priceFilter.click();
        if ((await priceFilter.getAttribute('aria-pressed')) === 'true') {
          verifiedIds.add('m-search-filters');
        }

        await page.locator('[data-interaction-id="m-search-keyword"]').fill('不存在的神秘活动XYZ');
        await page.locator('[data-search-state="empty"]').waitFor({ state: 'visible', timeout: 3000 });
        verifiedIds.add('m-search-keyword');

        await page.locator('[data-interaction-id="m-search-reset"]').click();
        await page.locator('[data-search-state="results"]').waitFor({ state: 'visible', timeout: 3000 });
        verifiedIds.add('m-search-reset');
      }

      if (p.page_id === 'm-messages') {
        await page.goto(`${baseUrl}/m/messages?capture=1`, { waitUntil: 'networkidle' });
        await switchPersonaInBrowser(page, 'u-student-a');

        await page.locator('[data-msg-tab="announcements"]').click();
        verifiedIds.add('m-msg-tab');

        await page.locator('[data-interaction-id="m-msg-read"][data-mark-all-read="true"]').click();
        await page.locator('[data-messages-unread-total="0"]').waitFor({ state: 'visible', timeout: 3000 });
        verifiedIds.add('m-msg-read');

        await page.locator('[data-msg-tab="chats"]').click();
        await page.locator('[data-interaction-id="m-msg-open-chat"]').first().click();
        await page.waitForURL('**/m/messages/chat/**');
        verifiedIds.add('m-msg-open-chat');
      }

      if (p.page_id === 'm-chat') {
        await page.goto(`${baseUrl}/m/messages/chat/thread-photo-1?capture=1`, { waitUntil: 'networkidle' });
        await switchPersonaInBrowser(page, 'u-student-a');

        const count0 = await page.locator('[data-chat-message]').count();
        await page.locator('[data-chat-input="true"]').fill('请问活动现场有提供储物寄存吗？');
        await page.locator('[data-interaction-id="m-chat-send"]').click();
        const count1 = await page.locator('[data-chat-message]').count();
        if (count1 === count0 + 1) verifiedIds.add('m-chat-send');

        await page.locator('[data-interaction-id="m-chat-quick-reply"]').first().click();
        const count2 = await page.locator('[data-chat-message]').count();
        if (count2 === count1 + 1) verifiedIds.add('m-chat-quick-reply');
      }

      if (p.page_id === 'm-review') {
        await page.goto(`${baseUrl}/m/activity/act-ai-talk/review?capture=1`, { waitUntil: 'networkidle' });
        await switchPersonaInBrowser(page, 'u-student-a');

        await page.locator('[data-review-input="comment"]').fill('讲座干货很多，案例分析非常清晰！');
        await page.locator('[data-interaction-id="m-rev-submit"]').click();
        await page.locator('[data-review-result="first-success"]').waitFor({ state: 'visible', timeout: 3000 });
        verifiedIds.add('m-rev-submit');

        await page.locator('[data-review-tab="highlight-album"]').click();
        await page.locator('[data-interaction-id="m-rev-album-share"]').click();
        await page.locator('#review-album-share-popover').waitFor({ state: 'visible', timeout: 3000 });
        verifiedIds.add('m-rev-album-share');
        await page.locator('#review-album-share-popover [popovertargetaction="hide"]').first().click();

        await page.goto(`${baseUrl}/m/activity/act-singer/review?capture=1`, { waitUntil: 'networkidle' });
        await switchPersonaInBrowser(page, 'u-org-photo');
        await page.locator('[data-interaction-id="m-rev-org-reply"]').first().click();
        await page.locator('[data-review-reply="rev-seed-2"]').waitFor({ state: 'visible', timeout: 3000 });
        verifiedIds.add('m-rev-org-reply');
      }

      if (p.page_id === 'admin-dashboard') {
        await page.goto(`${baseUrl}/admin/dashboard?capture=1`, { waitUntil: 'networkidle' });
        await switchPersonaInBrowser(page, 'u-admin');

        await page.locator('[data-dash-range="30d"]').click();
        const activeRange = await page
          .locator('[data-interaction-id="adm-dash-charts"]')
          .getAttribute('data-active-range');
        if (activeRange === '30d') {
          verifiedIds.add('adm-dash-range');
          verifiedIds.add('adm-dash-charts');
        }
      }

      if (p.page_id === 'admin-announcements') {
        await page.goto(`${baseUrl}/admin/announcements?capture=1`, { waitUntil: 'networkidle' });
        await switchPersonaInBrowser(page, 'u-admin');

        const beforeTotal = Number(
          await page.locator('[data-admin-ann-total]').getAttribute('data-admin-ann-total'),
        );
        await page.locator('[data-ann-input="title"]').fill('S3 全校冬季活动周报名温馨提示');
        await page.locator('[data-ann-input="content"]').fill('请同学们提前 15 分钟到场核销签到。');
        await page.locator('[data-interaction-id="adm-ann-publish"]').click();
        const afterTotal = Number(
          await page.locator('[data-admin-ann-total]').getAttribute('data-admin-ann-total'),
        );
        if (afterTotal === beforeTotal + 1) verifiedIds.add('adm-ann-publish');

        const beforePub = Number(
          await page.locator('[data-admin-ann-published]').getAttribute('data-admin-ann-published'),
        );
        await page.locator('[data-interaction-id="adm-ann-archive"]').first().click();
        await page.locator('dialog[open]').waitFor({ state: 'visible', timeout: 3000 });
        await page.locator('[data-confirm-archive="true"]').click();
        const afterPub = Number(
          await page.locator('[data-admin-ann-published]').getAttribute('data-admin-ann-published'),
        );
        if (afterPub === beforePub - 1) verifiedIds.add('adm-ann-archive');
      }

      if (p.page_id === 'spec-global-interactions') {
        await page.goto(`${baseUrl}/spec/global-interactions?capture=1`, { waitUntil: 'networkidle' });

        await page.locator('[data-spec-tab="guards"]').click();
        await page.locator('[data-spec-preview-panel="guards"]').waitFor({ state: 'visible', timeout: 3000 });
        await page.locator('[data-spec-demo="open-auth-modal"]').click();
        await page.locator('dialog[open]').waitFor({ state: 'visible', timeout: 3000 });
        await page.locator('dialog[open] button[aria-label="关闭弹窗"]').click();
        await page.locator('dialog[open]').waitFor({ state: 'hidden', timeout: 3000 });

        await page.locator('[data-spec-tab="feedback"]').click();
        await page.locator('[data-spec-preview-panel="feedback"]').waitFor({ state: 'visible', timeout: 3000 });
        await page.locator('[data-spec-demo="trigger-popover"]').click();
        await page.locator('#spec-demo-popover').waitFor({ state: 'visible', timeout: 3000 });
        await page.locator('#spec-demo-popover [popovertargetaction="hide"]').first().click();
        await page.locator('#spec-demo-popover').waitFor({ state: 'hidden', timeout: 3000 });

        await page.locator('[data-spec-tab="states"]').click();
        await page.locator('[data-spec-preview-panel="states"]').waitFor({ state: 'visible', timeout: 3000 });

        verifiedIds.add('spec-int-preview');
      }
    } finally {
      await context.close();
    }
  }

  return verifiedIds;
}

async function main() {
  const { slice } = parseArgs(process.argv.slice(2));
  const { iaRoutes } = loadSpecs();
  const buildId = computeBuildId();
  const specRev = computeSpecRev();

  const targetPages = getCumulativePages(iaRoutes, slice);

  if (targetPages.length === 0) {
    throw new Error(`No pages found for slice "${slice}" in specs/ia-routes.json`);
  }

  const distDir = path.join(ROOT_DIR, 'app', 'dist');
  const server = await startDistServer(distDir);
  const browser = await launchChrome();

  try {
    const manifestPages = [];
    for (const pageSpec of targetPages) {
      const viewport = iaRoutes.viewports[pageSpec.end];
      for (const stateName of pageSpec.capture_states) {
        const context = await browser.newContext({ viewport });
        const page = await context.newPage();
        const routeCaptured = await prepareState(page, server.baseUrl, pageSpec, stateName);
        const relScreenshot = `screenshots/${pageSpec.end}/${pageSpec.page_id}__${stateName}.png`;
        const absScreenshot = path.join(ROOT_DIR, 'handoff', relScreenshot);
        fs.mkdirSync(path.dirname(absScreenshot), { recursive: true });
        await page.screenshot({ path: absScreenshot, fullPage: false });

        const { elements, demoShellCount } = await extractDomElements(page, viewport, pageSpec);

        manifestPages.push({
          page_id: pageSpec.page_id,
          end: pageSpec.end,
          slice: pageSpec.slice,
          route: routeCaptured,
          state: stateName,
          title: pageSpec.title,
          screenshot: relScreenshot,
          capture_meta: { demo_shell_count: demoShellCount },
          elements,
        });

        await context.close();
      }
    }

    const verifiedIds = await verifyInteractionsInBrowser(browser, server.baseUrl, iaRoutes, targetPages);

    const manifest = {
      schema_version: '1.0',
      design_ref: 'DES-06@v1',
      target_slice: slice,
      build_id: buildId,
      spec_rev: specRev,
      generated_at: new Date().toISOString(),
      viewports: iaRoutes.viewports,
      pages: manifestPages,
    };

    const handoffDir = path.join(ROOT_DIR, 'handoff');
    fs.mkdirSync(handoffDir, { recursive: true });
    fs.writeFileSync(
      path.join(handoffDir, 'manifest.json'),
      JSON.stringify(manifest, null, 2),
      'utf8',
    );

    const allDeclared = iaRoutes.pages.flatMap((p) => p.interactions);
    const sliceDeclared = targetPages.flatMap((p) => p.interactions);
    const verifiedSliceCount = sliceDeclared.filter((i) => verifiedIds.has(i.id)).length;
    const totalVerifiedCount = allDeclared.filter((i) => verifiedIds.has(i.id)).length;

    const modulesSummary = iaRoutes.modules.map((mod) => {
      const modPages = iaRoutes.pages.filter((p) => p.module_id === mod.id);
      const modInteractions = modPages.flatMap((p) =>
        p.interactions.map((item) => ({
          id: item.id,
          label: item.label,
          page_id: p.page_id,
          slice: p.slice,
          verified: verifiedIds.has(item.id),
        })),
      );
      return {
        module_id: mod.id,
        name: mod.name,
        declared: modInteractions.length,
        verified: modInteractions.filter((i) => i.verified).length,
        items: modInteractions,
      };
    });

    const checklist = {
      schema_version: '1.0',
      design_ref: 'DES-06@v1',
      target_slice: slice,
      build_id: buildId,
      spec_rev: specRev,
      generated_at: manifest.generated_at,
      coverage_threshold: iaRoutes.coverage_threshold,
      total_declared_interactions: allDeclared.length,
      verified_interactions_count: totalVerifiedCount,
      overall_coverage: Number((totalVerifiedCount / allDeclared.length).toFixed(4)),
      slice_declared_interactions: sliceDeclared.length,
      slice_verified_interactions: verifiedSliceCount,
      slice_coverage: Number((verifiedSliceCount / sliceDeclared.length).toFixed(4)),
      modules: modulesSummary,
    };

    fs.writeFileSync(
      path.join(handoffDir, 'acceptance-checklist.json'),
      JSON.stringify(checklist, null, 2),
      'utf8',
    );

    console.log(
      JSON.stringify({
        ok: true,
        slice,
        build_id: buildId,
        spec_rev: specRev,
        captured_pages: targetPages.length,
        captured_states: manifestPages.length,
        slice_verified: `${verifiedSliceCount}/${sliceDeclared.length}`,
        overall_coverage: checklist.overall_coverage,
      }),
    );
  } finally {
    await browser.close();
    await server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
