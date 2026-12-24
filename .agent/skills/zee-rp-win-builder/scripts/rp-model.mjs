/**
 * 校聚业务状态 → Axure 全局变量。
 *   变量      可写的最小状态（票券、活动、积分、未读……）
 *   派生值    统计数、合计金额、可见条件，一律由变量即时算出，不另存副本，避免各页数字对不上
 *   写入动作  报名、退票、取消、核销等业务操作对变量的完整影响
 */
export const v = (variable) => ({ variable });
export const it = (item) => ({ item });
export const w = (ref) => ({ widget: { ref } });
const bin = (op, left, right) => ({ op, left, right });

export const add = (...xs) => {
  const flat = xs.flat().filter((x) => x !== 0);
  const constant = flat.filter((x) => typeof x === 'number').reduce((a, b) => a + b, 0);
  const rest = flat.filter((x) => typeof x !== 'number');
  if (!rest.length) return constant;
  const sum = rest.reduce((a, b) => bin('+', a, b));
  return constant > 0 ? bin('+', sum, constant) : constant < 0 ? bin('-', sum, -constant) : sum;
};
export const sub = (a, b) => (b === 0 ? a : typeof a === 'number' && typeof b === 'number' ? a - b : bin('-', a, b));
export const mul = (...xs) => {
  if (xs.includes(0)) return 0;
  const constant = xs.filter((x) => typeof x === 'number').reduce((a, b) => a * b, 1);
  const rest = xs.filter((x) => typeof x !== 'number');
  if (!rest.length) return constant;
  const product = rest.reduce((a, b) => bin('*', a, b));
  return constant === 1 ? product : bin('*', product, constant);
};
const js = { '==': (a, b) => a === b, '!=': (a, b) => a !== b, '>': (a, b) => a > b, '<': (a, b) => a < b, '>=': (a, b) => a >= b, '<=': (a, b) => a <= b };
const cmp = (op) => (a, b) => (typeof a !== 'object' && typeof b !== 'object' ? js[op](a, b) : bin(op, a, b));
export const [eq, ne, gt, lt, ge, le] = ['==', '!=', '>', '<', '>=', '<='].map(cmp);
export const and = (...xs) => {
  const rest = xs.flat().filter((x) => x !== true);
  if (rest.includes(false)) return false;
  return rest.length ? rest.reduce((a, b) => bin('&&', a, b)) : true;
};
export const or = (...xs) => {
  const rest = xs.flat().filter((x) => x !== false);
  if (rest.includes(true)) return true;
  return rest.length ? rest.reduce((a, b) => bin('||', a, b)) : false;
};
const fn = (name, ...args) => ({ fn: name, args });
export const has = (text, piece) => fn('contains', text, piece);
export const num = (x) => fn('number', x);
export const T = (x) => (typeof x === 'number' ? String(x) : fn('text', x));
export const cat = (...parts) => {
  const out = [];
  for (const p of parts.flat()) {
    if (p === '') continue;
    if (typeof p === 'string' && typeof out.at(-1) === 'string') out[out.length - 1] += p;
    else out.push(p);
  }
  return out.length === 0 ? '' : out.length === 1 ? out[0] : fn('concat', ...out);
};
export const set = (variable, value) => ({ type: 'set-variable', variable, value });

export const ACT_KEYS = ['singer', 'photo', 'ai_talk', 'marathon', 'cat_diary', 'hackathon', 'new'];
const ORG_FLAGS = { published: 'pb', pending_review: 'pd', rejected: 'rj', cancelled: 'cn', unpublished: 'us', draft: 'dr', ended: 'ed' };
const TICKET_FLAGS = { active: 'ta', checked_in: 'tc', refunded: 'tr', no_show: 'tn' };

