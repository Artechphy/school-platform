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

export async function runPr04(rev, caseName, buildId) {
  const distDir = path.join(ROOT_DIR, 'app', 'dist');
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    return {
      rule: 'PR-04',
      rev,
      build: buildId,
      entry: 'app/dist',
      case: caseName,
      exit: 3,
      observed: { error: 'missing_dist_build' },
      evidence: distDir,
    };
  }

  const { iaRoutes } = loadSpecs();
  const server = await startDistServer(distDir);
  let browser;
  const severeIssues = [];
  const checks = {};

  try {
    browser = await launchChrome();
    const context = await browser.newContext({ viewport: iaRoutes.viewports.mobile });
    const page = await context.newPage();

    // 1. Unverified student blocked at detail, checkout, and publish (0 tickets/activities created)
    await page.goto(`${server.baseUrl}/m/activity/act-singer?capture=1`, { waitUntil: 'networkidle' });
    await setPersona(page, 'u-student-unverified');
    const tickets0 = (await readStore(page)).tickets.length;

    await page.locator('[data-interaction-id="m-detail-register"]').click();
    await page.locator('dialog[open]').waitFor({ state: 'visible', timeout: 3000 });

    await page.goto(`${server.baseUrl}/m/activity/act-singer/checkout?capture=1`, {
      waitUntil: 'networkidle',
    });
    await page.locator('[data-interaction-id="m-checkout-pay"]').click();
    const unverifiedCheckoutErr = await page
      .locator('[data-checkout-error]')
      .getAttribute('data-checkout-error');
    const ticketsAfterUnverified = (await readStore(page)).tickets.length;

    checks.unverified_blocked =
      unverifiedCheckoutErr === 'UNVERIFIED' && ticketsAfterUnverified === tickets0;
    if (!checks.unverified_blocked) {
      severeIssues.push(
        `unverified_bypass:err=${unverifiedCheckoutErr},tickets=${tickets0}->${ticketsAfterUnverified}`,
      );
    }

    // 2. Submit verification on mobile -> admin approves in /admin/users -> student unlocks checkout
    await page.goto(`${server.baseUrl}/m/auth/verify?capture=1`, { waitUntil: 'networkidle' });
    await page.locator('[data-interaction-id="m-auth-upload"]').click();
    await page.locator('[data-interaction-id="m-auth-submit"]').click();
    await page.locator('[data-verify-state="pending"]').waitFor({ state: 'visible', timeout: 3000 });

    await page.setViewportSize(iaRoutes.viewports.admin);
    await page.goto(`${server.baseUrl}/admin/users?capture=1`, { waitUntil: 'networkidle' });
    await setPersona(page, 'u-admin');
    const unverifiedRow = page.locator('tr', { hasText: '林小满' });
    await unverifiedRow.locator('[data-interaction-id="adm-usr-approve"]').click();
    await page.waitForTimeout(120);

    await page.setViewportSize(iaRoutes.viewports.mobile);
    await page.goto(`${server.baseUrl}/m/activity/act-singer/checkout?capture=1`, {
      waitUntil: 'networkidle',
    });
    await setPersona(page, 'u-student-unverified');
    await page.locator('[data-interaction-id="m-checkout-pay"]').click();
    await page.locator('dialog[open]').waitFor({ state: 'visible', timeout: 3000 });
    await page.locator('[data-checkout-confirm-pay="true"]').click();
    await page.locator('[data-checkout-state="success"]').waitFor({ state: 'visible', timeout: 3000 });
    const ticketsAfterUnlock = (await readStore(page)).tickets.length;
    checks.admin_user_approve_unlocks_mobile = ticketsAfterUnlock === tickets0 + 1;
    if (!checks.admin_user_approve_unlocks_mobile) {
      severeIssues.push(`admin_approve_did_not_unlock:tickets=${tickets0}->${ticketsAfterUnlock}`);
    }

    // 3. Organizer publishes new activity -> NOT visible on /m/home until admin approves
    const testTitle = 'PR04 跨端联调校庆音乐夜';
    await page.goto(`${server.baseUrl}/m/organizer/publish?capture=1`, { waitUntil: 'networkidle' });
    await setPersona(page, 'u-org-photo');
    await page.locator('[data-interaction-id="m-pub-form"]').fill(testTitle);
    await page.locator('[data-interaction-id="m-pub-tiers"]').click();
    await page.locator('[data-interaction-id="m-pub-submit"]').click();
    await page.locator('[data-publish-created]').waitFor({ state: 'visible', timeout: 3000 });

    await page.goto(`${server.baseUrl}/m/home?capture=1`, { waitUntil: 'networkidle' });
    const visibleBeforeAdmin = await page.locator('.xj-activity-card', { hasText: testTitle }).count();

    await page.setViewportSize(iaRoutes.viewports.admin);
    await page.goto(`${server.baseUrl}/admin/activities?capture=1`, { waitUntil: 'networkidle' });
    await setPersona(page, 'u-admin');
    const actRow = page.locator('tr', { hasText: testTitle });
    await actRow.locator('[data-interaction-id="adm-act-approve"]').click();
    await page.waitForTimeout(120);

    await page.setViewportSize(iaRoutes.viewports.mobile);
    await page.goto(`${server.baseUrl}/m/home?capture=1`, { waitUntil: 'networkidle' });
    const visibleAfterAdmin = await page.locator('.xj-activity-card', { hasText: testTitle }).count();
    checks.publish_review_sync_ok = visibleBeforeAdmin === 0 && visibleAfterAdmin === 1;
    if (!checks.publish_review_sync_ok) {
      severeIssues.push(`publish_sync_failed:before=${visibleBeforeAdmin},after=${visibleAfterAdmin}`);
    }

    // 4. Admin bans u-student-lowcredit -> mobile checkout & login block writes
    await page.setViewportSize(iaRoutes.viewports.admin);
    await page.goto(`${server.baseUrl}/admin/users?capture=1`, { waitUntil: 'networkidle' });
    const targetRow = page.locator('tr', { hasText: '赵爽约' });
    await targetRow.locator('[data-interaction-id="adm-usr-ban"]').click();
    await page.locator('[data-confirm-ban="true"]').click();
    await page.waitForTimeout(120);

    await page.setViewportSize(iaRoutes.viewports.mobile);
    await page.goto(`${server.baseUrl}/m/activity/act-ai-talk/checkout?capture=1`, {
      waitUntil: 'networkidle',
    });
    await setPersona(page, 'u-student-lowcredit');
    const beforeBannedTickets = (await readStore(page)).tickets.length;
    await page.locator('[data-interaction-id="m-checkout-pay"]').click();
    const bannedErr = await page.locator('[data-checkout-error]').getAttribute('data-checkout-error');
    const afterBannedTickets = (await readStore(page)).tickets.length;

    await page.goto(`${server.baseUrl}/m/login?capture=1`, { waitUntil: 'networkidle' });
    const bannedBannerVisible = await page.locator('[data-banned-banner="true"]').isVisible();
    checks.admin_ban_blocks_mobile =
      bannedErr === 'BANNED' &&
      afterBannedTickets === beforeBannedTickets &&
      bannedBannerVisible;
    if (!checks.admin_ban_blocks_mobile) {
      severeIssues.push(
        `ban_sync_failed:err=${bannedErr},tickets=${beforeBannedTickets}->${afterBannedTickets},banner=${bannedBannerVisible}`,
      );
    }

    await context.close();

    // 5. Admin edits checkin points rule (20 -> 35) in /admin/points -> mobile checkin immediately awards +35
    const ptsContext = await browser.newContext({ viewport: iaRoutes.viewports.admin });
    const ptsPage = await ptsContext.newPage();
    await ptsPage.goto(`${server.baseUrl}/admin/points?capture=1`, { waitUntil: 'networkidle' });
    await setPersona(ptsPage, 'u-admin');

    await ptsPage.locator('[data-rule-input="checkin"]').fill('35');
    await ptsPage.locator('[data-interaction-id="adm-pts-rule-save"]').click();
    await ptsPage.waitForTimeout(120);

    await ptsPage.setViewportSize(iaRoutes.viewports.mobile);
    await ptsPage.goto(`${server.baseUrl}/m/organizer/activity/act-singer/checkin?capture=1`, {
      waitUntil: 'networkidle',
    });
    await setPersona(ptsPage, 'u-org-photo');
    const ptsBeforeNewRule = (await readStore(ptsPage)).users.find((u) => u.id === 'u-student-a').youthPoints;
    await ptsPage.locator('[data-interaction-id="m-checkin-scan"]').click();
    await ptsPage.locator('[data-checkin-result="success"]').waitFor({ state: 'visible', timeout: 3000 });

    const stateAfterNewRule = await readStore(ptsPage);
    const ptsAfterNewRule = stateAfterNewRule.users.find((u) => u.id === 'u-student-a').youthPoints;
    const latestLedger = stateAfterNewRule.pointsLedger[0];
    checks.admin_points_rule_sync =
      ptsAfterNewRule === ptsBeforeNewRule + 35 && latestLedger?.delta === 35;
    if (!checks.admin_points_rule_sync) {
      severeIssues.push(
        `points_rule_sync_failed:pts=${ptsBeforeNewRule}->${ptsAfterNewRule},ledgerDelta=${latestLedger?.delta}`,
      );
    }

    // 6. Insufficient points balance strictly blocks redemption (never goes negative)
    await ptsPage.goto(`${server.baseUrl}/m/points?capture=1`, { waitUntil: 'networkidle' });
    await setPersona(ptsPage, 'u-student-lowcredit');
    const lowBefore = await readStore(ptsPage);
    const lowPtsBefore = lowBefore.users.find((u) => u.id === 'u-student-lowcredit').youthPoints;
    const rdmCountBefore = (lowBefore.redemptions || []).length;

    await ptsPage.locator('[data-interaction-id="m-pts-redeem-merch"]').click();
    const redeemErr = await ptsPage.locator('[data-points-error]').getAttribute('data-points-error');
    const lowAfter = await readStore(ptsPage);
    const lowPtsAfter = lowAfter.users.find((u) => u.id === 'u-student-lowcredit').youthPoints;
    const rdmCountAfter = (lowAfter.redemptions || []).length;

    checks.insufficient_points_blocked =
      redeemErr === 'INSUFFICIENT_POINTS' &&
      lowPtsAfter === lowPtsBefore &&
      lowPtsAfter >= 0 &&
      rdmCountAfter === rdmCountBefore;
    if (!checks.insufficient_points_blocked) {
      severeIssues.push(
        `insufficient_points_bypass:err=${redeemErr},pts=${lowPtsBefore}->${lowPtsAfter},rdm=${rdmCountBefore}->${rdmCountAfter}`,
      );
    }

    await ptsContext.close();

    // 7-10. S3 dual-end checks: Admin announcement -> mobile unread badge; chat dual-perspective;
    //       review anti-farming & album sync; live dashboard aggregation.
    const s3Context = await browser.newContext({ viewport: iaRoutes.viewports.mobile });
    const s3Page = await s3Context.newPage();

    // 7. Admin publishes announcement -> mobile message center & unread badge increment -> mark read clears
    await s3Page.goto(`${server.baseUrl}/m/messages?capture=1`, { waitUntil: 'networkidle' });
    await setPersona(s3Page, 'u-student-a');
    const unreadBeforeAnn = Number(
      await s3Page.locator('[data-messages-unread-total]').getAttribute('data-messages-unread-total'),
    );

    await s3Page.setViewportSize(iaRoutes.viewports.admin);
    await s3Page.goto(`${server.baseUrl}/admin/announcements?capture=1`, { waitUntil: 'networkidle' });
    await setPersona(s3Page, 'u-admin');
    const annTitle = 'PR04 双端实时系统公告';
    await s3Page.locator('[data-ann-input="title"]').fill(annTitle);
    await s3Page.locator('[data-ann-input="content"]').fill('请已报名同学按时凭二维码完成核销签到。');
    await s3Page.locator('[data-interaction-id="adm-ann-publish"]').click();
    await s3Page.waitForTimeout(120);

    await s3Page.setViewportSize(iaRoutes.viewports.mobile);
    await s3Page.goto(`${server.baseUrl}/m/messages?capture=1`, { waitUntil: 'networkidle' });
    await setPersona(s3Page, 'u-student-a');
    const unreadAfterAnn = Number(
      await s3Page.locator('[data-messages-unread-total]').getAttribute('data-messages-unread-total'),
    );
    const navBadgeVal = Number(
      await s3Page.locator('[data-unread-badge]').first().getAttribute('data-unread-badge'),
    );
    await s3Page.locator('[data-msg-tab="announcements"]').click();
    const annVisibleInMobile = (await s3Page.locator('article', { hasText: annTitle }).count()) >= 1;

    await s3Page.locator('[data-interaction-id="m-msg-read"][data-mark-all-read="true"]').click();
    const unreadAfterClear = Number(
      await s3Page.locator('[data-messages-unread-total]').getAttribute('data-messages-unread-total'),
    );
    checks.admin_announcement_sync_mobile =
      unreadAfterAnn === unreadBeforeAnn + 1 &&
      navBadgeVal === unreadAfterAnn &&
      annVisibleInMobile &&
      unreadAfterClear === 0;
    if (!checks.admin_announcement_sync_mobile) {
      severeIssues.push(
        `announcement_sync_failed:unread=${unreadBeforeAnn}->${unreadAfterAnn}->${unreadAfterClear},badge=${navBadgeVal},visible=${annVisibleInMobile}`,
      );
    }

    // 8. Chat dual-perspective sync (student <-> organizer) & unread badge clears on open
    await s3Page.goto(`${server.baseUrl}/m/activity/act-singer?capture=1`, { waitUntil: 'networkidle' });
    await s3Page.locator('[data-interaction-id="m-detail-chat"]').click();
    await s3Page.waitForURL('**/m/messages/chat/**');
    const chatUrl = s3Page.url();
    await s3Page.locator('[data-chat-input="true"]').fill('PR04 学生咨询东门入场时间');
    await s3Page.locator('[data-interaction-id="m-chat-send"]').click();
    await s3Page.waitForTimeout(100);

    await setPersona(s3Page, 'u-org-photo');
    await s3Page.goto(chatUrl, { waitUntil: 'networkidle' });
    const orgSeesStudentMsg = (await s3Page.locator('.xj-chat-bubble', { hasText: 'PR04 学生咨询东门入场时间' }).count()) >= 1;
    await s3Page.locator('[data-chat-input="true"]').fill('PR04 组织者回复：提前30分钟开放核销');
    await s3Page.locator('[data-interaction-id="m-chat-send"]').click();
    await s3Page.waitForTimeout(100);

    await s3Page.goto(`${server.baseUrl}/m/messages?capture=1`, { waitUntil: 'networkidle' });
    await setPersona(s3Page, 'u-student-a');
    const unreadWithOrgReply = Number(
      await s3Page.locator('[data-messages-unread-total]').getAttribute('data-messages-unread-total'),
    );
    await s3Page.goto(chatUrl, { waitUntil: 'networkidle' });
    const studentSeesOrgReply = (await s3Page.locator('.xj-chat-bubble', { hasText: 'PR04 组织者回复：提前30分钟开放核销' }).count()) >= 1;
    const unreadAfterReadingChat = Number(
      await s3Page.locator('[data-unread-total]').first().getAttribute('data-unread-total'),
    );
    checks.chat_dual_perspective_sync =
      orgSeesStudentMsg &&
      studentSeesOrgReply &&
      unreadWithOrgReply >= 1 &&
      unreadAfterReadingChat === 0;
    if (!checks.chat_dual_perspective_sync) {
      severeIssues.push(
        `chat_sync_failed:orgSees=${orgSeesStudentMsg},stuSees=${studentSeesOrgReply},unread=${unreadWithOrgReply}->${unreadAfterReadingChat}`,
      );
    }

    // 9. Review anti-farming (unchecked blocked, first awards points & updates album, duplicate blocked)
    await s3Page.goto(`${server.baseUrl}/m/activity/act-marathon/review?capture=1`, {
      waitUntil: 'networkidle',
    });
    const beforeUncheckedPts = (await readStore(s3Page)).users.find((u) => u.id === 'u-student-a').youthPoints;
    await s3Page.locator('[data-interaction-id="m-rev-submit"]').click();
    const notCheckedErr = await s3Page.locator('[data-review-error]').getAttribute('data-review-error');
    const afterUncheckedPts = (await readStore(s3Page)).users.find((u) => u.id === 'u-student-a').youthPoints;

    await s3Page.goto(`${server.baseUrl}/m/activity/act-ai-talk/review?capture=1`, {
      waitUntil: 'networkidle',
    });
    const revBeforeState = await readStore(s3Page);
    const revRulePts = revBeforeState.pointsRules.review;
    const revPtsBefore = revBeforeState.users.find((u) => u.id === 'u-student-a').youthPoints;
    const revLedgerBefore = revBeforeState.pointsLedger.filter((l) => l.userId === 'u-student-a').length;
    const albumBefore = revBeforeState.activities.find((a) => a.id === 'act-ai-talk').highlightPhotos.length;

    await s3Page.locator('[data-review-input="comment"]').fill('PR04 首评：内容扎实且现场秩序井然');
    await s3Page.locator('[data-interaction-id="m-rev-submit"]').click();
    await s3Page.locator('[data-review-result="first-success"]').waitFor({ state: 'visible', timeout: 3000 });

    const revAfterFirst = await readStore(s3Page);
    const revPtsAfterFirst = revAfterFirst.users.find((u) => u.id === 'u-student-a').youthPoints;
    const revLedgerAfterFirst = revAfterFirst.pointsLedger.filter((l) => l.userId === 'u-student-a').length;
    const albumAfterFirst = revAfterFirst.activities.find((a) => a.id === 'act-ai-talk').highlightPhotos.length;

    await s3Page.locator('[data-interaction-id="m-rev-submit"]').click();
    const dupErr = await s3Page.locator('[data-review-error]').getAttribute('data-review-error');
    const revAfterDup = await readStore(s3Page);
    const revPtsAfterDup = revAfterDup.users.find((u) => u.id === 'u-student-a').youthPoints;
    const revLedgerAfterDup = revAfterDup.pointsLedger.filter((l) => l.userId === 'u-student-a').length;

    checks.review_anti_farming_and_album_sync =
      notCheckedErr === 'NOT_CHECKED_IN' &&
      afterUncheckedPts === beforeUncheckedPts &&
      revPtsAfterFirst === revPtsBefore + revRulePts &&
      revLedgerAfterFirst === revLedgerBefore + 1 &&
      albumAfterFirst > albumBefore &&
      dupErr === 'DUPLICATE_REVIEW' &&
      revPtsAfterDup === revPtsAfterFirst &&
      revLedgerAfterDup === revLedgerAfterFirst;
    if (!checks.review_anti_farming_and_album_sync) {
      severeIssues.push(
        `review_guard_failed:notChk=${notCheckedErr},pts=${revPtsBefore}->${revPtsAfterFirst}->${revPtsAfterDup},dup=${dupErr},album=${albumBefore}->${albumAfterFirst}`,
      );
    }

    // 10. Dashboard live aggregation reacts to newly published activity
    await s3Page.setViewportSize(iaRoutes.viewports.admin);
    await s3Page.goto(`${server.baseUrl}/admin/dashboard?capture=1`, { waitUntil: 'networkidle' });
    await setPersona(s3Page, 'u-admin');
    const dashActBefore = Number(
      await s3Page.locator('[data-kpi-activities]').getAttribute('data-kpi-activities'),
    );

    await s3Page.setViewportSize(iaRoutes.viewports.mobile);
    await s3Page.goto(`${server.baseUrl}/m/organizer/publish?capture=1`, { waitUntil: 'networkidle' });
    await setPersona(s3Page, 'u-org-photo');
    await s3Page.locator('[data-interaction-id="m-pub-form"]').fill('PR04 看板联动新增活动');
    await s3Page.locator('[data-interaction-id="m-pub-submit"]').click();
    await s3Page.locator('[data-publish-created]').waitFor({ state: 'visible', timeout: 3000 });

    await s3Page.setViewportSize(iaRoutes.viewports.admin);
    await s3Page.goto(`${server.baseUrl}/admin/dashboard?capture=1`, { waitUntil: 'networkidle' });
    await setPersona(s3Page, 'u-admin');
    const dashActAfter = Number(
      await s3Page.locator('[data-kpi-activities]').getAttribute('data-kpi-activities'),
    );
    checks.dashboard_live_aggregation = dashActAfter === dashActBefore + 1;
    if (!checks.dashboard_live_aggregation) {
      severeIssues.push(`dashboard_not_live:activities=${dashActBefore}->${dashActAfter}`);
    }

    await s3Context.close();

    return {
      rule: 'PR-04',
      rev,
      build: buildId,
      entry: 'app/dist (dual-end sync)',
      case: caseName,
      exit: severeIssues.length > 0 ? 2 : 0,
      observed: { checks, severe_issues: severeIssues },
      evidence: 'Playwright dual-end sync (verify/publish/ban/points-rule/insufficient-redeem/announcement/chat/review/dashboard) across /admin/* and /m/*',
    };
  } catch (err) {
    return {
      rule: 'PR-04',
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
