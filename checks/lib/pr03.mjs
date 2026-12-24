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

export async function runPr03(rev, caseName, buildId) {
  const distDir = path.join(ROOT_DIR, 'app', 'dist');
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    return {
      rule: 'PR-03',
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
  const expectedCheckinPoints = flows.youth_points_defaults.earn_rules.checkin;
  const server = await startDistServer(distDir);
  let browser;
  const severeIssues = [];
  const checks = {};

  try {
    browser = await launchChrome();
    const context = await browser.newContext({ viewport: iaRoutes.viewports.mobile });
    const page = await context.newPage();

    await page.goto(`${server.baseUrl}/m/organizer/activity/act-singer/checkin?capture=1`, {
      waitUntil: 'networkidle',
    });
    await setPersona(page, 'u-org-photo');

    const beforeState = await readStore(page);
    const studentBefore = beforeState.users.find((u) => u.id === 'u-student-a');
    const pointsBefore = studentBefore.youthPoints;
    const creditBefore = studentBefore.creditScore;
    const ledgerBefore = beforeState.pointsLedger.filter((l) => l.userId === 'u-student-a').length;

    // 1. First scan of XJ-SINGER-SEED01 -> succeeds and awards SSOT checkin points once
    await page.locator('[data-interaction-id="m-checkin-scan"]').click();
    await page.locator('[data-checkin-result="success"]').waitFor({ state: 'visible', timeout: 3000 });

    const afterFirst = await readStore(page);
    const studentAfterFirst = afterFirst.users.find((u) => u.id === 'u-student-a');
    const ticketAfterFirst = afterFirst.tickets.find((t) => t.id === 'tkt-seed-1');
    const ledgerAfterFirst = afterFirst.pointsLedger.filter((l) => l.userId === 'u-student-a').length;

    checks.first_checkin_ok =
      ticketAfterFirst?.status === 'checked_in' &&
      studentAfterFirst.youthPoints === pointsBefore + expectedCheckinPoints &&
      ledgerAfterFirst === ledgerBefore + 1;
    if (!checks.first_checkin_ok) {
      severeIssues.push(
        `first_checkin_mismatch:status=${ticketAfterFirst?.status},pts=${pointsBefore}->${studentAfterFirst.youthPoints}(expected +${expectedCheckinPoints}),ledger=${ledgerBefore}->${ledgerAfterFirst}`,
      );
    }

    // 2. Duplicate second scan of same code -> MUST be rejected, points & ledger MUST NOT increase
    await page.locator('[data-interaction-id="m-checkin-scan"]').click();
    await page
      .locator('[data-checkin-result="duplicate-rejected"]')
      .waitFor({ state: 'visible', timeout: 3000 });

    const afterSecond = await readStore(page);
    const studentAfterSecond = afterSecond.users.find((u) => u.id === 'u-student-a');
    const ledgerAfterSecond = afterSecond.pointsLedger.filter((l) => l.userId === 'u-student-a').length;

    checks.duplicate_checkin_rejected =
      studentAfterSecond.youthPoints === studentAfterFirst.youthPoints &&
      ledgerAfterSecond === ledgerAfterFirst;
    if (!checks.duplicate_checkin_rejected) {
      severeIssues.push(
        `duplicate_checkin_double_award:pts=${studentAfterFirst.youthPoints}->${studentAfterSecond.youthPoints},ledger=${ledgerAfterFirst}->${ledgerAfterSecond}`,
      );
    }

    // 3. Approve u-student-b's pending ticket, then settle no-show:
    //    checked_in u-student-a MUST be immune, while unchecked u-student-b MUST be penalized -15
    const studentBCreditBefore = beforeState.users.find((u) => u.id === 'u-student-b').creditScore;
    const noShowPenalty = flows.credit_policy.no_show_penalty;
    await page.locator('[data-checkin-tab="approval"]').click();
    await page.locator('[data-interaction-id="m-checkin-approve"]').first().click();
    await page.waitForTimeout(100);

    const creditAfterCheckin = studentAfterSecond.creditScore;
    await page.locator('[data-checkin-tab="noshow"]').click();
    await page.locator('[data-interaction-id="m-checkin-settle-noshow"]').click();
    await page.locator('dialog[open] button', { hasText: '确认结算爽约' }).click();
    await page.waitForTimeout(150);

    const afterSettle = await readStore(page);
    const studentAfterSettle = afterSettle.users.find((u) => u.id === 'u-student-a');
    const studentBAfterSettle = afterSettle.users.find((u) => u.id === 'u-student-b');
    const ticketAfterSettle = afterSettle.tickets.find((t) => t.id === 'tkt-seed-1');
    const studentBTicketAfterSettle = afterSettle.tickets.find((t) => t.id === 'tkt-seed-pending-1');
    const studentBNoshowLedger = (afterSettle.creditLedger || []).find(
      (l) => l.userId === 'u-student-b' && l.type === 'no_show_penalty' && l.delta === -noShowPenalty,
    );
    checks.checkedin_immune_from_noshow =
      ticketAfterSettle?.status === 'checked_in' &&
      studentAfterSettle.creditScore === creditAfterCheckin &&
      creditAfterCheckin >= creditBefore;
    checks.noshow_penalizes_unchecked =
      studentBTicketAfterSettle?.status === 'no_show' &&
      studentBAfterSettle.creditScore === studentBCreditBefore - noShowPenalty &&
      Boolean(studentBNoshowLedger);
    if (!checks.checkedin_immune_from_noshow) {
      severeIssues.push(
        `checkedin_penalized:status=${ticketAfterSettle?.status},credit=${creditAfterCheckin}->${studentAfterSettle.creditScore}`,
      );
    }
    if (!checks.noshow_penalizes_unchecked) {
      severeIssues.push(
        `noshow_penalty_mismatch:status=${studentBTicketAfterSettle?.status},creditB=${studentBCreditBefore}->${studentBAfterSettle.creditScore},ledger=${Boolean(studentBNoshowLedger)}`,
      );
    }

    await context.close();

    // 4. DES-04 Waitlist credit-priority promotion & seat conservation on act-photo
    const wlContext = await browser.newContext({ viewport: iaRoutes.viewports.mobile });
    const wlPage = await wlContext.newPage();
    await wlPage.goto(`${server.baseUrl}/m/tickets/tkt-photo-1?capture=1`, { waitUntil: 'networkidle' });
    await setPersona(wlPage, 'u-student-a');

    const wlBefore = await readStore(wlPage);
    const occupying = new Set(flows.ticket_lifecycle.quota_occupying_states);
    const photoUsedBefore = wlBefore.tickets.filter(
      (t) => t.activityId === 'act-photo' && occupying.has(t.status),
    ).length;

    await wlPage.locator('[data-interaction-id="m-ticket-refund"]').click();
    await wlPage.locator('dialog[open]').waitFor({ state: 'visible', timeout: 3000 });
    await wlPage.locator('dialog[open] button', { hasText: '确认退票' }).click();
    await wlPage.waitForTimeout(150);

    const wlAfter = await readStore(wlPage);
    const refundedTicket = wlAfter.tickets.find((t) => t.id === 'tkt-photo-1');
    const photoUsedAfter = wlAfter.tickets.filter(
      (t) => t.activityId === 'act-photo' && occupying.has(t.status),
    ).length;
    const promotedEntry = wlAfter.waitlist.find((w) => w.id === 'wl-seed-2');
    const lowCreditEntry = wlAfter.waitlist.find((w) => w.id === 'wl-seed-1');
    const promotedTicketsForB = wlAfter.tickets.filter(
      (t) => t.activityId === 'act-photo' && t.userId === 'u-student-b' && t.status === 'active',
    );
    const ticketsForLowCredit = wlAfter.tickets.filter(
      (t) => t.activityId === 'act-photo' && t.userId === 'u-student-lowcredit' && occupying.has(t.status),
    );
    const notifA = wlAfter.notifications.some(
      (n) => n.userId === 'u-student-a' && n.title.includes('退票'),
    );
    const notifB = wlAfter.notifications.some(
      (n) => n.userId === 'u-student-b' && n.title.includes('递补'),
    );

    checks.waitlist_credit_priority_conservation =
      refundedTicket?.status === 'refunded' &&
      photoUsedBefore === 20 &&
      photoUsedAfter === 20 &&
      promotedEntry?.status === 'promoted' &&
      lowCreditEntry?.status === 'waitlisted' &&
      promotedTicketsForB.length === 1 &&
      ticketsForLowCredit.length === 0 &&
      notifA &&
      notifB;

    if (!checks.waitlist_credit_priority_conservation) {
      severeIssues.push(
        `waitlist_promotion_broken:used=${photoUsedBefore}->${photoUsedAfter},promoted=${promotedEntry?.status},low=${lowCreditEntry?.status},tktB=${promotedTicketsForB.length},tktLow=${ticketsForLowCredit.length},notifs=${notifA}/${notifB}`,
      );
    }

    await wlContext.close();

    return {
      rule: 'PR-03',
      rev,
      build: buildId,
      entry: 'app/dist (waitlist promotion + checkin conservation)',
      case: caseName,
      exit: severeIssues.length > 0 ? 2 : 0,
      observed: {
        expected_checkin_points: expectedCheckinPoints,
        points_progression: [pointsBefore, studentAfterFirst.youthPoints, studentAfterSecond.youthPoints],
        act_photo_occupied: [photoUsedBefore, photoUsedAfter],
        checks,
        severe_issues: severeIssues,
      },
      evidence: 'Playwright DES-04 credit-priority waitlist promotion + checkin points conservation + no-show settlement replay',
    };
  } catch (err) {
    return {
      rule: 'PR-03',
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