/** 演示账号名下可能出现的全部电子票；new_* 是运行中新买的。 */
export const TICKETS = {
  1: { act: 'singer', tier: 'singer_early', status: 'active', paid: 15 },
  photo_1: { act: 'photo', tier: 'photo_free', status: 'active', paid: 0 },
  checkedin: { act: 'ai_talk', tier: 'ai_free', status: 'checked_in', paid: 0 },
  refunded: { act: 'marathon', tier: 'run_free', status: 'refunded', paid: 0 },
  new_singer: { act: 'singer', tier: 'singer_normal', paid: 30 },
  new_marathon: { act: 'marathon', tier: 'run_free', paid: 0 },
  new_hackathon: { act: 'hackathon', tier: 'hack_free', paid: 0 },
  new_new: { act: 'new', tier: 'new_1', paid: 15 },
};
export const CATEGORIES = ['全部', '演出', '讲座', '比赛', '聚会', '运动', '志愿'];
export const INTERESTS = {
  show: '演出', music: '音乐', talk: '讲座', study: '学术', contest: '比赛', photo: '摄影', party: '聚会',
  sport: '运动', pe: '体育', outdoor: '户外', volunteer: '志愿', charity: '公益', art: '艺术',
};
export const USERS = ['unverified', 'a', 'b', 'lowcredit', 'org_music', 'org_photo'];
export const USER_NAMES = { unverified: '林小满', a: '陈星河', b: '周清扬', lowcredit: '赵爽约', org_music: '星尘校园音乐社', org_photo: '光影摄影社' };
export const COSTS = { coupon: 30, priority_pass: 50, merch: 80 };
export const ANN_SLOTS = ['n1', 'n2', 'n3'];
export const CHAT_SLOTS = 4;
export const CREDIT = { max: 120, bonus: 2, penalty: 15, priority: 90 };
export const PAGE_SIZE = 5;

