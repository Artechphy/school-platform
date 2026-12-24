/**
 * 每个页面的采集剧本。
 *   frame(id)   完整画面，编译成动态面板的一个状态
 *   scene(id)   同一画面在业务操作后的样子，只取其中随状态变化的局部
 *   overlay(id) 当前打开的弹窗/抽屉/浮层
 * 所有画面都用同一位同学（陈星河）的数据，通过真实操作得到，不拿别的活动或账号顶替。
 */
const STUDENT = 'u-student-a';
const NEWCOMER = 'u-student-unverified';
const ADMIN = 'u-admin';

const ACT = {
  singer: 'act-singer', photo: 'act-photo', ai_talk: 'act-ai-talk',
  marathon: 'act-marathon', cat_diary: 'act-cat-diary', hackathon: 'act-pending-hackathon',
};
const ALL_ACTS = [...Object.keys(ACT), 'new'];
const actId = async (d, key) => ACT[key] || d.read((s) => s.activities.find((a) => /^act-\d{10,}/.test(a.id)).id);

// ---- 可复用的业务操作 -------------------------------------------------------
const publishNew = async (d) => {
  await d.go('/m/organizer/publish', STUDENT);
  await d.click('[data-interaction-id="m-pub-submit"]');
};
const approveActs = async (d) => {
  await d.go('/admin/activities', ADMIN);
  while (await d.has('[data-interaction-id="adm-act-approve"]')) await d.click('[data-interaction-id="adm-act-approve"]');
};
const allActsLive = async (d) => { await publishNew(d); await approveActs(d); };
const forceCancel = async (d, key) => {
  const title = await d.read((s, id) => s.activities.find((a) => a.id === id).title, await actId(d, key));
  await d.go('/admin/activities', ADMIN);
  if (!await d.has('[data-interaction-id="adm-act-force-cancel"]', 'tr', title)) await d.click('[data-pager-action="next"]');
  await d.clickIn('tr', title, '[data-interaction-id="adm-act-force-cancel"]');
  await d.click('dialog[open] .xj-btn--danger');
};
const buy = async (d, key) => {
  await d.go(`/m/activity/${await actId(d, key)}/checkout`, STUDENT);
  await d.click('[data-interaction-id="m-checkout-pay"]');
  if (await d.has('[data-checkout-confirm-pay]')) await d.click('[data-checkout-confirm-pay]');
};
const ticketOf = (d, key) => d.read((s, k) => {
  const seeds = { 1: 'tkt-seed-1', photo_1: 'tkt-photo-1', checkedin: 'tkt-seed-checkedin', refunded: 'tkt-seed-refunded' };
  if (seeds[k]) return seeds[k];
  const act = k.slice(4);
  return s.tickets.find((t) => /^tkt-\d{10,}/.test(t.id)
    && (act === 'new' ? /^act-\d{10,}/.test(t.activityId) : t.activityId.replace(/^act-(pending-)?/, '').replace(/-/g, '_') === act)).id;
}, key);
const refund = async (d, key) => {
  await d.go(`/m/tickets/${await ticketOf(d, key)}`, STUDENT);
  await d.click('[data-interaction-id="m-ticket-refund"]');
  await d.click('dialog[open] .xj-btn--danger');
};
const checkIn = async (d, code = 'XJ-SINGER-SEED01') => {
  await d.go('/m/organizer/activity/act-singer/checkin', STUDENT);
  await d.fill('.xj-input', code);
  await d.click('[data-interaction-id="m-checkin-scan"]');
};
const qrOf = async (d, key) => d.read((s, id) => s.tickets.find((t) => t.id === id).qrCode, await ticketOf(d, key));
const settleNoShow = async (d) => {
  await d.go('/m/organizer/activity/act-singer/checkin', STUDENT);
  await d.click('[data-checkin-tab="noshow"]');
  await d.click('[data-interaction-id="m-checkin-settle-noshow"]');
  await d.click('dialog[open] .xj-btn--danger');
};
const redeem = async (d, item) => {
  await d.go('/m/points', STUDENT);
  await d.click(`[data-redeem-item="${item}"]`);
};
const review = async (d, act = 'act-ai-talk') => {
  await d.go(`/m/activity/${act}/review`, STUDENT);
  await d.click('[data-interaction-id="m-rev-submit"]');
};
const announce = async (d, level, n) => {
  await d.go('/admin/announcements', ADMIN);
  await d.fill('[data-ann-input="title"]', `示例公告标题${n}`);
  await d.fill('[data-ann-input="content"]', `示例公告正文${n}`);
  await d.select('[data-ann-input="level"]', level);
  await d.click('[data-interaction-id="adm-ann-publish"]');
};

