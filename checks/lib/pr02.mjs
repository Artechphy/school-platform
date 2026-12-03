import fs from 'node:fs';
import path from 'node:path';
import { ROOT_DIR, launchChrome, loadSpecs, startDistServer } from './meta.mjs';

async function readStore(page) {
  return page.evaluate(() => {
    const raw = window.localStorage.getItem('xiaoju-platform-store-v1');
    return raw ? JSON.parse(raw).state : null;
  });
}

async function setPersona(page, userId) {
  await page.evaluate((uid) => {
    const key = 'xiaoju-platform-store-v1';
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : { state: {}, version: 0 };
    parsed.state = { ...(parsed.state || {}), currentUserId: uid };
    window.localStorage.setItem(key, JSON.stringify(parsed));
  }, userId);
  await page.reload({ waitUntil: 'networkidle' });
}

export async function runPr02(rev, caseName, buildId) {
  const distDir = path.join(ROOT_DIR, 'app', 'dist');
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    return {
      rule: 'PR-02',
      rev,
      build: buildId,
      entry: 'app/dist',
      case: caseName,
      exit: 3,
      observed: { error: 'missing_dist_build' },
      evidence: distDir,
    };
  }

  const { flows, iaRoutes } = loadSpecs();
  const server = await startDistServer(distDir);
  let browser;
  const severeIssues = [];
  const minorIssues = [];
  const checks = {};

  try {
    browser = await launchChrome();
    const context = await browser.newContext({ viewport: iaRoutes.viewports.mobile });
    const page = await context.newPage();

    // 1. Seed invariants check
    await page.goto(`${server.baseUrl}/m/home?capture=1`, { waitUntil: 'networkidle' });
    await page.locator('[data-interaction-id="m-home-category"]').first().click();
    await setPersona(page, 'u-student-a');

    const seedState = await readStore(page);
    if (!seedState) {
      throw new Error('Failed to hydrate localStorage store');
    }

    const allowedActStates = new Set(flows.activity_lifecycle.states);
    const allowedTktStates = new Set(flows.ticket_lifecycle.states);
    const occupying = new Set(flows.ticket_lifecycle.quota_occupying_states);

    for (const act of seedState.activities) {
      if (!allowedActStates.has(act.status)) {
        severeIssues.push(`illegal_activity_state:${act.id}=${act.status}`);
      }
      for (const tier of act.tiers) {
        const used = seedState.tickets.filter(
          (t) => t.activityId === act.id && t.tierId === tier.id && occupying.has(t.status),
        ).length;
        if (used > tier.quota) {
          severeIssues.push(`seed_oversold:${act.id}/${tier.id}=${used}>${tier.quota}`);
        }
      }
    }
    for (const tkt of seedState.tickets) {
      if (!allowedTktStates.has(tkt.status)) {
        severeIssues.push(`illegal_ticket_state:${tkt.id}=${tkt.status}`);
      }
    }
    checks.seed_invariants_ok = severeIssues.length === 0;

    // 2. Per-user limit check: u-student-a already holds 1/1 tier-singer-early on act-singer
    await page.goto(`${server.baseUrl}/m/activity/act-singer/checkout?capture=1`, {
      waitUntil: 'networkidle',
    });
    const beforeLimitCount = (await readStore(page)).tickets.length;
    await page.locator('[data-tier-id="tier-singer-early"]').click();
    await page.locator('[data-interaction-id="m-checkout-pay"]').click();
    const limitErr = await page.locator('[data-checkout-error]').getAttribute('data-checkout-error');
    const afterLimitCount = (await readStore(page)).tickets.length;
    checks.limit_exceeded_blocked = limitErr === 'LIMIT_EXCEEDED' && afterLimitCount === beforeLimitCount;
    if (!checks.limit_exceeded_blocked) {
      severeIssues.push(`limit_exceeded_not_blocked:err=${limitErr},tickets=${beforeLimitCount}->${afterLimitCount}`);
    }

    // 3. Zero-stock check: act-photo is full (20/20)
    await page.goto(`${server.baseUrl}/m/activity/act-photo/checkout?capture=1`, {
      waitUntil: 'networkidle',
    });
    const beforeSoldOutCount = (await readStore(page)).tickets.length;
    await page.locator('[data-interaction-id="m-checkout-pay"]').click();
    const soldOutErr = await page.locator('[data-checkout-error]').getAttribute('data-checkout-error');
    const afterSoldOutCount = (await readStore(page)).tickets.length;
    checks.zero_stock_blocked = soldOutErr === 'SOLD_OUT' && afterSoldOutCount === beforeSoldOutCount;
    if (!checks.zero_stock_blocked) {
      severeIssues.push(`sold_out_not_blocked:err=${soldOutErr},tickets=${beforeSoldOutCount}->${afterSoldOutCount}`);
    }

    // 4. Terminal-state mutex: checked_in ticket tkt-seed-checkedin cannot be refunded
    await page.goto(`${server.baseUrl}/m/tickets/tkt-seed-checkedin?capture=1`, {
      waitUntil: 'networkidle',
    });
    const refundBtnDisabled = await page.locator('[data-interaction-id="m-ticket-refund"]').isDisabled();
    const checkedTicketStatus = (await readStore(page)).tickets.find(
      (t) => t.id === 'tkt-seed-checkedin',
    )?.status;
    checks.terminal_mutex_ok = refundBtnDisabled && checkedTicketStatus === 'checked_in';
    if (!checks.terminal_mutex_ok) {
      severeIssues.push(`terminal_mutex_broken:disabled=${refundBtnDisabled},status=${checkedTicketStatus}`);
    }

    // 5. Activity cancellation zero-residual invariant on act-photo (20 active tickets + 2 waitlisted)
    await page.setViewportSize(iaRoutes.viewports.admin);
    await page.goto(`${server.baseUrl}/admin/activities?capture=1`, { waitUntil: 'networkidle' });
    await setPersona(page, 'u-admin');
    const photoRow = page.locator('tr', { hasText: '秋日校园银杏外拍与胶片沙龙' });
    await photoRow.locator('[data-interaction-id="adm-act-force-cancel"]').click();
    await page.locator('dialog[open] button', { hasText: '确认强取消' }).click();
    await page.waitForTimeout(150);

    const postCancelState = await readStore(page);
    const cancelledAct = postCancelState.activities.find((a) => a.id === 'act-photo');
    const residualTickets = postCancelState.tickets.filter(
      (t) =>
        t.activityId === 'act-photo' &&
        (t.status === 'active' || t.status === 'pending_approval' || t.status === 'waitlisted'),
    ).length;
    const residualWaitlist = postCancelState.waitlist.filter(
      (w) => w.activityId === 'act-photo' && w.status === 'waitlisted',
    ).length;
    const cancelRefundRecords = (postCancelState.refunds || []).filter(
      (r) => r.activityId === 'act-photo' && r.source === 'activity_cancel' && r.status === 'completed',
    ).length;
    checks.cancel_zero_residual =
      cancelledAct?.status === 'cancelled' &&
      residualTickets === 0 &&
      residualWaitlist === 0 &&
      cancelRefundRecords >= 20;
    if (!checks.cancel_zero_residual) {
      severeIssues.push(
        `cancel_residual:status=${cancelledAct?.status},tickets=${residualTickets},waitlist=${residualWaitlist},refunds=${cancelRefundRecords}`,
      );
    }

    await context.close();

    const exit = severeIssues.length > 0 ? 2 : minorIssues.length > 0 ? 1 : 0;
    return {
      rule: 'PR-02',
      rev,
      build: buildId,
      entry: 'app/dist (M2 store + UI)',
      case: caseName,
      exit,
      observed: { checks, severe_issues: severeIssues, minor_issues: minorIssues },
      evidence: 'Playwright state-invariants replay against specs/flows.json',
    };
  } catch (err) {
    return {
      rule: 'PR-02',
      rev,
      build: buildId,
      entry: 'app/dist',
      case: caseName,
      exit: 3,
      observed: { error: 'browser_execution_failed', message: String(err) },
      evidence: 'Playwright execution error',
    };
  } finally {
    if (browser) await browser.close();
    await server.close();
  }
}