export function buildModel(ir) {
  const page = (id) => ir.pages.find((p) => p.page_id === id);
  const catalog = page('m-home').facts.catalog;
  const acts = catalog.activities;
  const search = page('m-search')?.facts;
  const impact = page('admin-activities')?.facts.cancel_impact || {};
  const variables = {};
  const declare = (name, value) => { variables[name] = { type: typeof value === 'number' ? 'number' : 'text', value }; };

  // ---- 账号与资产
  declare('user_name', '陈星河');
  declare('persona_new', 0);
  declare('user_verified', 1);
  declare('user_banned', 0);
  declare('points_balance', 65);
  declare('credit_score', 100);
  declare('coupon_count', 1);
  declare('priority_count', 0);
  for (const x of ['points_saved', 'coupon_saved']) declare(x, x === 'points_saved' ? 20 : 0);
  for (const [k, on] of Object.entries({ show: 1, music: 1, photo: 1 })) declare(`interest_${k}`, on);
  for (const k of Object.keys(INTERESTS)) if (!variables[`interest_${k}`]) declare(`interest_${k}`, 0);
  // ---- 活动与票种
  const initialStatus = (k) => (k === 'new' ? 'none' : k === 'hackathon' ? 'pending_review' : 'published');
  for (const k of ACT_KEYS) {
    declare(`org_${k}`, initialStatus(k));
    for (const [status, flag] of Object.entries(ORG_FLAGS)) declare(`${flag}_${k}`, initialStatus(k) === status ? 1 : 0);
    declare(`fav_${k}`, k === 'ai_talk' ? 1 : 0);
    for (const t of acts[k].tiers) declare(`tier_left_${t.key}`, t.left);
    declare(`reviewed_${k}`, 0);
  }
  for (const k of ['photo', 'cat_diary']) { declare(`wait_${k}`, k === 'cat_diary' ? 1 : 0); declare(`queue_${k}`, acts[k].queue); }
  for (const [name, field] of [['new_title', 'title'], ['new_category', 'category'], ['new_location', 'location'], ['new_start', 'start']]) declare(name, acts.new[field]);
  CATEGORIES.slice(1).forEach((c, i) => declare(`new_cat_${i + 1}`, c === acts.new.category ? 1 : 0));
  // ---- 票券
  for (const [k, t] of Object.entries(TICKETS)) {
    for (const [status, flag] of Object.entries(TICKET_FLAGS)) declare(`${flag}_${k}`, t.status === status ? 1 : 0);
    declare(`batch_${k}`, 0);
    declare(`paid_${k}`, t.paid);
  }
  // ---- 当前选中的实体
  declare('selected_activity', 'singer');
  declare('selected_ticket', '1');
  declare('target_id', '');
  declare('target_title', '');
  // ---- 筛选与分页
  declare('home_category', '全部');
  declare('home_sort', 'interest');
  CATEGORIES.forEach((c, i) => declare(`home_cat_${i}`, i === 0 ? 1 : 0));
  declare('search_kw', '');
  for (const [name, value] of Object.entries({ search_time: 'all', search_location: 'all', search_price: 'all', search_sort: 'heat' })) declare(name, value);
  for (const k of ACT_KEYS) for (const f of ['time', 'location', 'price', 'kw']) declare(`hit_${f}_${k}`, 1);
  declare('ticket_tab', 'upcoming');
  declare('dash_range', '7d');
  for (const [name, options] of Object.entries(FILTER_OPTIONS)) {
    declare(name, options[0]);
    options.forEach((o) => declare(`${name}_${o}`, o === options[0] ? 1 : 0));
  }
  for (const id of ['admin_activities', 'admin_order_rows', 'admin_announcements', 'checkin_roster']) declare(`${id}_page`, 1);
  // ---- 结算
  declare('checkout_tier', 'singer_normal');
  declare('checkout_tier_name', '普通票');
  declare('checkout_title', acts.singer.title);
  declare('checkout_price', 30);
  declare('checkout_discount', 0);
  declare('coupon_applied', 0);
  // ---- 核销
  declare('scan_result', 'ready');
  declare('scan_message', '');
  declare('used_codes', '');
  declare('scanned_code', '');
  declare('checkin_active', acts.singer.active);
  declare('checkin_done', 0);
  declare('checkin_pending', 1);
  declare('pend_rejected', 0);
  // ---- 消息
  declare('unread_business', 1);
  declare('unread_chat', 1);
  declare('annread_1', 1);
  declare('annread_2', 0);
  declare('ann_on_1', 1);
  declare('ann_on_2', 1);
  declare('ann_seq', 0);
  for (const n of ANN_SLOTS) {
    declare(`annread_${n}`, 0); declare(`ann_on_${n}`, 0);
    declare(`ann_title_${n}`, ''); declare(`ann_text_${n}`, ''); declare(`ann_level_${n}`, 'info');
  }
  declare('chat_thread', 'photo');
  declare('chat_title', acts.photo.title);
  for (const t of ['photo', 'other']) {
    declare(`chat_sent_${t}`, 0);
    for (let i = 1; i <= CHAT_SLOTS; i++) declare(`chat_${t}_${i}`, '');
  }
  declare('chat_preview', '光影摄影社：社团会准备 6 台旁轴胶片机供大家轮流…');
  // ---- 青春值
  declare('rule_checkin', 20);
  declare('rule_review', 10);
  declare('rule_invite_friend', 15);
  declare('rule_publish_quality_activity', 30);
  declare('rule_validity', 180);
  declare('award_checkin', 20);
  declare('award_review', 10);
  for (const k of ['checkin', 'review', 'priority', 'merch', 'merch_back', 'coupon_1', 'coupon_2', 'coupon_3']) declare(`ledger_${k}`, 0);
  declare('ledger_kw_hit_checkin', 1);
  for (const k of LEDGER_ITEMS) if (!variables[`ledger_kw_hit_${k}`]) declare(`ledger_kw_hit_${k}`, 1);
  declare('rdm_1', 'pending_audit');
  declare('rdm_merch', 'none');
  declare('rdm_open_1', 1);
  declare('rdm_open_merch', 0);
  declare('redeem_error', '');
  declare('noshow_once', 0);
  // ---- 评价
  declare('review_rating', 5);
  for (let i = 1; i <= 6; i++) declare(`review_tag_${i}`, i === 2 || i === 4 ? 1 : 0);
  for (let i = 1; i <= 4; i++) declare(`review_photo_${i}`, i === 1 ? 1 : 0);
  declare('review_tab', 'submit');
  declare('review_text', '');
  declare('reply_2', 0);
  declare('reply_text', '');
  declare('album_open', 1);
  // ---- 后台审核
  for (const u of USERS) {
    const status = { unverified: 'unverified', org_music: 'pending' }[u] || 'verified';
    declare(`verify_${u}`, status);
    declare(`verified_${u}`, status === 'verified' ? 1 : 0);
    declare(`ban_${u}`, 0);
  }
  declare('submitted_unverified', 0);
  declare('auth_uploaded', 0);
  declare('refund_singer_eb_2', 'pending_review');
  declare('refund_open_2', 1);
  declare('kpi_refund_done', 1);
  declare('kpi_refund_batch', 0);
  declare('complaint_1', 'open');
  declare('complaint_2', 'open');
  declare('complaint_open_1', 1);
  declare('complaint_open_2', 1);
  // ---- 规范页演示
  declare('spec_platform', 'mobile');
  declare('spec_ban', 0);
  declare('spec_loading', 1);
  declare('token_copied', 0);
  declare('token_name', '');
  declare('pub_cover', 1);

  // ======== 派生值 ========
  const sumOf = (keys, make) => add(...keys.map(make));
  const quota = (k) => acts[k].tiers.reduce((n, t) => n + t.quota, 0);
  const left = (k) => sumOf(acts[k].tiers, (t) => v(`tier_left_${t.key}`));
  const occupied = (k) => sub(quota(k), left(k));
  const exists = (k) => (k === 'new' ? sub(1, eqZero('new')) : 1);
  // 新活动是否已创建：七个状态标志之和。
  function eqZero(k) { return sub(1, sumOf(Object.values(ORG_FLAGS), (f) => v(`${f}_${k}`))); }
  const annKeys = ['1', '2', ...ANN_SLOTS];
  const student = sub(1, v('persona_new'));
  const homeHits = (k) => {
    const i = CATEGORIES.indexOf(acts[k].category);
    return k === 'new' ? add(v('home_cat_0'), ...CATEGORIES.slice(1).map((_, n) => mul(v(`home_cat_${n + 1}`), v(`new_cat_${n + 1}`)))) : add(v('home_cat_0'), v(`home_cat_${i}`));
  };
  const searchHit = (k) => mul(v(`pb_${k}`), v(`hit_time_${k}`), v(`hit_location_${k}`), v(`hit_price_${k}`), v(`hit_kw_${k}`));
  const published = sumOf(ACT_KEYS, (k) => v(`pb_${k}`));
  const pending = sumOf(ACT_KEYS, (k) => v(`pd_${k}`));
  const total = add(ACT_KEYS.length - 1, exists('new'));
  const ledgerSum = sumOf(LEDGER_ITEMS, (k) => (k === '1' ? 1 : v(`ledger_${k}`)));

  // 后台订单列表：固定的旧订单按状态计数，演示账号的票随变量走。
  const orderRep = page('admin-orders')?.frames.flatMap((f) => findAll(f.body.root, (n) => n.kind === 'repeater'))[0];
  const fixedOrders = (orderRep?.rows || []).filter((r) => !/^(new|wl)_/.test(r.key));
  const orderCount = (status) => {
    const fixed = fixedOrders.filter((r) => !(r.key in TICKETS));
    const base = (s) => fixed.filter((r) => r.values.status === s);
    const flag = TICKET_FLAGS[status];
    const mine = flag ? sumOf(Object.keys(TICKETS), (k) => v(`${flag}_${k}`)) : 0;
    // 活动取消后其有效票全部转为退票；歌手赛结算后其余有效票转为爽约。
    const moved = (act) => base('active').filter((r) => r.values.activity_id === act || activityKey(r.values.activity_id) === act).length;
    const cancelled = sumOf(ACT_KEYS, (k) => mul(v(`cn_${k}`), moved(k)));
    const settled = mul(v('ed_singer'), moved('singer'));
    const drift = { active: sub(0, add(cancelled, settled)), refunded: cancelled, no_show: settled }[status] || 0;
    return add(base(status).length, mine, drift);
  };

  const alias = {
    unread_ann: sumOf(annKeys, (k) => mul(v(`annread_${k}`), v(`ann_on_${k}`))),
    interest_count: sumOf(Object.keys(INTERESTS), (k) => v(`interest_${k}`)),
    fav_count: mul(student, sumOf(ACT_KEYS, (k) => v(`fav_${k}`))),
    home_count: sumOf(ACT_KEYS, (k) => mul(v(`pb_${k}`), homeHits(k))),
    search_count: sumOf(ACT_KEYS, searchHit),
    checkout_total: sub(v('checkout_price'), v('checkout_discount')),
    noshow_count: add(v('tn_1'), v('tn_new_singer')),
    org_occupied: sumOf(ACT_KEYS, occupied),
    org_checked: add(1, v('checkin_done')),
    checkin_roster_total: acts.singer.active + 1,
    kpi_act_total: total,
    kpi_act_published: published,
    kpi_act_pending: pending,
    kpi_act_rejected: sumOf(ACT_KEYS, (k) => v(`rj_${k}`)),
    kpi_act_cancelled: sumOf(ACT_KEYS, (k) => v(`cn_${k}`)),
    admin_activities_total: add(mul(v('act_filter_all'), total), mul(v('act_filter_pending_review'), pending), mul(v('act_filter_published'), published)),
    kpi_user_total: 7,
    // 管理员本人也计入已认证人数。
    kpi_user_verified: add(1, ...USERS.map((u) => v(`verified_${u}`))),
    kpi_user_active: add(1, ...USERS.map((u) => v(`verified_${u}`))),
    kpi_user_pending: sub(USERS.length, sumOf(USERS, (u) => v(`verified_${u}`))),
    kpi_user_banned: sumOf(USERS, (u) => v(`ban_${u}`)),
    kpi_refund_pending: v('refund_open_2'),
    kpi_complaint_open: add(v('complaint_open_1'), v('complaint_open_2')),
    kpi_rdm_pending: add(v('rdm_open_1'), v('rdm_open_merch')),
    kpi_ledger_total: ledgerSum,
    ledger_count: ledgerSum,
    redemption_count: add(1, ...['coupon_1', 'coupon_2', 'coupon_3', 'priority', 'merch'].map((k) => v(`ledger_${k}`))),
    admin_announcements_total: add(2, v('ann_seq')),
    kpi_ann_online: sumOf(annKeys, (k) => v(`ann_on_${k}`)),
  };
  // 演示账号名下原本就有 checkedin，核销数只看歌手赛。
  alias.unread_total = add(v('unread_business'), v('unread_chat'), alias.unread_ann);
  const newOrders = sumOf(Object.keys(TICKETS).filter((k) => k.startsWith('new_')), (k) => sumOf(Object.values(TICKET_FLAGS), (f) => v(`${f}_${k}`)));
  alias.admin_orders_total = add(327, newOrders);
  alias.admin_order_rows_total = add(mul(v('order_filter_all'), add(fixedOrders.length, newOrders)),
    ...FILTER_OPTIONS.order_filter.slice(1).map((s) => mul(v(`order_filter_${s}`), orderCount(s))));

  /** 文本里动态数字对应的表达式；文本型变量直接返回变量。 */
  const expr = (name, ctx = {}) => {
    if (name === 'chat_count') return add(Number(ctx.value), v(`chat_sent_${ctx.thread}`));
    if (name === 'review_count' || name === 'award_1') return Number(ctx.value);
    const award = /^award_redeem_(\d+)$/.exec(name);
    if (award) return Number(award[1]);
    if (name in alias) return alias[name];
    if (name in variables) return v(name);
    const family = /^(occ|left)_(\w+)$/.exec(name);
    if (family && acts[family[2]]) return family[1] === 'occ' ? occupied(family[2]) : left(family[2]);
    throw new Error(`没有为动态文本「${name}」定义变量或算法`);
  };
  const isText = (name) => variables[name]?.type === 'text';

  /** 某个状态区域显示指定取值的条件。 */
  const when = (name, value) => {
    const on = value === '1';
    const flag = (cond) => (on ? cond : negate(cond));
    let m;
    if ((m = /^tk_(\w+)$/.exec(name))) return eq(v(`${TICKET_FLAGS[value]}_${m[1]}`), 1);
    if ((m = /^org_(\w+)$/.exec(name))) return eq(v(`${ORG_FLAGS[value]}_${m[1]}`), 1);
    if ((m = /^live_(\w+)$/.exec(name))) return eq(v(`cn_${m[1]}`), on ? 0 : 1);
    if ((m = /^seat_(.+)$/.exec(name))) {
      const used = has(v('used_codes'), `|${m[1]}|`);
      if (value === 'checked_in') return used;
      if (value === 'pending_approval') return and(eq(v('checkin_pending'), 1), eq(v('pend_rejected'), 0));
      if (value === 'rejected') return eq(v('pend_rejected'), 1);
      const approved = m[1] === 'XJ-SINGER-PEND01' ? [eq(v('checkin_pending'), 0), eq(v('pend_rejected'), 0)] : [];
      return and(eq(v('ed_singer'), value === 'no_show' ? 1 : 0), ...approved, { fn: 'not', args: [used] });
    }
    if ((m = /^limit_(\w+)$/.exec(name))) {
      const held = Object.entries(TICKETS).filter(([, t]) => t.tier === m[1]);
      const count = add(...held.map(([k]) => add(v(`ta_${k}`), v(`tc_${k}`))));
      const limit = Object.values(acts).flatMap((a) => a.tiers).find((t) => t.key === m[1]).limit;
      return on ? ge(count, limit) : lt(count, limit);
    }
    if ((m = /^afford_(\w+)$/.exec(name))) return on ? ge(v('points_balance'), COSTS[m[1]]) : lt(v('points_balance'), COSTS[m[1]]);
    if ((m = /^review_star_(\d)$/.exec(name))) return on ? ge(v('review_rating'), Number(m[1])) : lt(v('review_rating'), Number(m[1]));
    if (name === 'has_unread') return flag(gt(alias.unread_total, 0));
    if (name === 'has_coupon') return flag(gt(v('coupon_count'), 0));
    if (name === 'noshow_settled') return eq(v('ed_singer'), on ? 1 : 0);
    if (name === 'credit_tier') return { top: ge(v('credit_score'), 100), priority: and(lt(v('credit_score'), 100), ge(v('credit_score'), CREDIT.priority)), low: lt(v('credit_score'), CREDIT.priority) }[value];
    if (name === 'search_dirty') {
      const same = [eq(v('search_kw'), ''), ...['search_time', 'search_location', 'search_price'].map((x) => eq(v(x), 'all')), eq(v('search_sort'), 'heat')];
      return on ? or(ne(v('search_kw'), ''), ...['search_time', 'search_location', 'search_price'].map((x) => ne(v(x), 'all')), ne(v('search_sort'), 'heat')) : and(...same);
    }
    if (!(name in variables)) throw new Error(`没有为状态区域「${name}」定义变量`);
    return eq(v(name), variables[name].type === 'number' ? Number(value) : value);
  };
  function negate(cond) {
    const flip = { '>': '<=', '<': '>=', '>=': '<', '<=': '>', '==': '!=', '!=': '==' };
    return typeof cond === 'boolean' ? !cond : flip[cond.op] ? { ...cond, op: flip[cond.op] } : { fn: 'not', args: [cond] };
  }

  /** 列表项是否出现（0/1 表达式），以及不同排序下的先后。 */
  const list = (id, items, frameId) => {
    const keys = items.map((i) => i.key);
    const plain = (vis) => ({ keys, vis, orders: [{ when: true, keys }] });
    if (id === 'tickets') {
      const flags = { upcoming: ['ta'], ended: ['tc', 'tn'], cancelled: ['tr'] }[frameId] || [];
      return plain((k) => mul(student, add(...flags.map((f) => v(`${f}_${k}`)))));
    }
    if (id === 'waitlist') return plain((k) => mul(student, v(`wait_${k}`)));
    if (id === 'favorites') return plain((k) => mul(student, v(`fav_${k}`)));
    if (id === 'org_cards') return plain((k) => (k === 'new' ? exists('new') : 1));
    if (id === 'announcements') return plain((k) => v(`ann_on_${k}`));
    if (id === 'redemptions' || id === 'admin_redemptions') return plain((k) => (/^\d$/.test(k) ? 1 : v(`ledger_${k}`)));
    if (id === 'ledger') return plain((k) => (k === '1' ? 1 : v(`ledger_${k}`)));
    if (id === 'points_ledger') return plain((k) => mul(k === '1' ? 1 : v(`ledger_${k}`), v(`ledger_kw_hit_${k}`)));
    if (id === 'credit_log') return plain((k) => ({ crd_seed_1: 1, checkin_bonus: v('ledger_checkin'), no_show_penalty: v('noshow_once') }[k]));
    if (id === 'refund_rows') {
      const all = v('refund_filter_all');
      return plain((k) => {
        if (k === 'singer_eb_2') return add(all, v('refund_filter_abnormal_dispute'));
        if (k === 'refunded') return add(all, v('refund_filter_user_refund'));
        const ticket = k.replace(/_batch$/, '');
        const batch = k !== ticket;
        return mul(batch ? v(`batch_${ticket}`) : sub(v(`tr_${ticket}`), v(`batch_${ticket}`)), add(all, v(`refund_filter_${batch ? 'activity_cancel' : 'user_refund'}`)));
      });
    }
    if (id === 'search_results') {
      const table = search.search_all.rows.filter((r) => r.search_time === 'all' && r.search_location === 'all' && r.search_price === 'all');
      return { keys, vis: searchHit, orders: table.map((r) => ({ when: eq(v('search_sort'), r.search_sort), keys: r.order })) };
    }
    throw new Error(`没有为列表「${id}」定义出现条件`);
  };

  // ======== 写入动作 ========
  const setOrg = (k, status) => [set(`org_${k}`, status), ...Object.entries(ORG_FLAGS).map(([s, f]) => set(`${f}_${k}`, s === status ? 1 : 0))];
  const setTicket = (k, status) => Object.entries(TICKET_FLAGS).map(([s, f]) => set(`${f}_${k}`, s === status ? 1 : 0));
  const setOption = (name, value) => [set(name, value), ...FILTER_OPTIONS[name].map((o) => set(`${name}_${o}`, o === value ? 1 : 0))];
  const setHomeCategory = (value) => [set('home_category', value), ...CATEGORIES.map((c, i) => set(`home_cat_${i}`, c === value ? 1 : 0))];

  /** 取消活动：全部有效票转退票、候补清空、名额释放、批量退款入账。 */
  const cancelActivity = (k) => {
    const held = Object.keys(TICKETS).filter((t) => TICKETS[t].act === k);
    const base = quota(k) - acts[k].tiers.reduce((n, t) => n + t.left, 0);
    const refunds = add(occupied(k), (impact[k] ?? base) - base);
    return [
      set('kpi_refund_batch', add(v('kpi_refund_batch'), refunds)),
      set('kpi_refund_done', add(v('kpi_refund_done'), refunds)),
      ...held.flatMap((t) => [set(`batch_${t}`, add(v(`batch_${t}`), v(`ta_${t}`))), set(`tr_${t}`, add(v(`tr_${t}`), v(`ta_${t}`))), set(`ta_${t}`, 0)]),
      ...acts[k].tiers.map((t) => set(`tier_left_${t.key}`, t.quota)),
      ...(k === 'photo' || k === 'cat_diary' ? [set(`wait_${k}`, 0), set(`queue_${k}`, 0)] : []),
      ...(k === 'singer' ? [set('checkin_active', 0), set('checkin_pending', 0)] : []),
      ...setOrg(k, 'cancelled'),
    ];
  };
  /** 出票：扣名额、核销优惠券、记录实付。 */
  const buyTicket = (k) => {
    const ticket = `new_${k}`;
    const { tier } = TICKETS[ticket];
    return [
      set(`paid_${ticket}`, alias.checkout_total),
      ...setTicket(ticket, 'active'), set(`batch_${ticket}`, 0),
      set(`tier_left_${tier}`, sub(v(`tier_left_${tier}`), 1)),
      set('coupon_count', sub(v('coupon_count'), v('coupon_applied'))),
      ...(k === 'singer' ? [set('checkin_active', add(v('checkin_active'), 1))] : []),
      set('selected_ticket', ticket),
    ];
  };
  const refundTicket = (t) => {
    const { act, tier } = TICKETS[t];
    return [
      ...setTicket(t, 'refunded'),
      set('kpi_refund_done', add(v('kpi_refund_done'), 1)),
      // 满员活动退票后由候补首位递补，名额不回到余票。
      ...(act === 'photo' ? [set('queue_photo', sub(v('queue_photo'), 1))] : [set(`tier_left_${tier}`, add(v(`tier_left_${tier}`), 1))]),
      ...(act === 'singer' ? [set('checkin_active', sub(v('checkin_active'), 1))] : []),
    ];
  };
  const chooseTier = (tier) => [set('checkout_tier', tier.key), set('checkout_tier_name', tier.name), set('checkout_price', tier.price)];
  const startCheckout = (k) => {
    const tier = acts[k].tiers.at(-1);
    return [set('checkout_title', k === 'new' ? v('new_title') : acts[k].title), ...chooseTier(tier), set('coupon_applied', 0), set('checkout_discount', 0)];
  };
  const keywordHits = (field, haystacks, input) => ({
    empty: Object.keys(haystacks).map((k) => set(`${field}_${k}`, 1)),
    // 命中数 = 去掉关键词后变短的长度 ÷ 关键词长度，得到 0 或 1。
    typed: Object.entries(haystacks).map(([k, text]) => {
      const kw = { fn: 'lower', args: [input] };
      const length = (x) => ({ fn: 'length', args: [x] });
      return set(`${field}_${k}`, bin('/', sub(length(text), length({ fn: 'remove', args: [text, kw] })), length(kw)));
    }),
  });
  const reset = () => Object.entries(variables).map(([name, { value }]) => set(name, value));

  /** 状态区域可能取到的全部值；采集里缺画面时据此补齐或告警。 */
  const domain = (name) => {
    let m;
    if (name === 'tk_1@checkin') return ['active', 'checked_in', 'no_show', 'refunded'];
    if (/^tk_/.test(name)) return [];
    if ((m = /^org_(?!music|photo$)(\w+)$/.exec(name)) || name === 'org_photo') {
      const k = m ? m[1] : 'photo';
      return ['published', 'unpublished', 'cancelled', ...({ singer: ['ended'], hackathon: ['pending_review', 'rejected'], new: ['pending_review', 'rejected', 'draft'] }[k] || [])];
    }
    if ((m = /^seat_(.+)$/.exec(name))) return ['active', 'checked_in', 'no_show', ...(m[1] === 'XJ-SINGER-PEND01' ? ['pending_approval', 'rejected'] : [])];
    if (/^ann_level_n/.test(name)) return ['important', 'warning', 'info'];
    if (name === 'review_star_1') return ['1']; // 评分最低 1 星
    if (/^(live|fav|wait|annread|ban|review_photo|review_tag|review_star)_/.test(name)) return ['0', '1'];
    if (['has_unread', 'has_coupon', 'user_verified', 'user_banned', 'coupon_applied', 'noshow_settled', 'search_dirty', 'unread_business', 'unread_chat', 'checkin_pending', 'spec_ban', 'spec_loading', 'token_copied'].includes(name)) return ['0', '1'];
    return [];
  };
  const repeaterCount = (id) => alias[{ home_activities: 'home_count', admin_orders: 'admin_order_rows_total' }[id] || `${id}_total`];

  return {
    domain, negate, repeaterCount, CHAT_SLOTS,
    variables, acts, search, catalog, expr, isText, when, list, impact,
    published, occupied, left, quota, exists, alias,
    setOrg, setTicket, setOption, setHomeCategory, cancelActivity, buyTicket, refundTicket, chooseTier, startCheckout, keywordHits, reset,
  };
}