/** 活动、票种、订单的初始数据，供编译端生成变量初值与统计口径。 */
const catalog = (d) => d.read((s) => {
  const key = (id) => (/^act-\d{10,}/.test(id) ? 'new' : id.replace(/^act-(pending-)?/, '').replace(/-/g, '_'));
  const taken = (t) => ['active', 'checked_in', 'pending_approval'].includes(t.status);
  return {
    activities: Object.fromEntries(s.activities.map((a) => [key(a.id), {
      title: a.title, category: a.category, location: a.location, start: a.startTime, end: a.endTime, heat: a.heat,
      organizer: a.organizerName, summary: a.summary, status: a.status,
      queue: s.waitlist.filter((w) => w.activityId === a.id && w.status === 'waitlisted').length,
      tiers: a.tiers.map((t, i) => ({
        key: key(a.id) === 'new' ? `new_${i + 1}` : t.id.replace(/^tier-/, '').replace(/-/g, '_'), name: t.name, price: t.price, quota: t.quota, limit: t.limitPerUser,
        left: t.quota - s.tickets.filter((x) => x.tierId === t.id && taken(x)).length,
      })),
      active: s.tickets.filter((t) => t.activityId === a.id && t.status === 'active').length,
    }])),
    banned_phone: '13800009999',
    phones: Object.fromEntries(s.users.map((u) => [u.id, u.phone])),
  };
});

