/**
 * Declarative interaction wiring map for XiaoJu (25 pages / 54 states / 72 declared interactions).
 * Maps every `data-interaction-id` and React Router `href` to Axure RP 9 native RP/1 actions:
 *   - `link` (cross-page navigation)
 *   - `set-panel-state` (switching dynamic-panel state on multi-state pages)
 *   - `set-variable` + `set-text` (live in-page feedback in Axure RP 9 preview)
 */

export function toRpId(raw) {
  let id = String(raw || 'node')
    .replace(/[^A-Za-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!id || !/^[A-Za-z_]/.test(id)) id = `n_${id || 'x'}`;
  return id;
}

export function toStateId(stateName) {
  return `st_${toRpId(stateName)}`;
}

/**
 * Resolve any app route/href (including concrete sample routes like /m/activity/act-singer)
 * to its normalized RP/1 page id.
 */
export function resolveRouteToPageId(href, iaRoutes) {
  if (!href || typeof href !== 'string') return null;
  const clean = href.split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';

  // 1. Exact route or sample_route match
  for (const p of iaRoutes.pages) {
    if (p.route === clean || p.sample_route === clean) {
      return toRpId(p.page_id);
    }
  }

  // 2. Dynamic route pattern match (e.g., /m/activity/:id/checkout)
  for (const p of iaRoutes.pages) {
    if (!p.route.includes(':')) continue;
    const regexStr =
      '^' +
      p.route
        .split('/')
        .map((seg) => (seg.startsWith(':') ? '[^/]+' : seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
        .join('/') +
      '$';
    if (new RegExp(regexStr).test(clean)) {
      return toRpId(p.page_id);
    }
  }
  return null;
}

// Remaining straightforward routes, state changes and visible in-page results.
export const INTERACTION_WIRING = {
  // MOD-1: 登录与认证
  'm-auth-upload': [{ kind: 'feedback', message: '已上传学生证/组织资质凭证' }],
  'm-interests-toggle': [{ kind: 'feedback', message: '已切换校园兴趣标签选中态' }],

  // MOD-2: 组织者活动发布与管理
  'm-org-create': [{ kind: 'link', pageId: 'm-org-publish' }],
  'm-org-toggle-shelf': [{ kind: 'feedback', message: '已切换活动上架/下架状态' }],
  'm-org-open-checkin': [{ kind: 'link', pageId: 'm-org-checkin' }],
  'm-pub-form': [{ kind: 'feedback', message: '已填写活动基础信息与报名方式' }],
  'm-pub-tiers': [{ kind: 'panelState', state: 'multi-tier' }, { kind: 'feedback', message: '已展开多票种（免费/早鸟/普通）配置' }],
  'm-pub-draft': [{ kind: 'feedback', message: '活动已保存为草稿（仅自己可见）' }],
  'm-pub-submit': [{ kind: 'feedback', message: '活动已提交至后台审核队列' }, { kind: 'link', pageId: 'm-org-dashboard' }],

  // MOD-3: 活动浏览与报名/购票
  'm-home-open-search': [{ kind: 'link', pageId: 'm-search' }],
  'm-detail-favorite': [{ kind: 'feedback', message: '已切换活动收藏状态' }],
  'm-detail-chat': [{ kind: 'link', pageId: 'm-chat' }],
  'm-detail-album': [{ kind: 'link', pageId: 'm-review' }],
  'm-checkout-tier': [{ kind: 'panelState', state: 'ticket-select' }, { kind: 'feedback', message: '已切换票种并校验限购库存' }],
  'm-checkout-coupon': [{ kind: 'feedback', message: '已应用青春值优惠券抵扣' }],
  'm-checkout-pay': [{ kind: 'panelState', state: 'payment-modal' }, { kind: 'feedback', message: '已拉起微信/支付宝模拟收银台' }],

  // MOD-4: 报名管理与签到核销
  'm-tickets-open-detail': [{ kind: 'link', pageId: 'm-ticket-detail' }],
  'm-tickets-cancel-waitlist': [{ kind: 'panelState', state: 'cancelled' }, { kind: 'feedback', message: '已取消候补排队' }],
  'm-ticket-qr': [{ kind: 'panelState', state: 'active-qr' }, { kind: 'feedback', message: '已展示电子票二维码与核销码' }],
  'm-ticket-goto-review': [{ kind: 'link', pageId: 'm-review' }],

  // MOD-5: 消息与通知系统
  'm-msg-tab': [{ kind: 'panelState', state: 'chats' }, { kind: 'feedback', message: '已切换消息分类标签' }],
  'm-msg-read': [{ kind: 'feedback', message: '已标记消息为已读并消除未读角标' }],
  'm-msg-open-chat': [{ kind: 'link', pageId: 'm-chat' }],

  // MOD-6: 青春值积分系统
  'm-pts-redeem-merch': [{ kind: 'panelState', state: 'insufficient-blocked' }, { kind: 'feedback', message: '周边兑换申请校验/提交完成' }],
  'm-pts-ledger': [{ kind: 'panelState', state: 'ledger' }, { kind: 'feedback', message: '已切换至青春值收支明细与有效期' }],

  // MOD-7: 辅助功能（搜索/收藏/评价/信用）
  'm-search-filters': [{ kind: 'panelState', state: 'results' }, { kind: 'feedback', message: '已应用时间/地点/价格/热度组合筛选' }],
  'm-search-reset': [{ kind: 'panelState', state: 'results' }, { kind: 'feedback', message: '已重置筛选条件并恢复全部活动' }],
  'm-prof-favorites': [{ kind: 'panelState', state: 'favorites' }, { kind: 'feedback', message: '已切换至我的收藏列表' }],
  'm-prof-credit': [{ kind: 'panelState', state: 'credit-log' }, { kind: 'feedback', message: '已查看信用分等级与爽约扣分记录' }],
  'm-prof-entries': [{ kind: 'link', pageId: 'm-youth-points' }],
  'm-rev-submit': [{ kind: 'panelState', state: 'highlight-album' }, { kind: 'feedback', message: '评价提交成功，首评青春值已到账' }],
  'm-rev-album-share': [{ kind: 'feedback', message: '已生成精彩回顾相册分享卡片' }],

  // MOD-8: 后台管理端（Web）
  'adm-dash-range': [{ kind: 'feedback', message: '已切换看板统计周期（近7天/近30天/全学期）' }],
  'adm-act-inspect': [{ kind: 'panelState', state: 'detail-drawer' }, { kind: 'feedback', message: '已打开待审核活动详情抽屉' }],
  'adm-act-approve': [{ kind: 'panelState', state: 'pending-list' }, { kind: 'feedback', message: '已完成活动审核操作' }],
  'adm-ord-filter': [{ kind: 'panelState', state: 'refunds' }, { kind: 'feedback', message: '已按状态筛选订单与退款流水' }],
  'adm-ord-complaint': [{ kind: 'panelState', state: 'complaints' }, { kind: 'feedback', message: '已受理并裁决活动投诉纠纷' }],
  'adm-pts-redeem-approve': [{ kind: 'panelState', state: 'redemption-audit' }, { kind: 'feedback', message: '已审核限量周边兑换申请' }],
  'adm-pts-ledger': [{ kind: 'feedback', message: '已检索平台青春值发放与消耗记录' }],

  // MOD-SPEC: 规范视图
  'spec-int-preview': [{ kind: 'feedback', message: '已切换全局交互规范演示样板' }],
};

export const set = (variable, value) => ({ type: 'set-variable', variable, value });
export const read = (variable) => ({ variable });
export const widget = (ref) => ({ widget: { ref } });
export const text = (ref, value) => ({ type: 'set-text', target: { ref }, text: value });
export const state = (name) => ({ type: 'set-panel-state', target: { ref: 'page_states' }, state: toStateId(name) });
export const equals = (variable, right) => ({ op: '==', left: read(variable), right });
export const concat = (...args) => ({ fn: 'concat', args });
const asText = (value) => ({ fn: 'text', args: [value] });
const add = (variable, right) => ({ op: '+', left: read(variable), right });
const feedback = (message) => text('rp_feedback', message);

function choose(label, when, actions, otherwise) {
  return { cases: [
    { label, when, actions },
    ...(otherwise?.length ? [{ label: '其他情况', else: true, actions: otherwise }] : []),
  ] };
}

const initial = {
  user_verified: 1, user_banned: 0, checkin_done: 0, ann_published: 0,
  activity_cancelled: 0, refund_resolved: 0, registration_approved: 0,
  noshow_settled: 0, ticket_refunded: 0, open_full_activity: 0, open_checked_ticket: 0,
  activity_favorited: 0, coupon_applied: 0, activity_shelved: 1, draft_saved: 0, unread_cleared: 0,
  active_category: '全部', active_sort: '兴趣推荐', chat_draft_msg: '', chat_last_msg: '',
  filtered_card_badge_text: '演出 ¥15 起', filtered_card_title_text: '校园十佳歌手大赛总决赛',
  points_balance: 65, credit_score: 100, announcement_status: '当前无新发布公告',
  points_rule_status: '青春值规则：使用当前配置', interest_preference: '使用默认兴趣推荐',
};

const CATEGORY_PREVIEW_CARD = {
  演出: { badge: '演出 ¥15 起', title: '校园十佳歌手大赛总决赛' },
  讲座: { badge: '讲座 免费报名', title: '生成式 AI 与人机交互前沿讲座' },
  比赛: { badge: '比赛 免费报名', title: '冬日校园创意极客松 24H' },
  聚会: { badge: '聚会 已满员 · 可候补', title: '秋日校园银杏外拍与胶片沙龙' },
  运动: { badge: '运动 免费报名', title: '校园荧光夜跑 · 青春打卡季' },
  志愿: { badge: '志愿 公益时 +4h', title: '校园迎新与图书馆志愿服务' },
};

export const variables = Object.fromEntries(Object.entries(initial).map(([key, value]) => [
  key, { type: typeof value === 'number' ? 'number' : 'text', value },
]));

function statusWithState(label, when, onTrue, onFalse, status = '') {
  return choose(label, when, [...onTrue, feedback(status)], [...onFalse, feedback('')]);
}

export function pageLoad(pageId) {
  switch (pageId) {
    case 'm-login':
      return statusWithState('违规账号拦截', equals('user_banned', 1), [state('banned-blocked')], [], '账号已封禁，登录已拦截');
    case 'm-auth-verify':
      return choose('身份审核通过', equals('user_verified', 2),
        [state('verified'), feedback('学生身份已认证')],
        [feedback('提交材料后可在后台审核')]);
    case 'm-activity-detail':
      return { cases: [
        { label: '活动已取消', when: equals('activity_cancelled', 1), actions: [feedback('活动已取消，停止报名，退款处理中')] },
        { label: '从满员卡进入候补', when: equals('open_full_activity', 1), actions: [set('open_full_activity', 0), state('full-waitlist')] },
      ] };
    case 'm-home':
      return [feedback(concat('分类：', read('active_category'), ' · 排序：', read('active_sort'), ' · ', read('interest_preference')))];
    case 'm-messages':
      return choose('当前公告可见', equals('ann_published', 1),
        [feedback(concat('系统公告：', read('announcement_status')))],
        [feedback(concat('系统公告：', read('announcement_status'), ' · 请查看历史公告'))]);
    case 'm-tickets':
      return choose('活动取消后查看票券', equals('activity_cancelled', 1),
        [state('cancelled'), feedback('活动已取消 · 电子票已失效，移入已取消')],
        [feedback('')]);
    case 'm-ticket-detail':
      return { cases: [
        { label: '订单已退票或活动取消', when: { op: '||', left: equals('ticket_refunded', 1), right: equals('activity_cancelled', 1) },
          actions: [state('refunded'), feedback('电子票已失效')] },
        { label: '票券已核销', when: { op: '||', left: equals('checkin_done', 1), right: equals('open_checked_ticket', 1) },
          actions: [set('open_checked_ticket', 0), state('checked-in'), feedback('已签到 · 电子票已核销')] },
        { label: '组织者审批已通过', when: equals('registration_approved', 1), actions: [feedback('报名审核已通过 · 电子票可核销')] },
      ] };
    case 'm-org-dashboard':
      return choose('存在已保存草稿', equals('draft_saved', 1),
        [feedback('草稿箱：1 篇活动草稿待提交审核')],
        [feedback('组织者活动工作台')]);
    case 'm-profile':
      return { cases: [
        { label: '存在爽约记录', when: equals('noshow_settled', 1),
          actions: [state('credit-log'), feedback(concat('信用分 ', asText(read('credit_score')), ' · 未签到爽约 −15'))] },
        { label: '已新增收藏活动', when: equals('activity_favorited', 1),
          actions: [feedback(concat('信用分 ', asText(read('credit_score')), ' · 已收藏新活动'))] },
        { label: '默认信用状态', else: true, actions: [feedback(concat('信用分 ', asText(read('credit_score'))))] },
      ] };
    case 'admin-orders':
      return { cases: [
        { label: '已确认退款', when: equals('refund_resolved', 1), actions: [state('refunds'), feedback('退款单已确认 · 处理完成')] },
        { label: '取消活动产生退款', when: equals('activity_cancelled', 1), actions: [state('refunds'), feedback('活动取消 · 批量退款待处理')] },
      ] };
    case 'm-chat':
      return [text('chat_message', read('chat_last_msg'))];
    case 'm-youth-points':
      return [feedback(concat('可用青春值 ', asText(read('points_balance')), ' · ', read('points_rule_status')))];
    default:
      return null;
  }
}

export function resolveInteraction(node, ctx, pageIds, nodeId) {
  const meta = node.meta || {};
  const id = meta.interactionId;
  const label = node.text || (node.children || []).map((child) => child.text || '').join('').trim();
  const go = (page) => pageIds.has(toRpId(page)) ? [{ type: 'link', page: toRpId(page) }] : [];
  const change = (next) => ctx.stateNames.includes(next) ? [state(next)] : [];
  const writeStatus = (variable, value, message) => [set(variable, value), feedback(message)];
  const message = (value) => [
    set('chat_draft_msg', value), set('chat_last_msg', read('chat_draft_msg')),
    text('chat_message', read('chat_last_msg')), text('chat_input', ''), set('chat_draft_msg', ''),
  ];
  const pointStatus = () => feedback(concat('兑换成功 · 剩余青春值 ', asText(read('points_balance'))));

  const isModalCloseIcon = Boolean(
    node.inModal &&
    node.tag === 'BUTTON' &&
    node.kind === 'box' &&
    (node.children || []).length === 1 &&
    node.children[0]?.kind === 'image' &&
    node.w <= 48 &&
    node.h <= 48,
  );

  if (ctx.stateName === 'unverified-modal' || ctx.stateName === 'payment-modal') {
    if (label === '暂不认证' || (isModalCloseIcon && ctx.stateName === 'unverified-modal')) return change('available');
    if (label === '前往身份认证') return go('m-auth-verify');
    if (label === '取消支付' || (isModalCloseIcon && ctx.stateName === 'payment-modal')) return change('ticket-select');
    if (meta.confirmPay) return [...change('success'), feedback('支付已确认 · 电子票已生成')];
    if (!node.inModal && node.kind !== 'modal') return [];
  }
  if (ctx.stateName === 'detail-drawer' && (label === '关闭' || isModalCloseIcon)) return change('pending-list');
  if (ctx.stateName === 'success' && ctx.rpPageId === 'm_checkout') {
    if (label === '查看电子票详情') return go('m-ticket-detail');
    if (label === '进入我的票券') return go('m-tickets');
  }

  switch (id) {
    case 'm-login-sms':
    case 'm-login-oauth':
      return choose('账号封禁', equals('user_banned', 1), [...change('banned-blocked'), feedback('账号已封禁，登录已拦截')], go('m-home'));
    case 'm-login-banned':
      return [set('user_banned', 1), ...change('banned-blocked')];
    case 'm-auth-submit':
      return [set('user_verified', 0), ...change('pending'), feedback('已提交身份材料 · 等待审核')];
    case 'm-home-category': {
      const card = CATEGORY_PREVIEW_CARD[label];
      const updateCard = card
        ? [set('filtered_card_badge_text', card.badge), set('filtered_card_title_text', card.title)]
        : [];
      return [
        set('active_category', label),
        ...updateCard,
        ...change(label === '全部' ? 'default' : 'category-filtered'),
        feedback(concat('分类：', read('active_category'), ' · 排序：', read('active_sort'))),
      ];
    }
    case 'm-home-sort':
      return [set('active_sort', label), feedback(concat('分类：', read('active_category'), ' · 排序：', read('active_sort')))];
    case 'm-home-open-detail':
      return [...(pageIds.has('m_activity_detail') ? [set('open_full_activity', /满员|候补/.test(JSON.stringify(node.children)) ? 1 : 0)] : []), ...go('m-activity-detail')];
    case 'm-detail-favorite': {
      const lblTarget = ctx.childLabelId || (node.kind === 'button' ? nodeId : null);
      return choose('取消收藏', equals('activity_favorited', 1),
        [set('activity_favorited', 0), ...(lblTarget ? [text(lblTarget, '收藏')] : []), feedback('已取消收藏')],
        [set('activity_favorited', 1), ...(lblTarget ? [text(lblTarget, '已收藏')] : []), feedback('已加入我的收藏')]);
    }
    case 'm-detail-register':
      return { cases: [
        { label: '活动已取消', when: equals('activity_cancelled', 1), actions: [feedback('活动已取消，报名已关闭')] },
        { label: '账号已封禁', when: equals('user_banned', 1), actions: [feedback('账号已封禁，无法报名')] },
        { label: '需要学生身份认证', when: equals('user_verified', 0), actions: change('unverified-modal') },
        ...(pageIds.has('m_checkout') ? [{ label: '已认证，进入报名', else: true, actions: go('m-checkout') }] : []),
      ] };
    case 'm-detail-waitlist':
      return { cases: [
        { label: '活动已取消', when: equals('activity_cancelled', 1), actions: [feedback('活动已取消，无法加入候补')] },
        { label: '账号已封禁', when: equals('user_banned', 1), actions: [feedback('账号已封禁，无法加入候补')] },
        { label: '需要学生身份认证', when: equals('user_verified', 0), actions: change('unverified-modal') },
        { label: '已认证，加入候补', else: true, actions: [feedback('候补状态：排队中 · 按信用分排序')] },
      ] };
    case 'm-checkout-coupon': {
      const lblTarget = ctx.childLabelId || (node.kind === 'button' ? nodeId : null);
      return choose('取消优惠券', equals('coupon_applied', 1),
        [set('coupon_applied', 0), ...(lblTarget ? [text(lblTarget, '可用优惠券（-¥10）')] : []), feedback('已取消优惠券抵扣 · 实付 ¥30')],
        [set('coupon_applied', 1), ...(lblTarget ? [text(lblTarget, '已抵扣 -¥10')] : []), feedback('已使用优惠券抵扣 ¥10 · 实付 ¥20')]);
    }
    case 'm-org-toggle-shelf': {
      const lblTarget = ctx.childLabelId || (node.kind === 'button' ? nodeId : null);
      return choose('执行下架', equals('activity_shelved', 1),
        [set('activity_shelved', 0), ...(lblTarget ? [text(lblTarget, '重新上架')] : []), feedback('活动状态：已下架（学生端暂不可见）')],
        [set('activity_shelved', 1), ...(lblTarget ? [text(lblTarget, '下架')] : []), feedback('活动状态：已重新上架')]);
    }
    case 'm-pub-draft': {
      const lblTarget = ctx.childLabelId || (node.kind === 'button' ? nodeId : null);
      return [set('draft_saved', 1), ...(lblTarget ? [text(lblTarget, '草稿已存')] : []), feedback('已保存为组织者草稿（仅自己可见）')];
    }
    case 'm-msg-read': {
      const lblTarget = ctx.childLabelId || (node.kind === 'button' ? nodeId : null);
      return [
        set('unread_cleared', 1),
        ...(ctx.hasUnreadBadge ? [text('unread_badge', '0 条未读')] : []),
        ...(lblTarget ? [text(lblTarget, '已读')] : []),
        feedback('全部通知已标为已读 · 未读角标已清零'),
      ];
    }
    case 'm-tickets-tab': {
      const next = meta.tabValue || { 待开始: 'upcoming', 进行中: 'ongoing', 候补中: 'waitlisted', 已结束: 'ended', 已取消: 'cancelled' }[label];
      return change(next);
    }
    case 'm-ticket-refund':
      return [set('ticket_refunded', 1), ...change('refunded'), feedback('退票已提交 · 电子票失效')];
    case 'm-checkin-scan': {
      const validCode = {
        op: '&&',
        left: { fn: 'contains', args: ['XJ-SINGER-SEED01 XJ-SINGER-PEND01', widget('checkin_code_input')] },
        right: { op: '>=', left: { fn: 'length', args: [widget('checkin_code_input')] }, right: 14 },
      };
      return { cases: [
        {
          label: '无效或非本场票码',
          when: { fn: 'not', args: [validCode] },
          actions: [feedback('核销失败：无效或非本场票码，请核对电子票号')],
        },
        {
          label: '有效票码首次扫码',
          when: equals('checkin_done', 0),
          actions: [set('checkin_done', 1), set('points_balance', add('points_balance', 20)), set('credit_score', add('credit_score', 2)), ...change('checkin-success'), feedback('签到状态：已核销 · 青春值 +20')],
        },
        {
          label: '重复扫码拦截',
          else: true,
          actions: [...change('duplicate-rejected'), feedback('签到状态：已核销 · 拒绝重复扫码')],
        },
      ] };
    }
    case 'm-checkin-approve':
      return writeStatus('registration_approved', 1, '报名状态：审核通过 · 可凭电子票签到');
    case 'm-checkin-settle-noshow':
      return choose('首次结算', equals('noshow_settled', 0),
        [set('noshow_settled', 1), set('credit_score', add('credit_score', -15)), feedback('结算完成 · 爽约记入信用档案 −15')],
        [feedback('该场活动已结算 · 未重复扣分')]);
    case 'm-org-cancel-activity':
    case 'adm-act-force-cancel':
      return writeStatus('activity_cancelled', 1, '活动状态：已取消 · 批量退款待处理');
    case 'adm-ord-refund-resolve':
      return writeStatus('refund_resolved', 1, '退款状态：已确认 · 处理完成');
    case 'adm-usr-approve':
      return writeStatus('user_verified', /拒绝|驳回/.test(label) ? 0 : 2,
        /拒绝|驳回/.test(label) ? '认证审核：未通过' : '认证审核：已通过 · 学生可进入报名');
    case 'adm-usr-ban':
      return choose('解封当前演示账号', equals('user_banned', 1),
        writeStatus('user_banned', 0, '账号状态：已解封 · 恢复登录和报名'),
        writeStatus('user_banned', 1, '账号状态：已封禁 · 停止登录和报名'));
    case 'adm-ann-publish':
      return choose('填写公告标题', { op: '!=', left: widget('announcement_title'), right: '' },
        [set('ann_published', 1), set('announcement_status', widget('announcement_title')),
          feedback(concat('已发布 · ', read('announcement_status')))],
        [feedback('请填写公告标题')]);
    case 'adm-ann-archive':
      return [set('ann_published', 0), set('announcement_status', '该公告已下线'), feedback('系统公告：该公告已下线')];
    case 'm-chat-send':
      return { cases: [{ label: '发送非空消息', when: { op: '!=', left: widget('chat_input'), right: '' },
        actions: message(widget('chat_input')) }] };
    case 'm-chat-quick-reply':
      return message(label.startsWith('请问') ? '请问活动当天的具体集合地点和签到时间是？' : '如果临时有课不能参加，最晚几点前可以退票？');
    case 'm-search-keyword':
      return { cases: [
        { label: '匹配活动样例', when: { op: '||', left: { op: '==', left: widget(nodeId), right: '' },
          right: { fn: 'contains', args: ['十佳歌手 外拍 AI 讲座 社团', widget(nodeId)] } }, actions: change('results') },
        { label: '无匹配活动', else: true, actions: change('empty') },
      ] };
    case 'm-pts-redeem-coupon':
    case 'm-pts-redeem-priority': {
      const cost = id.endsWith('coupon') ? 30 : 50;
      return choose('余额足够', { op: '>=', left: read('points_balance'), right: cost },
        [set('points_balance', add('points_balance', -cost)), pointStatus()], change('insufficient-blocked'));
    }
    case 'adm-pts-rule-save':
      return writeStatus('points_rule_status', '新积分规则已生效', '青春值规则：新配置已生效');
    case 'm-interests-save':
      return [set('interest_preference', '使用已保存的兴趣推荐'), ...go('m-home')];
  }
  if (meta.tabAttr && ctx.stateNames.includes(meta.tabValue)) return change(meta.tabValue);
  if (meta.href) {
    const target = resolveRouteToPageId(meta.href, ctx.iaRoutes);
    if (target && pageIds.has(target)) return [{ type: 'link', page: target }];
  }
  if (!id) {
    if (ctx.rpPageId === 'm_ticket_detail' && /已签到|已核销/.test(label) && node.tag === 'BUTTON') return change('checked-in');
    if (ctx.rpPageId === 'm_profile' && /信用分|信用档案/.test(label) && node.tag === 'BUTTON') return change('credit-log');
    return [];
  }

  const descriptors = INTERACTION_WIRING[id] || [];
  return descriptors.flatMap((action) => {
    if (action.kind === 'link') return go(action.pageId);
    if (action.kind === 'panelState') return change(action.state);
    // Keep a visible result for actions with a captured destination or a local business status.
    if (descriptors.some((entry) => entry.kind === 'link')) return [];
    return [feedback(action.message)];
  });
}
