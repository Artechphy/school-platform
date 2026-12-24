/**
 * 每个可点控件、每个页面载入时的业务规则。
 * 写入类操作统一走 withWriteGuard：封禁拦截 → 二次确认（高风险操作走浮层）→ 变量运算 → 界面随变量更新。
 *
 * 规则里用到的几个简写动作，由 compile-rp1.mjs 展开成原生动作：
 *   toast 轻提示   go 跳页   frame 切换画面   open/close 打开与关闭浮层   panel 切换小面板
 */
import {
  ACT_KEYS, ANN_SLOTS, CATEGORIES, CHAT_SLOTS, COSTS, CREDIT, FILTER_OPTIONS, INTERESTS, LEDGER_ITEMS, PAGE_SIZE, TICKETS, USERS, USER_NAMES,
  T, add, and, cat, eq, findAll, ge, gt, has, it, lt, mul, ne, num, or, set, sub, v, w,
} from './rp-model.mjs';

export const toast = (text) => ({ do: 'toast', text });
export const go = (page) => ({ do: 'go', page });
export const frame = (id) => ({ do: 'frame', id });
export const open = (id) => ({ do: 'open', id });
export const close = { do: 'close' };
export const cases = (...list) => ({ cases: list.filter(Boolean).map(([label, when, actions]) => ({ label, when, actions: [actions].flat(3) })) });

const asCases = (event) => (event.cases ? event.cases : [{ label: '执行操作', when: null, actions: [event].flat(3) }]);
/** 任何写入前先查封禁；verified 再要求完成学生认证。 */
export const withWriteGuard = (event, { verified } = {}) => ({
  cases: [
    { label: '账号已封禁：拦截写入', when: eq(v('user_banned'), 1), actions: [toast('账号已被封禁，暂时无法操作')] },
    ...(verified ? [{ label: '未认证：引导学生认证', when: eq(v('user_verified'), 0), actions: [verified].flat() }] : []),
    ...asCases(event),
  ],
});
/** 按实体逐一展开分支。 */
const each = (expr, keys, make) => keys.map((k) => [`${k}`, eq(expr, k), make(k)]);

const NAV_TEXT = {
  返回首页: 'm-home', 先逛逛首页活动: 'm-home', 去首页报名活动: 'm-home', 查看首页推荐: 'm-home', 进入首页: 'm-home', 去首页逛逛: 'm-home', 去发现活动: 'm-home',
  返回移动端首页: 'm-home', 身份认证: 'm-auth-verify', 前往身份认证: 'm-auth-verify', 前往学生认证: 'm-auth-verify', 兴趣标签: 'm-interests',
  返回活动详情: 'm-activity-detail', 返回我的票券: 'm-tickets', 进入我的票券: 'm-tickets', 查看我的票券: 'm-tickets', 查看电子票详情: 'm-ticket-detail',
  返回组织工作台: 'm-org-dashboard', 查看组织工作台: 'm-org-dashboard', 返回消息中心: 'm-messages', 查看审核通知: 'm-messages', 查看审核进度: 'm-messages',
};
export const ROUTE_PAGES = {
  '/m/home': 'm-home', '/m/search': 'm-search', '/m/organizer/publish': 'm-org-publish', '/m/messages': 'm-messages', '/m/profile': 'm-profile',
  '/m/auth/verify': 'm-auth-verify', '/admin/dashboard': 'admin-dashboard', '/admin/users': 'admin-users', '/admin/activities': 'admin-activities',
  '/admin/orders': 'admin-orders', '/admin/points': 'admin-points', '/admin/announcements': 'admin-announcements',
  '/spec/design-tokens': 'spec-design-tokens', '/spec/global-interactions': 'spec-global-interactions',
};
const CLOSE_TEXT = new Set(['取消', '关闭', '保留活动', '暂不退票', '暂不认证', '取消支付']);
const SEED_CODE = 'XJ-SINGER-SEED01';
const PEND_CODE = 'XJ-SINGER-PEND01';
const QUICK_REPLIES = ['请问活动当天的具体集合地点和签到时间是？', '如果临时有课不能参加，最晚几点前可以退票？'];