// ---- 页面剧本 ---------------------------------------------------------------
export const PLANS = {
  'm-login': async (d) => {
    await d.go('/m/login', STUDENT);
    await d.frame('default');
    await d.clickHidden('[data-interaction-id="m-login-banned"]');
    await d.frame('banned-blocked');
  },

  'm-auth-verify': async (d) => {
    await d.go('/m/auth/verify', NEWCOMER);
    await d.frame('unverified');
    await d.click('[data-interaction-id="m-auth-upload"]');
    await d.frame('uploaded');
    await d.click('[data-interaction-id="m-auth-submit"]');
    await d.frame('pending');
    await d.go('/admin/users', ADMIN);
    await d.clickIn('tr', '林小满', '[data-interaction-id="adm-usr-approve"]');
    await d.go('/m/auth/verify', NEWCOMER);
    await d.frame('verified');
  },

  'm-interests': async (d) => {
    await d.go('/m/interests', STUDENT);
    await d.frame('default');
    await d.clickAll('[data-interaction-id="m-interests-toggle"]');
    await d.scene('default');
  },

  'm-home': async (d) => {
    await d.go('/m/home', STUDENT);
    await d.frame('default');
    await d.click('[data-rp-option="home_category:比赛"]');
    await d.scene('default');
    await allActsLive(d);
    d.fact('catalog', await catalog(d));
    await d.go('/m/home', STUDENT);
    await d.scene('default');
  },

  'm-search': async (d) => {
    await d.go('/m/search', STUDENT);
    await d.frame('results');
    d.fact('search', await d.searchTable());
    await d.fill('[data-interaction-id="m-search-keyword"]', '不存在的神秘活动XYZ');
    await d.scene('results');
    await allActsLive(d);
    await d.go('/m/search', STUDENT);
    await d.scene('results');
    d.fact('search_all', await d.searchTable());
  },

  'm-activity-detail': async (d) => {
    const frameOf = { singer: 'available', photo: 'full-waitlist' };
    const id = (k) => frameOf[k] || `act-${k}`;
    await allActsLive(d);
    for (const key of ALL_ACTS) {
      await d.go(`/m/activity/${await actId(d, key)}`, STUDENT);
      await d.frame(id(key));
      if (key === 'singer') {
        await d.click('[data-interaction-id="m-detail-share"]');
        await d.overlay('share');
        await d.click('[popover]:popover-open [aria-label^="关闭"]');
      }
      await d.click('[data-interaction-id="m-detail-favorite"]');
      await d.click('[data-interaction-id="m-detail-album"]');
      if (key === 'photo') await d.click('[data-interaction-id="m-detail-waitlist"]');
      await d.scene(id(key));
    }
    await d.go('/m/tickets', STUDENT);
    await d.click('[data-ticket-tab="waitlisted"]');
    await d.clickIn('article', '领养日', '[data-interaction-id="m-tickets-cancel-waitlist"]');
    for (const key of ALL_ACTS) {
      await d.go(`/m/activity/${await actId(d, key)}`, NEWCOMER);
      await d.scene(id(key));
      if (key === 'singer') {
        await d.click('[data-interaction-id="m-detail-register"]');
        await d.overlay('unverified-modal');
      }
      if (key === 'cat_diary') { await d.go('/m/activity/act-cat-diary', STUDENT); await d.scene(id(key)); }
    }
    for (const key of ALL_ACTS) {
      await forceCancel(d, key);
      await d.go(`/m/activity/${await actId(d, key)}`, STUDENT);
      await d.scene(id(key));
    }
  },

  'm-checkout': async (d) => {
    const route = async (k) => `/m/activity/${await actId(d, k)}/checkout`;
    await allActsLive(d);
    await d.go(await route('singer'), STUDENT);
    await d.frame('ticket-select');
    await d.click('[data-tier-id="tier-singer-early"]');
    await d.click('[data-interaction-id="m-checkout-pay"]');
    await d.frame('limit-blocked');
    await d.go(await route('singer'), STUDENT);
    await d.click('[data-interaction-id="m-checkout-pay"]');
    await d.overlay('payment-modal');
    await d.click('dialog[open] .xj-btn--secondary');
    await d.click('[data-interaction-id="m-checkout-coupon"]');
    await d.scene('ticket-select');
    await d.click('[data-tier-id="tier-singer-early"]');
    await d.click('[data-interaction-id="m-checkout-pay"]');
    await d.scene('limit-blocked');
    for (const key of ['ai_talk', 'marathon', 'hackathon', 'new']) {
      await d.go(await route(key), STUDENT);
      await d.frame(`select-${key}`);
      await d.click('[data-interaction-id="m-checkout-pay"]');
      if (await d.has('[data-checkout-confirm-pay]')) await d.click('[data-checkout-confirm-pay]');
      await d.frame(key === 'ai_talk' ? 'limit-ai_talk' : `success-${key}`);
      await d.go(await route(key), STUDENT);
      if (await d.has('[data-interaction-id="m-checkout-coupon"]')) await d.click('[data-interaction-id="m-checkout-coupon"]');
      await d.scene(`select-${key}`);
    }
    await buy(d, 'singer');
    await d.frame('success');
    await d.reset();
    await allActsLive(d);
    await d.go(await route('singer'), STUDENT);
    await d.click('[data-interaction-id="m-checkout-coupon"]');
    await d.click('[data-interaction-id="m-checkout-pay"]');
    await d.click('[data-checkout-confirm-pay]');
    for (const key of ['singer', 'ai_talk', 'marathon', 'hackathon', 'new']) {
      await d.go(await route(key), STUDENT);
      await d.scene(key === 'singer' ? 'ticket-select' : `select-${key}`);
    }
    await d.go(await route('singer'), STUDENT);
    await d.click('[data-tier-id="tier-singer-early"]');
    await d.click('[data-interaction-id="m-checkout-pay"]');
    await d.scene('limit-blocked');
  },

  'm-tickets': async (d) => {
    const tab = async (name) => { await d.go('/m/tickets', STUDENT); await d.click(`[data-ticket-tab="${name}"]`); };
    for (const name of ['upcoming', 'ongoing', 'waitlisted', 'ended', 'cancelled']) { await tab(name); await d.frame(name); }
    await d.go('/m/activity/act-photo', STUDENT);
    await d.click('[data-interaction-id="m-detail-waitlist"]');
    await tab('waitlisted');
    await d.scene('waitlisted');
    while (await d.has('[data-interaction-id="m-tickets-cancel-waitlist"]')) await d.click('[data-interaction-id="m-tickets-cancel-waitlist"]');
    await d.scene('waitlisted');
    await allActsLive(d);
    const bought = ['singer', 'marathon', 'hackathon', 'new'];
    for (const key of bought) await buy(d, key);
    await tab('upcoming');
    await d.scene('upcoming');
    for (const key of ['1', 'photo_1', ...bought.map((k) => `new_${k}`)]) await refund(d, key);
    await tab('cancelled');
    await d.scene('cancelled');
    await tab('upcoming');
    await d.scene('upcoming');
    await d.reset();
    await buy(d, 'singer');
    const bothHeld = await d.snapshot();
    await checkIn(d);
    await checkIn(d, await qrOf(d, 'new_singer'));
    await tab('ended');
    await d.scene('ended');
    await d.restore(bothHeld);
    await settleNoShow(d);
    await tab('ended');
    await d.scene('ended');
  },

  'm-ticket-detail': async (d) => {
    const open = async (k) => d.go(`/m/tickets/${await ticketOf(d, k)}`, STUDENT);
    await open('1');
    await d.frame('active-qr');
    await d.click('[data-interaction-id="m-ticket-refund"]');
    await d.overlay('refund-1');
    await d.click('dialog[open] .xj-btn--danger');
    await d.frame('refunded');
    await d.reset();
    await checkIn(d);
    await open('1');
    await d.frame('checked-in');
    await d.reset();
    await settleNoShow(d);
    await open('1');
    await d.frame('1-no_show');
    await open('checkedin');
    await d.frame('checkedin-checked_in');
    await open('refunded');
    await d.frame('refunded-refunded');
    await d.reset();
    await buy(d, 'singer');
    const held = await d.snapshot();
    await checkIn(d, await qrOf(d, 'new_singer'));
    await open('new_singer');
    await d.frame('new_singer-checked_in');
    await d.restore(held);
    await settleNoShow(d);
    await open('new_singer');
    await d.frame('new_singer-no_show');
    await d.reset();
    await allActsLive(d);
    for (const key of ['singer', 'marathon', 'hackathon', 'new']) await buy(d, key);
    for (const key of ['photo_1', 'new_singer', 'new_marathon', 'new_hackathon', 'new_new']) {
      await open(key);
      await d.frame(`${key}-active`);
      await d.click('[data-interaction-id="m-ticket-refund"]');
      await d.overlay(`refund-${key}`);
      await d.click('dialog[open] .xj-btn--danger');
      await d.frame(`${key}-refunded`);
    }
  },

  'm-org-dashboard': async (d) => {
    await d.go('/m/organizer', STUDENT);
    await d.frame('default');
    await d.click('[data-interaction-id="m-org-cancel-activity"]');
    await d.overlay('confirm-cancel');
    await publishNew(d);
    await d.go('/m/organizer', STUDENT);
    await d.scene('default');
    await approveActs(d);
    await d.go('/m/organizer', STUDENT);
    await d.scene('default');
    await d.clickAll('[data-interaction-id="m-org-toggle-shelf"]');
    await d.scene('default');
    for (;;) {
      if (!await d.has('[data-interaction-id="m-org-cancel-activity"]')) break;
      await d.click('[data-interaction-id="m-org-cancel-activity"]');
      await d.click('dialog[open] .xj-btn--danger');
    }
    await d.scene('default');
    await d.reset();
    await settleNoShow(d);
    await d.go('/admin/activities', ADMIN);
    await d.click('[data-interaction-id="adm-act-inspect"]');
    await d.fill('dialog[open] textarea', '缺少校内场地审批说明');
    await d.clickIn('dialog[open] .xj-dialog__footer', '', '.xj-btn--danger');
    await d.go('/m/organizer/publish', STUDENT);
    await d.click('[data-interaction-id="m-pub-draft"]');
    await d.go('/m/organizer', STUDENT);
    await d.scene('default');
  },

  'm-org-publish': async (d) => {
    await d.go('/m/organizer/publish', STUDENT);
    await d.frame('default');
    d.fact('new_title', await d.page.locator('[data-interaction-id="m-pub-form"]').inputValue());
    await d.click('[data-interaction-id="m-pub-tiers"]');
    await d.frame('multi-tier');
    await d.go('/m/organizer/publish', STUDENT);
    await d.click('[data-interaction-id="m-pub-draft"]');
    await d.frame('draft-saved');
    await d.go('/m/organizer/publish', STUDENT);
    await d.click('[data-interaction-id="m-pub-submit"]');
    await d.frame('submitted');
  },

  'm-org-checkin': async (d) => {
    const route = '/m/organizer/activity/act-singer/checkin';
    await d.go(route, STUDENT);
    await d.frame('checkin-ready');
    d.fact('singer_codes', await d.read((s) => s.tickets.filter((t) => t.activityId === 'act-singer' && t.status === 'active').map((t) => t.qrCode)));
    for (;;) {
      if (!await d.has('[data-pager-action="next"]:not([disabled])')) break;
      await d.click('[data-pager-action="next"]');
      await d.scene('checkin-ready');
    }
    await d.click('[data-checkin-tab="approval"]');
    await d.frame('approval');
    await d.click('[data-interaction-id="m-checkin-approve"]');
    await d.scene('approval');
    await d.click('[data-checkin-tab="noshow"]');
    await d.frame('noshow');
    await d.click('[data-interaction-id="m-checkin-settle-noshow"]');
    await d.overlay('confirm-noshow');
    await d.click('dialog[open] .xj-btn--danger');
    await d.scene('noshow');
    await d.click('[data-checkin-tab="scan"]');
    await d.scene('checkin-ready');
    await d.click('[data-checkin-tab="approval"]');
    await d.scene('approval');
    await d.reset();
    await checkIn(d);
    await d.scene('checkin-ready');
    await d.click('[data-interaction-id="m-checkin-scan"]');
    await d.scene('checkin-ready');
    await d.fill('.xj-input', 'XJ-UNKNOWN');
    await d.click('[data-interaction-id="m-checkin-scan"]');
    await d.scene('checkin-ready');
  },

  'm-messages': async (d) => {
    const tab = async (name) => { await d.go('/m/messages', STUDENT); await d.click(`[data-msg-tab="${name}"]`); };
    const tabs = ['notifications', 'chats', 'announcements'];
    for (const name of tabs) { await tab(name); await d.frame(name); }
    const levels = ['important', 'warning', 'info'];
    for (const [i, level] of levels.entries()) {
      await d.reset();
      await announce(d, level, i + 1);
      await tab('announcements');
      await d.scene('announcements');
    }
    await d.go('/m/messages', STUDENT);
    await d.click('[data-mark-all-read]');
    for (const name of tabs) { await tab(name); await d.scene(name); }
    await d.go('/admin/announcements', ADMIN);
    while (await d.has('[data-interaction-id="adm-ann-archive"]')) {
      await d.click('[data-interaction-id="adm-ann-archive"]');
      if (await d.has('[data-confirm-archive]')) await d.click('[data-confirm-archive]');
    }
    await tab('announcements');
    await d.scene('announcements');
  },

  'm-chat': async (d) => {
    await d.go('/m/messages/chat/thread-photo-1', STUDENT);
    await d.frame('default');
    await d.fill('[data-chat-input]', '示例私信内容');
    await d.click('[data-interaction-id="m-chat-send"]');
    await d.scene('default');
    await d.go('/m/activity/act-singer', STUDENT);
    await d.click('[data-interaction-id="m-detail-chat"]');
    await d.settle();
    await d.frame('new-thread');
    await d.fill('[data-chat-input]', '示例私信内容');
    await d.click('[data-interaction-id="m-chat-send"]');
    await d.scene('new-thread');
  },

  'm-youth-points': async (d) => {
    await d.go('/m/points', STUDENT);
    await d.frame('mall');
    await d.click('[data-interaction-id="m-pts-redeem-merch"]');
    await d.frame('insufficient-blocked');
    await d.click('[data-points-tab="ledger"]');
    await d.go('/m/points', STUDENT);
    await d.click('[data-points-tab="ledger"]');
    await d.frame('ledger');
    const both = async () => {
      await d.go('/m/points', STUDENT); await d.scene('mall');
      if (await d.has('[data-interaction-id="m-pts-redeem-merch"]')) {
        await d.click('[data-interaction-id="m-pts-redeem-merch"]');
        if (await d.has('[data-points-error]')) await d.scene('insufficient-blocked');
      }
      await d.go('/m/points', STUDENT); await d.click('[data-points-tab="ledger"]'); await d.scene('ledger');
    };
    await redeem(d, 'item-coupon-10'); await redeem(d, 'item-coupon-10');
    await both();
    await d.reset();
    await d.go('/m/activity/act-singer/checkout', STUDENT);
    await d.click('[data-interaction-id="m-checkout-coupon"]');
    await d.click('[data-interaction-id="m-checkout-pay"]');
    await d.click('[data-checkout-confirm-pay]');
    await both();
    await d.reset();
    await redeem(d, 'item-priority-pass');
    await both();
    await d.reset();
    await checkIn(d); await review(d);
    await d.go('/m/points', STUDENT);
    await d.click('[data-interaction-id="m-pts-redeem-merch"]');
    await d.scene('mall');
    await d.click('[data-points-tab="ledger"]'); await d.scene('ledger');
    const audit = async (approve) => {
      await d.go('/admin/points', ADMIN);
      await d.click('[data-points-admin-tab="redemption-audit"]');
      await d.clickIn('tr', '陈星河', approve ? '[data-interaction-id="adm-pts-redeem-approve"]' : '[data-rp-action="redemption-reject"]');
      if (!approve) await d.click('dialog[open] .xj-btn--danger');
      await d.go('/m/points', STUDENT);
      await d.scene('mall');
      await d.click('[data-points-tab="ledger"]'); await d.scene('ledger');
    };
    const pending = await d.snapshot();
    await audit(true);
    await d.restore(pending);
    await audit(false);
  },

  'm-profile': async (d) => {
    const tab = async (name) => { await d.go('/m/profile', STUDENT); await d.click(`[data-profile-tab="${name}"]`); };
    for (const name of ['verified-student', 'favorites', 'credit-log']) { await tab(name); await d.frame(name); }
    await allActsLive(d);
    for (const key of ALL_ACTS) {
      if (key === 'ai_talk') continue;
      await d.go(`/m/activity/${await actId(d, key)}`, STUDENT);
      await d.click('[data-interaction-id="m-detail-favorite"]');
    }
    await tab('favorites');
    await d.scene('favorites');
    while (await d.has('[data-rp-action="unfavorite"]')) await d.click('[data-rp-action="unfavorite"]');
    await d.scene('favorites');
    await d.reset();
    await d.go('/admin/users', ADMIN);
    await d.clickIn('tr', '陈星河', '[data-interaction-id="adm-usr-ban"]');
    await d.click('[data-confirm-ban]');
    for (const name of ['verified-student', 'favorites', 'credit-log']) { await tab(name); await d.scene(name); }
    await d.reset();
    await checkIn(d);
    await tab('credit-log'); await d.scene('credit-log');
    await d.reset();
    await settleNoShow(d);
    await tab('credit-log'); await d.scene('credit-log');
  },

  'm-review': async (d) => {
    const go = async (k, user = STUDENT) => d.go(`/m/activity/${await actId(d, k)}/review`, user);
    const album = () => d.click('[data-review-tab="highlight-album"]');
    await go('ai_talk');
    await d.frame('submit-review');
    await d.click('.xj-star-btn');
    await d.click('[data-rp-toggle="review_photo_1"]');
    for (let i = 1; i <= 6; i++) await d.click(`[data-rp-toggle="review_tag_${i}"]`);
    await d.scene('submit-review');
    await d.click('[data-rp-toggle="review_photo_2"]');
    await d.click('[data-rp-toggle="review_photo_3"]').catch(() => {});
    await d.click('[data-rp-toggle="review_photo_4"]').catch(() => {});
    await d.scene('submit-review');
    await album();
    await d.frame('highlight-album');
    await d.click('[data-interaction-id="m-rev-album-share"]');
    await d.overlay('album-share');
    await go('ai_talk');
    await d.fill('[data-review-input="comment"]', '示例评价正文');
    await d.click('[data-interaction-id="m-rev-submit"]');
    await d.frame('ai_talk-reviewed');
    await allActsLive(d);
    for (const key of ['singer', 'photo', 'marathon', 'cat_diary', 'hackathon', 'new']) {
      await go(key);
      await d.frame(`${key}-locked`);
      await album();
      await d.frame(`${key}-album`);
    }
    await go('singer', 'u-org-photo');
    await d.frame('singer-org');
    await d.fill('[data-reply-input]', '示例回复内容');
    await d.click('[data-interaction-id="m-rev-org-reply"]');
    await d.scene('singer-org');
    await d.reset();
    await checkIn(d);
    await go('singer');
    await d.frame('singer-eligible');
    await d.fill('[data-review-input="comment"]', '示例评价正文');
    await d.click('[data-interaction-id="m-rev-submit"]');
    await d.frame('singer-reviewed');
  },

  'admin-dashboard': async (d) => {
    await d.go('/admin/dashboard', ADMIN);
    await d.frame('default');
    for (const r of ['7d', '30d', 'semester']) { await d.click(`[data-dash-range="${r}"]`); await d.scene('default'); }
  },

  'admin-users': async (d) => {
    const frames = ['student-audit', 'org-audit'];
    const open = async (f) => { await d.go('/admin/users', ADMIN); await d.click(`[data-audit-tab="${f}"]`); };
    for (const f of frames) {
      await open(f);
      await d.frame(f);
      for (const arg of await d.args('[data-rp-action="user-inspect"]')) {
        await open(f);
        await d.click(`[data-rp-action="user-inspect"][data-rp-arg="${arg}"]`);
        await d.overlay(`user-${arg}`);
      }
    }
    await open('student-audit');
    await d.click('[data-interaction-id="adm-usr-ban"].xj-btn--danger');
    await d.overlay('confirm-ban');
    const pending = await d.snapshot();
    for (const f of frames) {
      for (const arg of (await open(f), await d.args('[data-interaction-id="adm-usr-approve"]'))) {
        await open(f);
        await d.click(`[data-rp-action="user-inspect"][data-rp-arg="${arg}"]`);
        await d.fill('dialog[open] textarea', '材料照片模糊，请重新上传');
        await d.click('dialog[open] .xj-dialog__footer .xj-btn--danger');
      }
      await open(f); await d.scene(f);
      for (const arg of await d.args('[data-interaction-id="adm-usr-approve"]')) {
        await d.click(`[data-rp-action="user-inspect"][data-rp-arg="${arg}"]`);
        await d.overlayScene(`user-${arg}`);
        await open(f);
      }
    }
    await d.restore(pending);
    await d.go('/m/auth/verify', NEWCOMER);
    await d.click('[data-interaction-id="m-auth-submit"]');
    await open('student-audit'); await d.scene('student-audit');
    for (const f of frames) {
      await open(f);
      const args = await d.args('[data-interaction-id="adm-usr-approve"]');
      await d.clickAll('[data-interaction-id="adm-usr-approve"]');
      while (await d.has('[data-interaction-id="adm-usr-ban"].xj-btn--danger')) {
        await d.click('[data-interaction-id="adm-usr-ban"].xj-btn--danger');
        await d.click('[data-confirm-ban]');
      }
      await d.scene(f);
      for (const arg of args) {
        await open(f);
        await d.click(`[data-rp-action="user-inspect"][data-rp-arg="${arg}"]`);
        await d.overlayScene(`user-${arg}`);
      }
      await open(f);
      while (await d.has('[data-interaction-id="adm-usr-ban"]:not(.xj-btn--danger)')) await d.click('[data-interaction-id="adm-usr-ban"]:not(.xj-btn--danger)');
      await d.scene(f);
    }
  },

  'admin-activities': async (d) => {
    await d.go('/admin/activities', ADMIN);
    await d.frame('pending-list');
    await d.click('[data-interaction-id="adm-act-force-cancel"]');
    await d.overlay('confirm-cancel');
    await publishNew(d);
    await d.go('/admin/activities', ADMIN);
    const everyPage = async (fn) => {
      await d.go('/admin/activities', ADMIN);
      for (;;) {
        await fn();
        if (!await d.has('[data-pager-action="next"]:not([disabled])')) break;
        await d.click('[data-pager-action="next"]');
      }
    };
    const keys = new Set();
    await everyPage(async () => {
      await d.scene('pending-list');
      const onPage = await d.keys('[data-rp-repeater-item]');
      for (const key of onPage) {
        if (keys.has(key)) continue;
        keys.add(key);
        await d.click(`[data-rp-repeater-item="${key}"] [data-interaction-id="adm-act-inspect"]`);
        await d.overlay(key === 'hackathon' ? 'detail-drawer' : `drawer-${key}`);
        await d.click('dialog[open] [aria-label^="关闭"]');
      }
    });
    const drawers = async (status, only) => everyPage(async () => {
      await d.scene('pending-list');
      for (const key of await d.keys('[data-rp-repeater-item]')) {
        if (!only.includes(key)) continue;
        await d.click(`[data-rp-repeater-item="${key}"] [data-interaction-id="adm-act-inspect"]`);
        await d.overlay(`drawer-${key}-${status}`);
        await d.click('dialog[open] [aria-label^="关闭"]');
      }
    });
    const pending = await d.snapshot();
    for (const title of ['极客松', '光影交流夜']) {
      await d.go('/admin/activities', ADMIN);
      await d.clickIn('tr', title, '[data-interaction-id="adm-act-inspect"]');
      await d.fill('dialog[open] textarea', '缺少校内场地审批说明');
      await d.click('dialog[open] .xj-dialog__footer .xj-btn--danger');
    }
    await drawers('rejected', ['hackathon', 'new']);
    await d.restore(pending);
    await approveActs(d);
    await drawers('published', ['hackathon', 'new']);
    for (const key of ALL_ACTS) await forceCancel(d, key);
    await drawers('cancelled', ALL_ACTS);
    await d.reset();
    d.fact('cancel_impact', {});
    for (const key of Object.keys(ACT).filter((k) => k !== 'hackathon')) {
      await forceCancel(d, key);
      const n = await d.read((s, id) => s.refunds.filter((r) => r.activityId === id && r.source === 'activity_cancel').length, ACT[key]);
      d.facts.cancel_impact[key] = n;
    }
    await everyPage(() => d.scene('pending-list'));
  },

  'admin-orders': async (d) => {
    const open = async (f) => { await d.go('/admin/orders', ADMIN); await d.click(`[data-orders-tab="${f}"]`); };
    for (const f of ['orders', 'refunds', 'complaints']) { await open(f); await d.frame(f); }
    await open('orders');
    for (;;) {
      if (!await d.has('[data-pager-action="next"]:not([disabled])')) break;
      await d.click('[data-pager-action="next"]');
      await d.scene('orders');
    }
    await open('refunds');
    await d.click('[data-refund-filter="activity_cancel"]');
    await d.scene('refunds');
    for (const arg of (await open('complaints'), await d.args('[data-interaction-id="adm-ord-complaint"]'))) {
      await d.click(`[data-interaction-id="adm-ord-complaint"][data-rp-arg="${arg}"]`);
      await d.overlay(`complaint-${arg}`);
      await d.click('dialog[open] [aria-label^="关闭"]');
    }
    const base = await d.snapshot();
    for (const button of ['[data-confirm-complaint]', '.xj-dialog__footer .xj-btn--danger']) {
      await d.restore(base);
      await open('refunds');
      await d.click(button.includes('confirm') ? '[data-interaction-id="adm-ord-refund-resolve"]' : '[data-rp-action="refund-reject"]');
      await d.scene('refunds');
      await open('complaints');
      for (const arg of await d.args('[data-interaction-id="adm-ord-complaint"]')) {
        await d.click(`[data-interaction-id="adm-ord-complaint"][data-rp-arg="${arg}"]`);
        await d.click(`dialog[open] ${button}`);
      }
      await d.scene('complaints');
    }
    // 新购票、退票、签到、爽约产生的订单与退款行
    await d.restore(base);
    await allActsLive(d);
    const bought = ['singer', 'marathon', 'hackathon', 'new'];
    for (const key of bought) await buy(d, key);
    await open('orders'); await d.scene('orders');
    for (const key of ['1', 'photo_1', ...bought.map((k) => `new_${k}`)]) await refund(d, key);
    for (const f of ['orders', 'refunds']) { await open(f); await d.scene(f); }
    await d.reset();
    for (const key of ['singer', 'photo']) await forceCancel(d, key);
    await open('refunds');
    await d.scene('refunds', { only: ['1', 'photo_1'], tag: 'batch' });
    await d.reset();
    await checkIn(d);
    await open('orders'); await d.scene('orders');
    await d.reset();
    await settleNoShow(d);
    await open('orders'); await d.scene('orders');
  },

  'admin-points': async (d) => {
    const open = async (f) => { await d.go('/admin/points', ADMIN); await d.click(`[data-points-admin-tab="${f}"]`); };
    for (const f of ['rules-config', 'redemption-audit']) { await open(f); await d.frame(f); }
    await d.click('[data-rp-action="redemption-reject"]');
    await d.overlay('reject-1');
    await d.click('dialog[open] .xj-btn--danger');
    await d.scene('redemption-audit');
    await d.reset();
    await checkIn(d); await review(d);
    await redeem(d, 'item-canvas-bag').catch(() => {});
    if (!await d.read((s) => s.redemptions.some((r) => !/-seed-/.test(r.id)))) {
      await d.go('/m/points', STUDENT); await d.click('[data-interaction-id="m-pts-redeem-merch"]');
    }
    await open('rules-config'); await d.scene('rules-config');
    await open('redemption-audit'); await d.scene('redemption-audit');
    await d.clickIn('tr', '陈星河', '[data-rp-action="redemption-reject"]');
    await d.overlay('reject-merch');
    await d.click('dialog[open] .xj-btn--danger');
    await d.scene('redemption-audit');
    await d.click('[data-interaction-id="adm-pts-redeem-approve"]');
    await d.scene('redemption-audit');
    await d.reset();
    await redeem(d, 'item-coupon-10');
    await open('rules-config'); await d.scene('rules-config');
    await open('redemption-audit'); await d.scene('redemption-audit');
    await d.reset();
    await d.go('/m/points', STUDENT); await d.click('[data-interaction-id="m-pts-redeem-priority"]');
    await open('rules-config'); await d.scene('rules-config');
    await open('redemption-audit'); await d.scene('redemption-audit');
    await d.reset();
    await checkIn(d); await review(d);
    await d.go('/m/points', STUDENT); await d.click('[data-interaction-id="m-pts-redeem-merch"]');
    await open('redemption-audit');
    const waiting = await d.snapshot();
    await d.clickIn('tr', '陈星河', '[data-rp-action="redemption-reject"]');
    await d.click('dialog[open] .xj-btn--danger');
    await open('rules-config'); await d.scene('rules-config');
    await d.restore(waiting);
    await open('redemption-audit');
    await d.clickIn('tr', '陈星河', '[data-interaction-id="adm-pts-redeem-approve"]');
    await d.scene('redemption-audit');
    await open('rules-config');
    await d.fill('[data-interaction-id="adm-pts-ledger"]', '不存在的关键词');
    await d.scene('rules-config');
  },

  'admin-announcements': async (d) => {
    await d.go('/admin/announcements', ADMIN);
    await d.frame('default');
    await d.click('[data-interaction-id="adm-ann-archive"]');
    await d.overlay('confirm-archive');
    await d.click('[data-confirm-archive]');
    await d.scene('default');
    for (const [i, level] of ['important', 'warning', 'info'].entries()) { await announce(d, level, i + 1); await d.scene('default'); }
  },

  'spec-design-tokens': async (d) => {
    await d.go('/spec/design-tokens', STUDENT);
    await d.frame('default');
    await d.click('[data-interaction-id="spec-tok-copy"]');
    await d.scene('default');
  },

  'spec-global-interactions': async (d) => {
    await d.go('/spec/global-interactions', STUDENT);
    await d.frame('default');
    await d.click('[data-spec-bp="admin"]');
    await d.scene('default');
    for (const tab of ['guards', 'feedback', 'states']) {
      await d.click(`[data-spec-tab="${tab}"]`);
      await d.frame(`tab-${tab}`);
      if (tab === 'guards') {
        await d.click('[data-spec-demo="toggle-ban-banner"]');
        await d.scene('tab-guards');
        await d.click('[data-spec-demo="open-auth-modal"]');
        await d.overlay('spec-auth');
        await d.click('dialog[open] [aria-label^="关闭"]');
        await d.click('[data-spec-demo="open-destructive-modal"]');
        await d.overlay('spec-destructive');
        await d.click('dialog[open] [aria-label^="关闭"]');
      }
      if (tab === 'feedback') {
        await d.click('[data-spec-demo="toggle-loading"]');
        await d.scene('tab-feedback');
        await d.click('[data-spec-demo="trigger-popover"]');
        await d.overlay('spec-popover');
        await d.click('[popover]:popover-open [aria-label^="关闭"]');
      }
    }
  },
};

/**
 * 不单独占一个面板状态的规范画面：由筛选动作或变量在同一画面内实现。
 */
export const RUNTIME_STATES = {
  'm-search': { empty: { kind: 'empty', list: 'search_results' } },
  'm-home': { 'category-filtered': { kind: 'filter', repeater: 'home_activities' } },
  'm-org-checkin': {
    'checkin-success': { kind: 'variable', variable: 'scan_result', value: 'success' },
    'duplicate-rejected': { kind: 'variable', variable: 'scan_result', value: 'duplicate-rejected' },
  },
};
export const OVERLAY_STATES = {
  'm-activity-detail': ['unverified-modal'],
  'm-checkout': ['payment-modal'],
  'admin-activities': ['detail-drawer'],
};