export const FILTER_OPTIONS = {
  act_filter: ['all', 'pending_review', 'published'],
  order_filter: ['all', 'active', 'checked_in', 'refunded', 'cancelled', 'no_show'],
  refund_filter: ['all', 'activity_cancel', 'user_refund', 'abnormal_dispute'],
};
export const LEDGER_ITEMS = ['1', 'checkin', 'review', 'coupon_1', 'coupon_2', 'coupon_3', 'priority', 'merch', 'merch_back'];

const activityKey = (id) => (/^act-\d{10,}/.test(id) ? 'new' : String(id).replace(/^act-(pending-)?/, '').replace(/-/g, '_'));

export function findAll(node, test, out = []) {
  if (!node) return out;
  if (test(node)) out.push(node);
  const nested = [...(node.children || []), ...(node.header || []), ...(node.cases || []).map((c) => c.node), ...(node.items || []).map((i) => i.node),
    ...(node.template ? [node.template] : []), ...(node.empty ? [node.empty] : [])];
  nested.forEach((c) => findAll(c, test, out));
  return out;
}

/** 按给定变量取值静态计算表达式；用来判断初始可见性和生成预览。 */
export function evaluate(e, vars, row = null) {
  if (e === null || typeof e !== 'object') return e;
  if ('variable' in e) return vars[e.variable];
  if ('item' in e) return row?.[e.item];
  if ('widget' in e) return '';
  const run = (x) => evaluate(x, vars, row);
  if (e.op) {
    const [a, b] = [run(e.left), run(e.right)];
    const table = { '+': () => a + b, '-': () => a - b, '*': () => a * b, '/': () => (b ? a / b : 0), '==': () => a === b, '!=': () => a !== b, '>': () => a > b, '<': () => a < b, '>=': () => a >= b, '<=': () => a <= b, '&&': () => a && b, '||': () => a || b };
    return table[e.op]();
  }
  const args = e.args.map(run);
  const calls = {
    text: ([a]) => String(a), number: ([a]) => Number(a) || 0, not: ([a]) => !a, lower: ([a]) => a.toLowerCase(), upper: ([a]) => a.toUpperCase(),
    length: ([a]) => a.length, concat: (xs) => xs.join(''), contains: ([a, b]) => a.includes(b), remove: ([a, b]) => a.replace(b, ''),
  };
  return calls[e.fn](args);
}