export function createRules(model, ir) {
  const { acts, setOrg, setTicket, setOption, setHomeCategory, cancelActivity, buyTicket, refundTicket, chooseTier, startCheckout, keywordHits, quota } = model;
  const pageOf = (id) => ir.pages.find((p) => p.page_id === id);
  const hasFrame = (page, id) => Boolean(pageOf(page)?.frames.some((f) => f.id === id));
  const titleOf = (k) => (k === 'new' ? v('new_title') : acts[k].title);
  const interestOf = (name) => Object.entries(INTERESTS).find(([, label]) => label === name)?.[0];
  const interestsHit = (k) => Object.entries(INTERESTS).filter(([, name]) => [acts[k].category, acts[k].title, acts[k].organizer].some((t) => t.includes(name))).map(([id]) => id);
  const showActivity = (k) => [set('selected_activity', k), go('m-activity-detail')];

  // ======== 同一页内按业务状态选择画面 ========
  const reviewChoices = [
    ['精彩回顾相册 · AI 讲座', and(eq(v('review_tab'), 'album'), eq(v('selected_activity'), 'ai_talk')), 'highlight-album'],
    ...ACT_KEYS.filter((k) => k !== 'ai_talk').map((k) => [`精彩回顾相册 · ${k}`, and(eq(v('review_tab'), 'album'), eq(v('selected_activity'), k)), `${k}-album`]),
    ['AI 讲座已评价', and(eq(v('selected_activity'), 'ai_talk'), eq(v('reviewed_ai_talk'), 1)), 'ai_talk-reviewed'],
    ['AI 讲座待评价', eq(v('selected_activity'), 'ai_talk'), 'submit-review'],
    ['歌手大赛已评价', and(eq(v('selected_activity'), 'singer'), eq(v('reviewed_singer'), 1)), 'singer-reviewed'],
    ['歌手大赛已签到', and(eq(v('selected_activity'), 'singer'), ge(add(v('tc_1'), v('tc_new_singer')), 1)), 'singer-eligible'],
    ...ACT_KEYS.filter((k) => k !== 'ai_talk').map((k) => [`${k} 未签到`, eq(v('selected_activity'), k), `${k}-locked`]),
  ];
  const ticketFrame = (k, status) => ({ '1-active': 'active-qr', '1-checked_in': 'checked-in', '1-refunded': 'refunded' }[`${k}-${status}`] || `${k}-${status}`);
  const ticketChoices = Object.keys(TICKETS).flatMap((k) => Object.entries({ active: 'ta', checked_in: 'tc', refunded: 'tr', no_show: 'tn' })
    .filter(([status]) => hasFrame('m-ticket-detail', ticketFrame(k, status)))
    .map(([status, flag]) => [`${k} · ${status}`, and(eq(v('selected_ticket'), k), eq(v(`${flag}_${k}`), 1)), ticketFrame(k, status)]));
  const chatStates = (thread, frameId) => Array.from({ length: CHAT_SLOTS + 1 }, (_, n) => [
    `${thread === 'photo' ? '外拍沙龙' : '其他活动'}会话 · 已发 ${n} 条`,
    and(eq(v('chat_thread'), thread), n === CHAT_SLOTS ? ge(v(`chat_sent_${thread}`), n) : eq(v(`chat_sent_${thread}`), n)), frameId, [{ do: 'panel', id: 'chat_scroll', frame: frameId, state: `s${n}` }]]);
  const detailFrame = (k) => ({ singer: 'available', photo: 'full-waitlist' }[k] || `act-${k}`);
  const checkoutFrame = (k) => (k === 'singer' ? 'ticket-select' : `select-${k}`);
  const CHOICES = {
    'm-login': [['当前账号已封禁', eq(v('user_banned'), 1), 'banned-blocked'], ['正常登录页', null, 'default']],
    'm-auth-verify': [
      ['已通过认证', eq(v('user_verified'), 1), 'verified'],
      ['材料审核中', eq(v('verify_unverified'), 'pending'), 'pending'],
      ['已上传材料', eq(v('auth_uploaded'), 1), 'uploaded'],
      ['未提交认证', null, 'unverified'],
    ],
    'm-activity-detail': ACT_KEYS.map((k) => [acts[k].title, eq(v('selected_activity'), k), detailFrame(k)]),
    'm-checkout': ['singer', 'ai_talk', 'marathon', 'hackathon', 'new'].map((k) => [acts[k].title, eq(v('selected_activity'), k), checkoutFrame(k), startCheckout(k)]),
    'm-tickets': ['upcoming', 'ongoing', 'waitlisted', 'ended', 'cancelled'].map((t) => [t, eq(v('ticket_tab'), t), t]),
    'm-ticket-detail': ticketChoices,
    'm-chat': [...chatStates('photo', 'default'), ...chatStates('other', 'new-thread')],
    'm-review': reviewChoices,
  };
  const choose = (page, extra = []) => cases(...CHOICES[page].map(([label, when, id, more = []]) => [label, when, [frame(id), ...more, ...extra]]));

  // ======== 中继器：跨页改动在载入时写回数据行 ========
  const rowUpdate = (rep, key, values, extra) => ({ type: 'data-update', target: { ref: rep }, where: and(eq(it('id'), key), extra ? [extra] : []), set: values });
  const REPEATERS = {
    home_activities: () => [
      ...ACT_KEYS.map((k) => {
        // 命中任一兴趣即加分：1 - Π(1 - 是否选中)。
        const hits = k === 'new'
          ? CATEGORIES.slice(1).flatMap((name, i) => { const id = interestOf(name); return id ? [mul(v(`new_cat_${i + 1}`), v(`interest_${id}`))] : []; })
          : interestsHit(k).map((id) => v(`interest_${id}`));
        const matched = hits.length ? sub(1, mul(...hits.map((x) => sub(1, x)))) : 0;
        return rowUpdate('home_activities', k, {
          status: v(`org_${k}`), score: add(mul(matched, 10000), acts[k].heat),
          enrolled: cat('已报名 ', T(model.occupied(k)), `/${quota(k)}`),
          ...(k === 'new' ? { title: v('new_title'), category: v('new_category'), location: v('new_location'), start: v('new_start'), startnum: startOfNew } : {}),
        });
      }),
      homeFilter(), { type: 'data-sort', target: { ref: 'home_activities' }, column: 'score', direction: 'descending' },
    ],
    admin_activities: () => [
      ...ACT_KEYS.map((k) => rowUpdate('admin_activities', k, {
        status: v(`org_${k}`), quota: cat('已占 ', T(model.occupied(k)), ` / ${quota(k)}`),
        ...(k === 'new' ? { title: v('new_title'), category: v('new_category'), location: v('new_location'), start: v('new_start') } : {}),
      })),
      activityFilter(), { type: 'data-sort', target: { ref: 'admin_activities' }, column: 'ord', direction: 'descending' },
    ],
    admin_orders: () => [
      ...Object.entries(TICKETS).flatMap(([k, t]) => Object.entries({ active: 'ta', checked_in: 'tc', refunded: 'tr', no_show: 'tn' })
        .filter(([status]) => status !== t.status && (k !== 'checkedin' && k !== 'refunded') && !(k === 'photo_1' && /checked_in|no_show/.test(status)))
        .map(([status, flag]) => rowUpdate('admin_orders', k, { status, amount: cat('¥', T(v(`paid_${k}`))) }, eq(v(`${flag}_${k}`), 1)))),
      ...ACT_KEYS.filter((k) => k !== 'new').map((k) => ({
        type: 'data-update', target: { ref: 'admin_orders' },
        where: and(eq(it('activity_key'), k), eq(it('status'), 'active'), eq(v(`cn_${k}`), 1)), set: { status: 'refunded' },
      })),
      { type: 'data-update', target: { ref: 'admin_orders' }, where: and(eq(it('activity_key'), 'singer'), eq(it('status'), 'active'), eq(v('ed_singer'), 1)), set: { status: 'no_show' } },
      rowUpdate('admin_orders', 'new_new', { activity: v('new_title') }),
      orderFilter(),
    ],
    admin_announcements: () => [
      ...['1', '2'].map((k) => rowUpdate('admin_announcements', k, { status: 'archived' }, eq(v(`ann_on_${k}`), 0))),
    ],
  };
  // 「2026-12-24 18:30」去掉分隔符后按数字比较先后。
  const strip = (text, ch) => ({ fn: 'remove', args: [text, ch] });
  const startOfNew = num(['-', '-', ' ', ':'].reduce(strip, v('new_start')));
  const homeFilter = () => ({
    type: 'data-filter', target: { ref: 'home_activities' }, name: 'by_category',
    where: and(eq(it('status'), 'published'), or(eq(v('home_category'), '全部'), eq(it('category'), v('home_category')))),
  });
  const activityFilter = () => ({
    type: 'data-filter', target: { ref: 'admin_activities' }, name: 'by_status',
    where: and(ne(it('status'), 'none'), or(eq(v('act_filter'), 'all'), eq(it('status'), v('act_filter')))),
  });
  const orderFilter = () => ({
    type: 'data-filter', target: { ref: 'admin_orders' }, name: 'by_status',
    where: and(ne(it('status'), 'none'), or(eq(v('order_filter'), 'all'), eq(it('status'), v('order_filter')))),
  });
  const annRow = (n) => ({
    id: n, title: v(`ann_title_${n}`), content: v(`ann_text_${n}`), level: v(`ann_level_${n}`), status: 'published',
    author: '校团委管理员', time: '2026-12-08 10:00', ord: 10 + ANN_SLOTS.indexOf(n),
  });
  const addAnn = (n) => ({ type: 'data-add', target: { ref: 'admin_announcements' }, rows: [annRow(n)] });
  const annSort = { type: 'data-sort', target: { ref: 'admin_announcements' }, column: 'ord', direction: 'descending' };

  // ======== 页面载入 ========
  const load = (page) => {
    const pre = [];
    if (page === 'm-home') pre.push(...setHomeCategory('全部'), set('home_sort', 'interest'), { do: 'sync', rep: 'home_activities' });
    if (page === 'm-search') pre.push(...clearSearch());
    if (page === 'admin-activities') pre.push(...setOption('act_filter', 'all'), set('admin_activities_page', 1), ...REPEATERS.admin_activities());
    if (page === 'admin-orders') pre.push(...setOption('order_filter', 'all'), ...setOption('refund_filter', 'all'), set('admin_order_rows_page', 1), frame('orders'), { do: 'sync', rep: 'admin_orders' });
    if (page === 'admin-points') {
      pre.push(...LEDGER_ITEMS.map((k) => set(`ledger_kw_hit_${k}`, 1)), frame('rules-config'),
        ...RULE_FIELDS.map(([field, name]) => ({ type: 'set-text', target: { ref: 'inp', field, frame: 'rules-config' }, text: T(v(name)) })));
    }
    if (page === 'm-org-checkin') pre.push(set('scan_result', 'ready'), set('checkin_roster_page', 1), frame('checkin-ready'));
    if (page === 'm-messages') pre.push(frame('notifications'));
    if (page === 'm-youth-points') pre.push(frame('mall'));
    if (page === 'm-profile') pre.push(frame('verified-student'));
    if (page === 'm-org-publish') pre.push(frame('default'));
    if (page === 'admin-users') pre.push(frame('student-audit'));
    if (page === 'spec-global-interactions') pre.push(frame('default'));
    if (page === 'spec-design-tokens') pre.push(set('token_copied', 0));
    if (page === 'admin-announcements') {
      pre.push(set('admin_announcements_page', 1), ...REPEATERS.admin_announcements());
      const slots = (n) => ANN_SLOTS.slice(0, n).map((s) => [addAnn(s)]);
      return cases(...[0, 1, 2, 3].map((n) => [`已发布 ${n} 条新公告`, eq(v('ann_seq'), n), [...slots(n), ...pre,
        ...ANN_SLOTS.slice(0, n).map((s) => rowUpdate('admin_announcements', s, { status: 'archived' }, eq(v(`ann_on_${s}`), 0))), annSort]]));
    }
    if (CHOICES[page]) return choose(page, pre);
    return pre.length ? pre : null;
  };
  const RULE_FIELDS = [['checkin', 'rule_checkin'], ['review', 'rule_review'], ['invite_friend', 'rule_invite_friend'],
    ['publish_quality_activity', 'rule_publish_quality_activity'], ['validityDays', 'rule_validity']];

  // ======== 搜索 ========
  const SEARCH = { search_time: 'time', search_location: 'location', search_price: 'price' };
  const searchOption = (name, value) => {
    if (!SEARCH[name]) return [set(name, value)];
    const base = { search_time: 'all', search_location: 'all', search_price: 'all', search_sort: 'heat', [name]: value };
    const row = model.search.search_all.rows.find((r) => Object.entries(base).every(([k, x]) => r[k] === x));
    return [set(name, value), ...ACT_KEYS.map((k) => set(`hit_${SEARCH[name]}_${k}`, row.order.includes(k) ? 1 : 0))];
  };
  const haystacks = () => Object.fromEntries(Object.entries(model.search.search_all.haystack).map(([id, text]) => {
    const key = /^act-\d{10,}/.test(id) ? 'new' : id.replace(/^act-(pending-)?/, '').replace(/-/g, '_');
    return [key, key === 'new' ? cat({ fn: 'lower', args: [v('new_title')] }, ` ${text}`) : text];
  }));
  const searchKeyword = (input) => {
    const hits = keywordHits('hit_kw', haystacks(), input);
    return cases(['关键词为空：恢复全部', eq(input, ''), [set('search_kw', ''), ...hits.empty]], ['按关键词筛选', null, [set('search_kw', input), ...hits.typed]]);
  };
  const clearSearch = () => [
    ...['search_time', 'search_location', 'search_price'].flatMap((n) => searchOption(n, 'all')), set('search_sort', 'heat'), set('search_kw', ''),
    ...ACT_KEYS.map((k) => set(`hit_kw_${k}`, 1)), { type: 'set-text', target: { ref: 'inp_1' }, text: '' },
  ];

  // ======== 私信 ========
  const sendChat = (text) => {
    const perThread = (thread, frameId) => Array.from({ length: CHAT_SLOTS + 1 }, (_, n) => {
      const full = n === CHAT_SLOTS;
      const store = full
        ? [...Array.from({ length: CHAT_SLOTS - 1 }, (_x, i) => set(`chat_${thread}_${i + 1}`, v(`chat_${thread}_${i + 2}`))), set(`chat_${thread}_${CHAT_SLOTS}`, text)]
        : [set(`chat_${thread}_${n + 1}`, text)];
      return [`第 ${full ? `${n + 1} 条及以后` : n + 1} 条消息`, and(eq(v('chat_thread'), thread), full ? ge(v(`chat_sent_${thread}`), n) : eq(v(`chat_sent_${thread}`), n)), [
        ...store, set(`chat_sent_${thread}`, add(v(`chat_sent_${thread}`), 1)),
        ...(thread === 'photo' ? [set('chat_preview', cat('陈星河：', text))] : []),
        { do: 'panel', id: 'chat_scroll', frame: frameId, state: `s${Math.min(CHAT_SLOTS, n + 1)}` },
        { type: 'set-text', target: { ref: 'inp_1' }, text: '' }]];
    });
    return [...perThread('photo', 'default'), ...perThread('other', 'new-thread')];
  };

  // ======== 核销 ========
  const roster = `|${(pageOf('m-org-checkin')?.facts.singer_codes || []).filter((c) => c !== SEED_CODE).join('|')}|`;
  const newSingerCode = findRow('admin-orders', 'new_singer')?.values.code || 'XJ-SINGER-327';
  function findRow(page, key) {
    return pageOf(page)?.frames.flatMap((f) => findAll(f.body.root, (n) => n.kind === 'repeater')).flatMap((r) => r.rows).find((r) => r.key === key);
  }
  const awardCheckin = [
    set('award_checkin', add(mul(v('award_checkin'), v('ledger_checkin')), v('rule_checkin'))), set('ledger_checkin', 1),
    set('points_balance', add(v('points_balance'), v('rule_checkin'))),
    set('credit_score', add(v('credit_score'), CREDIT.bonus)),
  ];
  const scan = () => {
    const code = w('inp_1');
    const reject = (message) => [set('scan_result', 'error'), set('scan_message', message)];
    const duplicate = [set('scan_result', 'duplicate-rejected'), set('scan_message', cat('核销被拒绝：票码 ', code, ' 已于先前完成核销，青春值不会重复发放。'))];
    const success = (who) => [
      set('scan_result', 'success'), set('scan_message', cat(`核销成功：${who}（`, code, '）已签到，青春值 +', T(v('rule_checkin')))),
      set('checkin_active', sub(v('checkin_active'), 1)), set('checkin_done', add(v('checkin_done'), 1)),
    ];
    return withWriteGuard(cases(
      ['未输入票码', eq(code, ''), reject('请输入或扫描电子票核销码。')],
      ['陈星河重复核销', and(eq(code, SEED_CODE), eq(v('tc_1'), 1)), duplicate],
      ['陈星河核销成功', and(eq(code, SEED_CODE), eq(v('ta_1'), 1)), [...success('陈星河'), ...setTicket('1', 'checked_in'), ...awardCheckin]],
      ['新购票重复核销', and(eq(code, newSingerCode), eq(v('tc_new_singer'), 1)), duplicate],
      ['新购票核销成功', and(eq(code, newSingerCode), eq(v('ta_new_singer'), 1)), [...success('陈星河'), ...setTicket('new_singer', 'checked_in'), ...awardCheckin]],
      ['待审批报名不可核销', and(eq(code, PEND_CODE), eq(v('checkin_pending'), 1)), reject('该报名仍待审批，通过后才能核销。')],
      ['已拒绝的报名不可核销', and(eq(code, PEND_CODE), eq(v('pend_rejected'), 1)), reject('该报名已被拒绝，票码无效。')],
      ['其他同学重复核销', has(v('used_codes'), cat('|', code, '|')), duplicate],
      ['其他同学核销成功', and(has(roster, cat('|', code, '|')), eq(v('pb_singer'), 1)), [...success('持票同学'), set('used_codes', cat(v('used_codes'), '|', code, '|'))]],
      ['票码无效', null, [set('scan_result', 'error'), set('scan_message', cat('未在本场活动中找到可核销的票码「', code, '」。'))]],
    ));
  };

  // ======== 逐控件规则 ========
  const byId = (c) => {
    const { meta, arg, item, page, variant } = c;
    const toggled = variant?.value;
    switch (meta.interactionId) {
      // 登录、认证、兴趣
      case 'm-login-sms': return cases(
        ['未填手机号', eq(w('inp_1'), ''), toast('请输入 11 位校园绑定手机号')],
        ['历史封禁账号', eq(w('inp_1'), model.catalog.banned_phone), [frame('banned-blocked')]],
        ['新生账号', eq(w('inp_1'), model.catalog.phones['u-student-unverified']), [...switchTo('newcomer'), go('m-auth-verify')]],
        ['账号已封禁：禁止登录', eq(v('user_banned'), 1), [frame('banned-blocked')]],
        ['登录成功', null, go('m-home')]);
      case 'm-login-oauth': return cases(['账号已封禁：禁止登录', eq(v('user_banned'), 1), [frame('banned-blocked')]], ['登录成功', null, go('m-home')]);
      case 'm-auth-upload': return withWriteGuard([set('auth_uploaded', 1), { do: 'carry', to: 'uploaded' }, frame('uploaded'), toast('已添加证明材料：学生一卡通凭证')]);
      case 'm-auth-submit': return withWriteGuard(cases(
        ['信息未填完整', or(eq(w('inp_1'), ''), eq(w('inp_2'), ''), eq(w('inp_3'), '')), toast('请填写姓名、学号与院系')],
        ['提交审核', null, [set('auth_uploaded', 1), set('verify_unverified', 'pending'), set('submitted_unverified', 1), frame('pending'), toast('认证申请已提交，等待审核')]]));
      case 'm-interests-toggle': return [set(variant.variable, toggled === '1' ? 0 : 1)];
      case 'm-interests-save': return withWriteGuard([toast(cat('已保存 ', T(model.alias.interest_count), ' 个兴趣标签')), { type: 'wait', ms: 200 }, go('m-home')]);
      // 首页与搜索
      case 'm-home-open-search': return [go('m-search')];
      case 'm-home-category': return [...setHomeCategory(c.option.value), homeFilter()];
      case 'm-home-sort': return [set('home_sort', c.option.value),
        { type: 'data-sort', target: { ref: 'home_activities' }, column: { interest: 'score', hot: 'heat', soon: 'startnum' }[c.option.value], direction: c.option.value === 'soon' ? 'ascending' : 'descending' }];
      case 'm-home-open-detail': return [set('selected_activity', it('id')), go('m-activity-detail')];
      case 'm-search-filters': return searchOption(c.option.variable, c.option.value);
      case 'm-search-reset': return clearSearch();
      // 活动详情
      case 'm-detail-favorite': return withWriteGuard([set(`fav_${c.act}`, toggled === '1' ? 0 : 1), toast(toggled === '1' ? '已取消收藏该活动' : '已收藏到个人中心')]);
      case 'm-detail-share': return [open('share')];
      case 'm-detail-album': return [set('album_open', toggled === '1' ? 0 : 1)];
      case 'm-detail-chat': {
        if (c.act === 'photo') return withWriteGuard([set('chat_thread', 'photo'), set('chat_title', acts.photo.title), set('unread_chat', 0), go('m-chat')]);
        const enter = [set('chat_thread', 'other'), set('chat_title', titleOf(c.act)), go('m-chat')];
        return withWriteGuard(cases(['继续原会话', and(eq(v('chat_thread'), 'other'), eq(v('chat_title'), titleOf(c.act))), enter], ['新建会话', null, [set('chat_sent_other', 0), ...enter]]));
      }
      case 'm-detail-register': return withWriteGuard([set('selected_activity', c.act), go('m-checkout')], { verified: open('unverified-modal') });
      case 'm-detail-waitlist': return toggled === '1'
        ? [set('ticket_tab', 'waitlisted'), go('m-tickets')]
        : withWriteGuard([set(`wait_${c.act}`, 1), set(`queue_${c.act}`, add(v(`queue_${c.act}`), 1)), toast('已加入信用优先候补队列')], { verified: open('unverified-modal') });
      // 结算
      case 'm-checkout-tier': {
        const tier = Object.values(acts).flatMap((a) => a.tiers).find((t) => t.key === c.option.value);
        return [...chooseTier(tier), set('checkout_discount', mul(Math.min(10, tier.price), v('coupon_applied'))),
          ...(c.frame === 'limit-blocked' ? [frame('ticket-select')] : [])];
      }
      case 'm-checkout-coupon': return cases(
        ['免费票：无需使用优惠券', eq(v('checkout_price'), 0), toast('免费票无需使用优惠券')],
        [toggled === '1' ? '取消使用' : '使用优惠券', null, toggled === '1' ? [set('coupon_applied', 0), set('checkout_discount', 0)] : [set('coupon_applied', 1), set('checkout_discount', 10)]]);
      case 'm-checkout-pay': return withWriteGuard(cases(
        ['早鸟票已达限购', and(eq(v('checkout_tier'), 'singer_early'), ge(add(v('ta_1'), v('tc_1')), 1)), [frame('limit-blocked')]],
        ['讲座已报名', eq(v('checkout_tier'), 'ai_free'), [frame('limit-ai_talk')]],
        ...['singer', 'marathon', 'hackathon', 'new'].map((k) => [`${k} 已有该票`, and(eq(v('checkout_tier'), TICKETS[`new_${k}`].tier), ge(add(v(`ta_new_${k}`), v(`tc_new_${k}`)), 1)), toast('你已持有该票，可在我的票券查看')]),
        ['需付款：确认支付方式', gt(v('checkout_price'), 0), [open('payment-modal')]],
        ...['marathon', 'hackathon'].map((k) => [`${k} 免费报名成功`, eq(v('selected_activity'), k), [...buyTicket(k), set('coupon_applied', 0), frame(`success-${k}`)]]),
      ), { verified: go('m-auth-verify') });
      // 票券
      case 'm-tickets-tab': return [set('ticket_tab', meta.tabValue), frame(meta.tabValue)];
      case 'm-tickets-open-detail': return [set('selected_ticket', arg), go('m-ticket-detail')];
      case 'm-tickets-cancel-waitlist': return withWriteGuard([set(`wait_${arg}`, 0), set(`queue_${arg}`, sub(v(`queue_${arg}`), 1)), toast('已退出候补排队')]);
      case 'm-ticket-refund': return withWriteGuard([open(`refund-${ticketOfFrame(c.frame)}`)]);
      case 'm-ticket-goto-review': return [set('selected_activity', TICKETS[ticketOfFrame(c.frame)].act), set('review_tab', /checked.in$/.test(c.frame) ? 'submit' : 'album'), go('m-review')];
      // 组织者
      case 'm-org-create': return [go('m-org-publish')];
      case 'm-org-open-checkin': return arg === 'singer' ? [go('m-org-checkin')] : [toast('本场暂未开放核销，请看歌手大赛')];
      case 'm-org-toggle-shelf': return toggled === 'published'
        ? withWriteGuard([...setOrg(arg, 'unpublished'), toast('已暂时下架，学生端不再展示')])
        : withWriteGuard([...setOrg(arg, 'published'), toast('已重新上架到学生端')]);
      case 'm-org-cancel-activity': return withWriteGuard([set('target_id', arg), set('target_title', titleOf(arg)), open('confirm-cancel')]);
      case 'm-pub-form': return null;
      case 'm-pub-tiers': return c.frame === 'multi-tier' ? [toast('原型演示最多配置 2 个票种')] : [{ do: 'carry', to: 'multi-tier' }, frame('multi-tier')];
      case 'm-pub-draft': return publish('draft', 'draft-saved', '草稿已保存，仅自己可见');
      case 'm-pub-submit': return publish('pending_review', 'submitted', '已提交审核，通过后展示在首页');
      case 'm-checkin-approve': return withWriteGuard([set('checkin_pending', 0), set('checkin_active', add(v('checkin_active'), 1)), toast('已通过报名并激活电子票')]);
      case 'm-checkin-scan': return scan();
      case 'm-checkin-settle-noshow': return withWriteGuard([open('confirm-noshow')]);
      // 消息
      case 'm-msg-tab': return [frame(meta.tabValue)];
      case 'm-msg-read':
        if (variant?.variable === 'has_unread') return [set('unread_business', 0), set('unread_chat', 0), ...['1', '2', ...ANN_SLOTS].map((k) => set(`annread_${k}`, 0)), toast('已全部标为已读')];
        return item ? [set(`annread_${item}`, 0)] : [set('unread_business', 0)];
      case 'm-msg-open-chat': return [set('chat_thread', 'photo'), set('chat_title', acts.photo.title), set('unread_chat', 0), go('m-chat')];
      case 'm-chat-send': return withWriteGuard(cases(['内容为空', eq(w('inp_1'), ''), toast('请输入私信内容后再发送')], ...sendChat(w('inp_1'))));
      case 'm-chat-quick-reply': return withWriteGuard(cases(...sendChat(QUICK_REPLIES[Number(arg)])));
      // 青春值
      case 'm-pts-ledger': return [frame('ledger')];
      case 'm-pts-redeem-coupon': return redeem('coupon', '10元活动满减券');
      case 'm-pts-redeem-priority': return redeem('priority_pass', '热门活动优先抢票资格');
      case 'm-pts-redeem-merch': return redeem('merch', '校聚限量联名帆布袋');
      // 个人中心与评价
      case 'm-prof-favorites': case 'm-prof-credit': return [frame(meta.tabValue)];
      case 'm-prof-entries': return { verify: [go('m-auth-verify')], interests: [go('m-interests')], points: [go('m-youth-points')], tickets: [go('m-tickets')], organizer: [go('m-org-dashboard')] }[meta.entry];
      case 'm-rev-submit': {
        const k = { 'submit-review': 'ai_talk', 'singer-eligible': 'singer' }[c.frame];
        if (/reviewed$/.test(c.frame)) return [toast('你已评价过本场活动，不能重复提交')];
        if (!k) return [toast('完成现场签到后才能评价')];
        return withWriteGuard(cases(
          ['已评价过：禁止重复', eq(v(`reviewed_${k}`), 1), toast('你已评价过本场活动，不能重复提交')],
          ['未填写评价', eq(w('inp_1'), ''), toast('请先填写评价内容')],
          ['首评成功', null, [
            set('review_text', w('inp_1')), set(`reviewed_${k}`, 1),
            set('award_review', add(mul(v('award_review'), v('ledger_review')), v('rule_review'))), set('ledger_review', 1),
            set('points_balance', add(v('points_balance'), v('rule_review'))), frame(`${k}-reviewed`), toast(cat('首评已发布，青春值 +', T(v('rule_review'))))]]));
      }
      case 'm-rev-album-share': return [open('album-share')];
      case 'm-rev-org-reply': return cases(['内容为空', eq(w('inp_1'), ''), toast('请输入回复内容')], ['发布回复', null, [set('reply_text', w('inp_1')), set('reply_2', 1), toast('已回复参与者评价')]]);
      // 后台
      case 'adm-dash-range': return [set('dash_range', c.option.value)];
      case 'adm-usr-approve': {
        const u = arg || c.overlay.slice('user-'.length);
        const more = u === 'unverified' ? [set('user_verified', add(mul(v('user_verified'), sub(1, v('persona_new'))), v('persona_new')))] : [];
        return [set(`verify_${u}`, 'verified'), set(`verified_${u}`, 1), ...more, ...(c.overlay ? [close] : []), toast(`已通过「${USER_NAMES[u]}」的认证审核`)];
      }
      case 'adm-usr-ban': return toggled === '1' ? [...setBan(arg, 0), toast(`已解封「${USER_NAMES[arg]}」`)] : [set('target_id', arg), set('target_title', USER_NAMES[arg]), open('confirm-ban')];
      case 'adm-act-inspect': return cases(...ACT_KEYS.flatMap((k) => ['cancelled', 'rejected', 'published', 'pending_review']
        .map((s) => [k, s, drawerOf(k, s)]).filter(([, , id]) => pageOf('admin-activities').overlays.some((o) => o.id === id))
        .map(([, s, id], i, all) => [`${acts[k].title} · ${s}`, and(eq(it('id'), k), i === all.length - 1 ? true : eq(v(`${{ cancelled: 'cn', rejected: 'rj', published: 'pb', pending_review: 'pd' }[s]}_${k}`), 1)), [set('target_id', it('id')), open(id)]])));
      case 'adm-act-approve': return c.overlay ? approve(c.act, true) : cases(...each(it('id'), ACT_KEYS.filter((k) => k === 'hackathon' || k === 'new'), (k) => approve(k)));
      case 'adm-act-force-cancel': return c.overlay
        ? [set('target_id', c.act), set('target_title', titleOf(c.act)), open('confirm-cancel')]
        : [set('target_id', it('id')), set('target_title', it('title')), open('confirm-cancel')];
      case 'adm-ord-filter': return c.option.variable === 'order_filter'
        ? [...setOption('order_filter', c.option.value), set('admin_order_rows_page', 1), orderFilter()] : setOption('refund_filter', c.option.value);
      case 'adm-ord-refund-resolve': return [set('refund_singer_eb_2', 'completed'), set('refund_open_2', 0), set('kpi_refund_done', add(v('kpi_refund_done'), 1)), toast('已同意退款，费用原路返还')];
      case 'adm-ord-complaint': return [set('target_id', arg), open(`complaint-${arg}`)];
      case 'adm-pts-rule-save': return cases(
        ['分值未填完整', or(...RULE_FIELDS.map(([field]) => eq({ widget: { ref: 'inp', field } }, ''))), toast('规则分值与有效期都要填写')],
        ['保存并立即生效', null, [...RULE_FIELDS.map(([field, name]) => set(name, num({ widget: { ref: 'inp', field } }))), toast(cat('已更新规则：签到 +', T(num({ widget: { ref: 'inp', field: 'checkin' } })), '，立即生效'))]]);
      case 'adm-pts-redeem-approve': return [set(`rdm_${item}`, 'approved'), set(`rdm_open_${item}`, 0), toast('已核准发放')];
      case 'adm-ann-publish': {
        const [title, level, content] = ['title', 'level', 'content'].map((field) => ({ widget: { ref: 'inp', field } }));
        const levels = [['重要', 'important'], ['提醒', 'warning'], ['', 'info']];
        return cases(
          ['标题或正文为空', or(eq(title, ''), eq(content, '')), toast('请填写公告标题与正文')],
          ['演示条数已满', ge(v('ann_seq'), ANN_SLOTS.length), toast('演示数据最多新增 3 条公告')],
          ...ANN_SLOTS.flatMap((n, i) => c.levels.map(([text, value]) => [`发布第 ${i + 1} 条 · ${text}`, and(eq(v('ann_seq'), i), eq(level, text)), [
            set(`ann_title_${n}`, title), set(`ann_text_${n}`, content), set(`ann_level_${n}`, value), set(`ann_on_${n}`, 1), set(`annread_${n}`, 1),
            set('ann_seq', i + 1), addAnn(n), annSort, set('admin_announcements_page', 1),
            { type: 'set-text', target: { ref: 'inp', field: 'title' }, text: '' }, toast('公告已发布并推送到学生端')]])));
      }
      case 'adm-ann-archive': return [set('target_id', it('id')), set('target_title', it('title')), open('confirm-archive')];
      case 'spec-tok-copy': {
        const [name, hex] = c.texts;
        return [set('token_copied', 1), set('token_name', name), toast(`已复制 ${name} ${hex}`)];
      }
      case 'spec-int-preview': return [frame(meta.tabValue === 'nav' ? 'default' : `tab-${meta.tabValue}`)];
      default: return undefined;
    }
  };

  const ticketOfFrame = (id) => ({ 'active-qr': '1', refunded: '1', 'checked-in': '1' }[id] || Object.keys(TICKETS).find((k) => id.startsWith(`${k}-`)));
  const drawerOf = (k, status) => {
    if (status === 'cancelled') return `drawer-${k}-cancelled`;
    if (k === 'hackathon') return status === 'pending_review' ? 'detail-drawer' : `drawer-hackathon-${status}`;
    if (k === 'new') return status === 'pending_review' ? 'drawer-new' : `drawer-new-${status}`;
    return status === 'published' ? `drawer-${k}` : '';
  };
  const approve = (k, fromDrawer) => [
    ...setOrg(k, 'published'), rowUpdate('admin_activities', k, { status: 'published' }), activityFilter(), set('admin_activities_page', 1),
    ...(fromDrawer ? [close] : []), toast('已通过审核并上架学生端')];
  const publish = (status, target, message) => withWriteGuard(cases(
    ['信息未填完整', or(eq(w('inp_1'), ''), eq(w('inp_3'), ''), eq(w('inp_4'), '')), toast('请填写标题、地点与开始时间')],
    ...CATEGORIES.slice(1).map((name) => [`发布${name}类活动`, eq(w('inp_2'), name), [
      set('new_title', w('inp_1')), set('new_location', w('inp_3')), set('new_start', w('inp_4')), set('new_category', name),
      ...CATEGORIES.slice(1).map((n, i) => set(`new_cat_${i + 1}`, n === name ? 1 : 0)),
      ...setOrg('new', status), { do: 'carry', to: target }, frame(target), toast(message)]]),
  ), { verified: [toast('完成学生认证后才能发布活动'), { type: 'wait', ms: 100 }, go('m-auth-verify')] });
  const redeem = (kind, name) => {
    const cost = COSTS[kind];
    const short = [set('redeem_error', cat(`青春值余额不足：兑换「${name}」需要 ${cost} 分，当前仅 `, T(v('points_balance')), ' 分。')), frame('insufficient-blocked')];
    const pay = [set('points_balance', sub(v('points_balance'), cost)), frame('mall')];
    const effect = {
      coupon: [set('coupon_count', add(v('coupon_count'), 1)), set('ledger_coupon_3', v('ledger_coupon_2')), set('ledger_coupon_2', v('ledger_coupon_1')), set('ledger_coupon_1', 1), toast('兑换成功，优惠券已到账')],
      priority_pass: [set('priority_count', add(v('priority_count'), 1)), set('ledger_priority', 1), toast('兑换成功，优先抢票资格已生效')],
      merch: [set('ledger_merch', 1), set('rdm_merch', 'pending_audit'), set('rdm_open_merch', 1), toast('已提交兑换，等待后台审核')],
    }[kind];
    const cap = { coupon: 'ledger_coupon_3', priority_pass: 'ledger_priority', merch: 'ledger_merch' }[kind];
    return withWriteGuard(cases(
      ['青春值不足', lt(v('points_balance'), cost), short],
      ['兑换次数已满', eq(v(cap), 1), toast('本期该商品兑换次数已用完')],
      ['兑换成功', null, [...pay, ...effect]]));
  };
  const setBan = (u, on) => [
    set(`ban_${u}`, on),
    ...(u === 'a' ? [set('user_banned', add(mul(sub(1, v('persona_new')), on), mul(v('persona_new'), v('user_banned'))))] : []),
    ...(u === 'unverified' ? [set('user_banned', add(mul(v('persona_new'), on), mul(sub(1, v('persona_new')), v('user_banned'))))] : []),
  ];
  /** 评审用：在「已认证的陈星河」与「未认证新生林小满」之间切换，两人的资产互不串用。 */
  const switchTo = (who) => (who === 'newcomer'
    ? [set('user_name', '林小满'), set('persona_new', 1), set('user_verified', v('verified_unverified')), set('user_banned', v('ban_unverified')),
      ...swapAssets()]
    : [set('user_name', '陈星河'), set('persona_new', 0), set('user_verified', 1), set('user_banned', v('ban_a')), ...swapAssets()]);
  const swapAssets = () => [['points_balance', 'points_saved'], ['coupon_count', 'coupon_saved']].flatMap(([now, saved]) => [
    // 不借助临时变量的交换：a=a+b, b=a-b, a=a-b。
    set(now, add(v(now), v(saved))), set(saved, sub(v(now), v(saved))), set(now, sub(v(now), v(saved)))]);

  const byAction = (c) => {
    switch (c.meta.action) {
      case 'login-qq': return byId({ ...c, meta: { interactionId: 'm-login-oauth' } });
      case 'checkin-fill': return [{ type: 'set-text', target: { ref: 'inp_1' }, text: c.arg }];
      case 'checkin-reject': return withWriteGuard([set('checkin_pending', 0), set('pend_rejected', 1), toast('已拒绝该报名申请')]);
      case 'unfavorite': return withWriteGuard([set(`fav_${c.arg}`, 0), toast('已取消收藏该活动')]);
      case 'open-activity': return showActivity(c.arg);
      case 'user-inspect': return [set('target_id', c.arg), open(`user-${c.arg}`)];
      case 'refund-reject': return [set('refund_singer_eb_2', 'rejected'), set('refund_open_2', 0), toast('已驳回该异常退票单')];
      case 'redemption-reject': return [open(`reject-${c.item}`)];
      default: return undefined;
    }
  };

  const byText = (c) => {
    const { page, overlay } = c;
    const text = c.texts.join('').trim();
    if (c.pager) {
      const { id, page: way } = c.pager;
      const total = id === 'checkin_roster' ? acts.singer.active + 1 : model.alias[`${id}_total`];
      const at = v(`${id}_page`);
      const rep = { admin_order_rows: 'admin_orders', admin_activities: 'admin_activities', admin_announcements: 'admin_announcements' }[id];
      const move = (delta, where) => [set(`${id}_page`, add(at, delta)), ...(rep ? [{ type: 'data-page', target: { ref: rep }, page: where }] : [])];
      return way === 'next'
        ? cases(['已是最后一页', ge(mul(at, PAGE_SIZE), total), toast('已经是最后一页')], ['下一页', null, move(1, 'next')])
        : cases(['已是第一页', eq(at, 1), toast('已经是第一页')], ['上一页', null, move(-1, 'previous')]);
    }
    if (c.option?.variable === 'act_filter') return [...setOption('act_filter', c.option.value), set('admin_activities_page', 1), activityFilter()];
    if (c.option?.variable === 'pub_cover') return [set('pub_cover', Number(c.option.value))];
    if (c.option?.variable === 'spec_platform') return [set('spec_platform', c.option.value)];
    if (c.meta.tabAttr) {
      const tab = c.meta.tabValue;
      if (page === 'm-org-checkin') return [frame({ scan: 'checkin-ready' }[tab] || tab)];
      if (page === 'm-review') {
        // 组织者视角只有一场活动，切回评价时仍留在该视角。
        return [set('review_tab', tab === 'highlight-album' ? 'album' : 'submit'), { do: 'choose' }];
      }
      return [frame(tab)];
    }
    if (page === 'm-review' && /^review_/.test(c.variant?.variable || '') && !['submit-review', 'singer-eligible'].includes(c.frame)) {
      return [toast(/reviewed$/.test(c.frame) ? '你已评价过本场活动，不能重复提交' : '完成现场签到后才能评价')];
    }
    if (c.variant?.toggle) return [set(c.variant.variable, c.variant.value === '1' ? 0 : 1)];
    if (/^review_star_/.test(c.variant?.variable || '')) return [set('review_rating', Number(c.variant.variable.slice(-1)))];
    if (overlay) {
      const confirm = confirmRule(c, text);
      if (confirm) return confirm;
      if (c.meta.closeButton || CLOSE_TEXT.has(text)) return [close];
      if (['share', 'album-share'].includes(overlay)) return [close, toast(`已通过「${text}」分享`)];
    }
    if (text === '返回活动详情' && page === 'm-review') return [go('m-activity-detail')];
    if (NAV_TEXT[text]) {
      return [...(overlay ? [close] : []), ...(NAV_TEXT[text] === 'm-tickets' && text === '进入我的票券' ? [set('ticket_tab', 'upcoming')] : []), go(NAV_TEXT[text])];
    }
    if (text === '查看全部活动' && page === 'm-home') return [...setHomeCategory('全部'), homeFilter()];
    if (text === '清空条件') return clearSearch();
    if (page === 'm-search' && c.item) return showActivity(c.item);
    if (page === 'm-tickets' && text === '查看活动') return showActivity(c.item);
    if (page === 'm-activity-detail' && text === '全部评价与相册') return [set('selected_activity', c.act), set('review_tab', 'submit'), go('m-review')];
    if (text === '复制票码') return [toast('票码已复制')];
    if (text === '获取验证码') return [toast('验证码已发送，请查收短信')];
    if (page === 'm-org-dashboard' && text === '提交审核') return withWriteGuard([...setOrg(c.act, 'pending_review'), toast('已提交管理员审核')]);
    if (page === 'm-org-publish' && text === '删除') return [{ do: 'carry', to: 'default' }, frame('default')];
    if (text === '去结算页抵扣使用') return [set('selected_activity', 'singer'), go('m-checkout')];
    if (page === 'spec-design-tokens') return [toast(`${text}：样式示例`)];
    const demo = { 'open-auth-modal': [open('spec-auth')], 'open-destructive-modal': [open('spec-destructive')], 'trigger-popover': [open('spec-popover')],
      'empty-cta': [toast('已重置筛选条件')], 'trigger-toast': [toast('操作成功，约 2 秒后自动消失')] }[c.meta.demo];
    return demo;
  };

  /** 二次确认浮层里的主按钮。 */
  const confirmRule = (c, text) => {
    const { overlay, page } = c;
    const target = v('target_id');
    if (overlay === 'payment-modal' && c.meta.confirmPay) {
      return cases(...['singer', 'new'].map((k) => [`${acts[k].title}出票`, eq(v('selected_activity'), k), [...buyTicket(k), set('coupon_applied', 0), close, frame(k === 'singer' ? 'success' : 'success-new')]]));
    }
    if (/^refund-/.test(overlay) && text === '确认退票并返还费用') {
      const k = overlay.slice('refund-'.length);
      return cases(['票券已失效', eq(v(`ta_${k}`), 0), [close, toast('该票券当前无法退票')]],
        ['退票成功', null, [...refundTicket(k), close, frame(ticketFrame(k, 'refunded')), toast(k === 'photo_1' ? '退票成功，已递补候补首位同学' : '退票成功，费用将原路退回')]]);
    }
    if (overlay === 'confirm-cancel' && /^确认(强)?取消/.test(text)) {
      const admin = page === 'admin-activities';
      return cases(...each(target, ACT_KEYS, (k) => [
        ...cancelActivity(k), ...(admin ? [rowUpdate('admin_activities', k, { status: 'cancelled' }), activityFilter(), set('admin_activities_page', 1)] : []),
        close, toast('已取消活动，有效票券全部退款')]));
    }
    if (overlay === 'confirm-noshow' && /^确认/.test(text)) {
      const mine = add(v('ta_1'), v('ta_new_singer'));
      return [
        set('credit_score', sub(v('credit_score'), mul(CREDIT.penalty, mine))),
        set('noshow_once', mul(mine, sub(2, mine), 1)), // 0、1 张时等于张数；2 张时为 0，下一步补回
        set('noshow_once', add(v('noshow_once'), mul(v('ta_1'), v('ta_new_singer')))),
        ...['1', 'new_singer'].flatMap((k) => [set(`tn_${k}`, add(v(`tn_${k}`), v(`ta_${k}`))), set(`ta_${k}`, 0)]),
        set('checkin_active', 0), ...setOrg('singer', 'ended'), close, toast('已完成爽约结算，活动已结束')];
    }
    if (overlay === 'confirm-ban' && text === '确认封禁账号') return cases(...each(target, USERS, (u) => [...setBan(u, 1), close, toast(`已封禁「${USER_NAMES[u]}」`)]));
    if (overlay === 'confirm-archive' && text === '确认下线') {
      return cases(...each(target, ['1', '2', ...ANN_SLOTS], (k) => [set(`ann_on_${k}`, 0), rowUpdate('admin_announcements', k, { status: 'archived' }), close, toast('公告已下线')]));
    }
    if (/^user-/.test(overlay) && text === '驳回申请') {
      const u = overlay.slice('user-'.length);
      return cases(['未填写理由', eq(w('inp_1'), ''), toast('驳回时必须填写理由')],
        ['驳回认证', null, [set(`verify_${u}`, 'rejected'), ...(u === 'unverified' ? [set('auth_uploaded', 0)] : []), close, toast(`已驳回「${USER_NAMES[u]}」的认证申请`)]]);
    }
    if (page === 'admin-activities' && text === '驳回退回') {
      return cases(['未填写理由', eq(w('inp_1'), ''), toast('驳回时必须填写理由')],
        ['驳回活动', null, [...setOrg(c.act, 'rejected'), rowUpdate('admin_activities', c.act, { status: 'rejected' }), activityFilter(), set('admin_activities_page', 1), close, toast('已驳回，组织者可修改后重新提交')]]);
    }
    if (/^complaint-/.test(overlay) && /裁决并反馈|驳回申诉/.test(text)) {
      const n = overlay.slice('complaint-'.length);
      return cases(['未填写意见', eq(w('inp_1'), ''), toast('请填写处理意见')],
        ['裁决完成', null, [set(`complaint_${n}`, text === '驳回申诉' ? 'rejected' : 'resolved'), set(`complaint_open_${n}`, 0), close, toast('已裁决并反馈给用户')]]);
    }
    if (/^reject-/.test(overlay) && /^确认驳回/.test(text)) {
      const k = overlay.slice('reject-'.length);
      return [set(`rdm_${k}`, 'rejected'), set(`rdm_open_${k}`, 0),
        ...(k === 'merch' ? [set('points_balance', add(v('points_balance'), mul(COSTS.merch, sub(1, v('persona_new'))))), set('ledger_merch_back', 1)] : []), close, toast('已驳回并退还 80 青春值')];
    }
    if (overlay === 'spec-destructive' && text === '确认执行') return [close, toast('示例操作已确认')];
    if (overlay === 'spec-popover' && !c.meta.closeButton) return [close, toast(`已选择「${text}」`)];
    return null;
  };

  /** 控件点按后的动作；返回 undefined 表示没有规则，编译会报错。 */
  const click = (c) => {
    if (c.meta.href) {
      const target = ROUTE_PAGES[c.meta.href];
      return target ? [...(c.overlay ? [close] : []), go(target)] : undefined;
    }
    if (c.meta.closeButton) return [close];
    const found = byId(c) ?? byAction(c) ?? byText(c);
    return found;
  };

  const change = (c) => {
    if (c.meta.interactionId === 'm-search-keyword') return searchKeyword(w('inp_1'));
    if (c.meta.interactionId === 'adm-pts-ledger') {
      const text = { 1: '陈星河 校园摄影马拉松签到', checkin: '陈星河 签到 核销 校园十佳歌手大赛总决赛', review: '陈星河 首评 评价 生成式 ai 与人机交互前沿讲座', priority: '陈星河 兑换 热门活动优先抢票资格', merch: '陈星河 兑换 校聚限量联名帆布袋', merch_back: '陈星河 退还 驳回 校聚限量联名帆布袋',
        coupon_1: '陈星河 兑换 10元活动满减券', coupon_2: '陈星河 兑换 10元活动满减券', coupon_3: '陈星河 兑换 10元活动满减券', ...c.ledgerTexts };
      const input = w(c.inputId);
      const hits = keywordHits('ledger_kw_hit', text, input);
      return cases(['关键词为空：显示全部', eq(input, ''), hits.empty], ['按关键词检索', null, hits.typed]);
    }
    if (c.meta.interactionId === 'm-pub-form') return [set('new_title', w(c.inputId))];
    return null;
  };

  // ======== 画布右侧的评审说明 ========
  const personaButtons = [
    { label: '以已认证同学「陈星河」体验', event: [...switchTo('student'), { do: 'reload' }] },
    { label: '以未认证新生「林小满」体验', event: [...switchTo('newcomer'), { do: 'reload' }] },
  ].map((b, i) => ({ ...b, event: cases([i ? '已是新生身份' : '已是认证同学身份', eq(v('persona_new'), i), toast('当前已是该身份')], ['切换身份', null, b.event]) }));
  const NOTES = {
    'm-login': {
      lines: ['演示账号', `陈星河（已认证）${model.catalog.phones['u-student-a']}`, `林小满（未认证）${model.catalog.phones['u-student-unverified']}`, '验证码任意填写。封禁账号无法登录，会在页内说明原因。'],
      buttons: [
        { label: '封禁账号登录', id: 'm-login-banned', event: [{ type: 'set-text', target: { ref: 'inp_1', frame: 'banned-blocked' }, text: model.catalog.banned_phone }, frame('banned-blocked')] },
        ...personaButtons,
        { label: '恢复全部演示数据', event: [...model.reset(), { do: 'reload' }] },
      ],
    },
    'm-auth-verify': { lines: ['切换身份可查看不同认证阶段。提交后到后台「用户与资质审核」通过，这里会变为已认证。'], buttons: personaButtons },
    'm-activity-detail': { lines: ['未认证新生点「立即报名」会被引导认证。'], buttons: personaButtons },
    'm-review': { lines: ['主办方可以回复参与者的评价。'], buttons: [{ label: '以主办方视角查看', event: [set('selected_activity', 'singer'), frame('singer-org')] }, { label: '回到同学视角', event: [{ do: 'choose' }] }] },
  };

  // ======== 中继器的数据行 ========
  const startNumber = (text) => Number(String(text).replace(/\D/g, '').slice(0, 12)) || 0;
  const dataset = (id, node) => {
    // 新提交的活动排最前，其余跟随网页各页的先后。
    const paged = [...new Set([...node.initial, ...node.orders.flatMap((o) => o.split('|'))])].filter((k) => k !== 'new');
    const reviewOrder = (k) => (k === 'new' ? 0 : paged.indexOf(k) + 1);
    const name = { home_activities: '首页活动', admin_activities: '活动审核', admin_orders: '订单监管', admin_announcements: '系统公告' }[id];
    const columns = [...new Set(node.rows.flatMap((r) => Object.keys(r.values)))];
    let rows = node.rows.filter((r) => !(id === 'admin_announcements' && !/^\d$/.test(r.key)) && !(id === 'admin_orders' && r.key.startsWith('wl_')));
    if (id === 'home_activities' || id === 'admin_activities') rows = [...rows].sort((a, b) => (id === 'home_activities' ? homeOrder(a.key) - homeOrder(b.key) : reviewOrder(a.key) - reviewOrder(b.key)));
    const table = rows.map((r) => {
      const row = { id: rpKeyOf(r.key), ...Object.fromEntries(columns.map((c) => [c, r.values[c] ?? ''])) };
      if (id === 'home_activities') Object.assign(row, { status: orgStart(r.key), score: scoreAt(r.key), startnum: startNumber(row.start) });
      if (id === 'admin_activities') Object.assign(row, { status: orgStart(r.key), ord: 100 - reviewOrder(r.key) });
      if (id === 'admin_orders') Object.assign(row, { status: r.key.startsWith('new_') ? 'none' : row.status, activity_key: activityKeyOf(row.activity_id) });
      if (id === 'admin_announcements') row.ord = 9 - Number(r.key);
      delete row.activity_id; delete row.pending; delete row.rank;
      return row;
    });
    // 先排当前可见的行，设计稿里看到的第一屏就是真实首屏。
    const visible = (r) => ((id === 'home_activities' && r.status !== 'published') || r.status === 'none' ? 1 : 0);
    table.sort((a, b) => visible(a) - visible(b));
    const types = Object.fromEntries(Object.keys(table[0]).map((c) => [c, typeof table[0][c] === 'number' ? 'number' : 'text']));
    for (const r of table) for (const [c, t] of Object.entries(types)) r[c] = t === 'number' ? Number(r[c]) || 0 : String(r[c]);
    return { name, rows: table, types };
  };
  const rpKeyOf = (key) => key;
  const orgStart = (k) => model.variables[`org_${k}`].value;
  const interestMatch = (k) => interestsHit(k).some((id) => model.variables[`interest_${id}`].value);
  const scoreAt = (k) => (interestMatch(k) ? 10000 : 0) + acts[k].heat;
  const homeOrder = (k) => -scoreAt(k);
  const activityKeyOf = (id) => (/^act-\d{10,}/.test(id) ? 'new' : String(id).replace(/^act-(pending-)?/, '').replace(/-/g, '_'));

  return { dataset, click, change, load, choose, note: (page) => NOTES[page], syncActions: (rep) => REPEATERS[rep](), CHOICES };
}

export { FILTER_OPTIONS };
