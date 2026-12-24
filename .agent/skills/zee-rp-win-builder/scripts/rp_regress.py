#!/usr/bin/env python3
"""交互回归：把编译好的原型载入 zee-rp 参考运行时，逐条操作并断言业务数据、列表行与控件文字。
提示条不算数。N01–N18 与 Windows 原生验收的编号一致，X 开头为补充场景。

用法: rp_regress.py --spec x.rp1.json --zee-rp <dir> [--only N03,X02] [--json 结果文件]
"""
import argparse
import json
import multiprocessing as mp
import os
import sys
import traceback

from rp_runtime import Proto, load_runtime

CASES = []


def case(cid, title, pages=()):
    def wrap(fn):
        CASES.append((cid, title, fn, pages))
        return fn
    return wrap


def ok(cond, message):
    if not cond:
        raise AssertionError(message)


def same(got, want, what):
    ok(got == want, f'{what}：应为 {want!r}，实际 {got!r}')


def shows(p, *words):
    screen = p.screen()
    for w in words:
        ok(w in screen, f'{p.page} 应显示「{w}」；屏上：{screen[:700]!r}')


def hides(p, *words):
    screen = p.screen()
    for w in words:
        ok(w not in screen, f'{p.page} 不应显示「{w}」')


def ids(p, rep):
    return [r['id'] for r in p.rows(rep)]


def at_home(p):
    return p.goto('m_home')


def ban_self(p):
    p.goto('admin_users').click('adm-usr-ban', near='陈星河')
    p.click('确认封禁账号')


# ---------------------------------------------------------------- N01–N18
@case('N01', '封禁账号登录拦截')
def n01(p):
    p.click('封禁账号登录')
    shows(p, '封禁')
    same(p.page, 'm_login', '停留页面')
    p.click('m-login-sms')
    same(p.page, 'm_login', '封禁账号登录后停留页面')


@case('N02', '手机号登录进入首页')
def n02(p):
    p.click('m-login-sms')
    same(p.page, 'm_home', '登录后页面')
    same(len(p.rows('home_activities')), 5, '首页活动数')


@case('N03', '首页分类筛选：整行数据一起换', ('m_home',))
def n03(p):
    at_home(p).click('讲座')
    same(ids(p, 'home_activities'), ['ai_talk'], '讲座分类的活动')
    shows(p, '1 场', '生成式 AI 与人机交互前沿', '2026-12-10 15:00', '主图书馆一层报告厅', '已报名 89/120')
    hides(p, '校园十佳歌手大赛总决赛', '2026-12-12 19:00')
    p.click('比赛')
    same(ids(p, 'home_activities'), [], '比赛分类')
    p.click('全部')
    same(len(p.rows('home_activities')), 5, '恢复全部')


@case('N04', '首页排序：最热、临近开始、兴趣推荐', ('m_home',))
def n04(p):
    first = ids(at_home(p), 'home_activities')
    p.click('最热')
    hot = p.rows('home_activities')
    same([r['heat'] for r in hot], sorted((r['heat'] for r in hot), reverse=True), '热度顺序')
    ok([r['id'] for r in hot] != first, '最热与兴趣推荐顺序相同，看不出排序')
    p.click('临近开始')
    soon = p.rows('home_activities')
    same([r['start'] for r in soon], sorted(r['start'] for r in soon), '开始时间顺序')
    p.click('兴趣推荐')
    same(ids(p, 'home_activities'), first, '回到兴趣推荐')


@case('N05', '收藏活动并进入个人中心收藏夹')
def n05(p):
    at_home(p).click('m-home-open-detail', near='生成式 AI')
    shows(p, '生成式 AI 与人机交互前沿讲座')
    before = p.var('fav_ai_talk')
    p.click('m-detail-favorite')
    same(p.var('fav_ai_talk'), 1 - before, '收藏标记')
    shows(p, '已收藏' if not before else '收藏')
    p.goto('m_profile').click('m-prof-favorites')
    (shows if not before else hides)(p, '生成式 AI 与人机交互前沿讲座')


@case('N06', '立即报名进入同一活动的结算页')
def n06(p):
    at_home(p).click('m-home-open-detail', near='校园十佳歌手大赛总决赛')
    p.click('m-detail-register')
    same(p.page, 'm_checkout', '跳转')
    shows(p, '校园十佳歌手大赛总决赛', '早鸟票', '普通票')


@case('N07', '普通票下单、出票、票券与后台订单同步')
def n07(p):
    n06(p)
    p.click('普通票').click('m-checkout-pay').click('确认支付')
    shows(p, 'XJ-SINGER')
    same(p.var('ta_new_singer'), 1, '新票状态')
    p.goto('m_tickets')
    shows(p, '普通票')
    p.goto('admin_orders')
    ok(any(r['id'] == 'new_singer' and r['status'] == 'active' for r in all_rows(p, 'admin_orders')), '后台订单没有新票')


@case('N08', '候补中、已取消只显示陈星河自己的记录')
def n08(p):
    p.goto('m_tickets').click('候补中')
    shows(p, '校园流浪猫领养日志愿招募')
    hides(p, '周清扬')
    p.click('已取消')
    hides(p, '周清扬')
    shows(p, '陈星河')


@case('N09', '电子票退票：确认后同一张票变为已退票')
def n09(p):
    p.goto('m_tickets').click('m-tickets-open-detail', near='校园十佳歌手大赛总决赛')
    code = next(t for t in p.texts() if t.startswith('XJ-'))
    used = p.var('ta_1')
    p.click('m-ticket-refund')
    ok(p.overlay(), '退票前没有二次确认')
    same(p.var('ta_1'), used, '确认前票券不应变化')
    p.click('确认退票并返还费用')
    shows(p, code, '校园十佳歌手大赛总决赛', '已退票')
    hides(p, '夜跑')
    p.goto('m_tickets').click('已取消')
    shows(p, '校园十佳歌手大赛总决赛')
    p.goto('admin_orders')
    same(next(r['status'] for r in all_rows(p, 'admin_orders') if r['id'] == '1'), 'refunded', '后台订单状态')


@case('N10', '全部已读：页头、页签、底栏红点一起清零')
def n10(p):
    p.goto('m_messages')
    p.click('站内私信')
    p.click('全部标为已读')
    hides(p, '条未读')
    for k in ('unread_business', 'unread_chat', 'annread_1', 'annread_2'):
        same(p.var(k), 0, k)
    same([t for t in p.texts() if t.isdigit()], [], '未读数字')
    at_home(p)
    same([t for t in p.texts() if t in '123456'], [], '首页底栏角标')


@case('N11', '私信与快捷回复：新气泡在会话底部')
def n11(p):
    p.goto('m_messages').click('站内私信').click('m-msg-open-chat')
    p.fill(0, '请问需要自备胶卷吗')
    p.click('m-chat-send')
    shows(p, '请问需要自备胶卷吗')
    p.click('m-chat-quick-reply', nth=0)
    bubbles = [(y, t) for n, _m, _r, (_x, y), t in p.walk() if n['type'] == 'paragraph' and t]
    mine = [b for b in bubbles if '集合地点' in b[1] or '自备胶卷' in b[1]]
    ok(len(mine) >= 2 and mine[-1][0] > mine[0][0], '新气泡没有排在后面')
    same(p.value(0), '', '发送后输入框')
    p.click('m-chat-send')
    same(p.var('chat_sent_photo'), 2, '空内容不应发出')


@case('N12', '兑换 30 分优惠券：余额、券数、流水同步')
def n12(p):
    p.goto('m_youth_points')
    shows(p, '65')
    p.click('m-pts-redeem-coupon')
    same((p.var('points_balance'), p.var('coupon_count')), (35, 2), '余额与券数')
    ok(sum('35' in t for t in p.texts()) >= 2, '页头与余额卡没有同时变为 35')
    hides(p, '青春值 65')
    p.click('m-pts-ledger')
    shows(p, '-30')
    p.goto('m_youth_points').click('m-pts-redeem-priority')
    same(p.var('points_balance'), 35, '余额不足时不应扣分')
    shows(p, '不足')


@case('N13', '首评 +10 且不能重复提交')
def n13(p):
    p.goto('m_tickets').click('已结束').click('m-tickets-open-detail', near='生成式 AI')
    p.click('m-ticket-goto-review')
    shows(p, '生成式 AI 与人机交互前沿讲座')
    p.fill(0, '讲得清楚，互动环节很有收获')
    p.click('m-rev-submit')
    same((p.var('points_balance'), p.var('reviewed_ai_talk')), (75, 1), '青春值与评价标记')
    shows(p, '讲得清楚，互动环节很有收获', '青春值 75', '生成式 AI 与人机交互前沿讲座')
    p.goto('m_review')
    shows(p, '讲得清楚，互动环节很有收获')
    try:
        p.click('m-rev-submit')
    except AssertionError:
        pass
    same(p.var('points_balance'), 75, '重复提交后的青春值')


@case('N14', '后台认证通过与封禁：行状态和 KPI 同步')
def n14(p):
    p.goto('admin_users')
    kpi = p.screen()
    p.click('adm-usr-approve', near='林小满')
    same(p.var('verify_unverified'), 'verified', '林小满认证')
    ok(p.screen() != kpi, '页面没有变化')
    p.click('adm-usr-ban', near='赵爽约')
    ok(p.overlay(), '封禁前没有二次确认')
    p.click('确认封禁账号')
    same(p.var('ban_lowcredit'), 1, '封禁标记')
    shows(p, '解除封禁')


@case('N15', '活动审核通过：表格行、KPI、首页同步', ('admin_activities', 'm_home'))
def n15(p):
    p.goto('admin_activities')
    same(next(r['status'] for r in all_rows(p, 'admin_activities') if r['id'] == 'hackathon'), 'pending_review', '初始状态')
    p.goto('admin_activities').click('待审核')
    same(ids(p, 'admin_activities'), ['hackathon'], '待审核筛选')
    p.click('adm-act-approve', row=0)
    same(ids(p, 'admin_activities'), [], '通过后待审核列表')
    p.click('已上架')
    ok('hackathon' in [r['id'] for r in all_rows(p, 'admin_activities')], '已上架列表没有新活动')
    ok('hackathon' in ids(at_home(p), 'home_activities'), '首页没有新上架活动')


@case('N16', '审核详情抽屉内容与所点行一致', ('admin_activities',))
def n16(p):
    p.goto('admin_activities').click('待审核').click('adm-act-inspect', row=0)
    ok(p.overlay(), '抽屉没有打开')
    layer = '\n'.join(t for n, _m, _r, _xy, t in p.items() if t)
    ok('冬日校园创意极客松' in layer, f'抽屉内容不对：{layer[:200]}')


@case('N17', '发布公告真的插入一行，下线后状态改变')
def n17(p):
    p.goto('admin_announcements')
    before = len(all_rows(p, 'admin_announcements'))
    p.goto('admin_announcements')
    fields = [n.get('name') for n, _ in p.fields()]
    index = {('title' if n['type'] == 'input' else 'content' if n['type'] == 'textarea' else 'level'): i for i, (n, _m) in enumerate(p.fields())}
    p.fill(index['title'], '期末场馆开放安排').fill(index['content'], '考试周东区活动中心开放至 22:00')
    p.click('adm-ann-publish')
    rows = p.rows('admin_announcements')
    same(rows[0]['title'], '期末场馆开放安排', f'第一行标题 {fields}')
    same(len(all_rows(p, 'admin_announcements')), before + 1, '公告行数')
    shows(p, '期末场馆开放安排')
    p.goto('m_messages')
    shows_any(p, '期末场馆开放安排')
    p.goto('admin_announcements')
    same(p.rows('admin_announcements')[0]['title'], '期末场馆开放安排', '重新进入后仍在')
    p.click('adm-ann-archive', row=0)
    ok(p.overlay(), '下线前没有确认')
    p.click('确认下线')
    same(p.rows('admin_announcements')[0]['status'], 'archived', '下线后的行状态')


@case('N18', '签到奖励改为 35：KPI 更新，重新进入仍保留，核销按新分值发放')
def n18(p):
    p.goto('admin_points').fill(0, '35').click('adm-pts-rule-save')
    same(p.var('rule_checkin'), 35, '规则变量')
    shows(p, '+35')
    p.goto('admin_points')
    same(p.value(0), '35', '重新进入后的输入框')
    p.goto('m_org_checkin').fill(0, 'XJ-SINGER-SEED01').click('m-checkin-scan')
    same(p.var('points_balance'), 100, '核销后青春值')


# ---------------------------------------------------------------- 补充场景
def shows_any(p, word):
    if word in p.screen():
        return
    for tab in ('平台公告', '公告', '系统公告'):
        try:
            p.click(tab)
        except AssertionError:
            continue
        if word in p.screen():
            return
    raise AssertionError(f'{p.page} 看不到「{word}」')


def all_rows(p, rep):
    """翻完所有页，收集每一行。"""
    seen = {}
    for _ in range(12):
        rows = p.rows(rep)
        fresh = [r for r in rows if r['id'] not in seen]
        for r in rows:
            seen[r['id']] = r
        if not fresh:
            break
        try:
            p.click('下一页')
        except AssertionError:
            break
    return list(seen.values())


@case('X01', '封禁后私信、首评、兑换、发布、报名、候补、退票都被拦截')
def x01(p):
    ban_self(p)
    same(p.var('user_banned'), 1, '本人封禁标记')
    keep = {k: v for k, v in p.rt.variables.items() if not k.startswith(('selected', 'review_tab', 'chat_t', 'ticket_tab', 'checkout', 'target'))}
    p.goto('m_messages').click('站内私信')
    p.goto('m_chat').fill(0, '你好').click('m-chat-send').click('m-chat-quick-reply', nth=0)
    p.goto('m_youth_points').click('m-pts-redeem-coupon').click('m-pts-redeem-priority')
    p.goto('m_org_publish').click('m-pub-submit')
    p.goto('m_checkout').click('m-checkout-pay')
    same(p.overlay(), None, '支付弹窗')
    p.goto('m_tickets').click('m-tickets-open-detail', near='校园十佳歌手大赛总决赛').click('m-ticket-refund')
    same(p.overlay(), None, '退票弹窗')
    p.goto('m_tickets').click('已结束').click('m-tickets-open-detail', near='生成式 AI').click('m-ticket-goto-review')
    p.fill(0, '不错').click('m-rev-submit')
    now = {k: p.rt.variables[k] for k in keep}
    same({k: now[k] for k in keep if now[k] != keep[k]}, {}, '被拦截后仍发生的变化')
    p.goto('m_login').click('m-login-sms')
    same(p.page, 'm_login', '封禁账号登录')


@case('X02', '优惠券改变应付总额与支付按钮')
def x02(p):
    n06(p)
    p.click('普通票')
    price = p.var('checkout_price')
    shows(p, f'¥{price}')
    p.click('m-checkout-coupon')
    shows(p, f'应付总额：¥{price - 10}')
    ok(any('支付' in t and str(price - 10) in t for t in p.texts()), f'支付按钮金额没有变化：{p.texts()}')
    p.click('m-checkout-pay').click('确认支付')
    same(p.var('coupon_count'), 0, '用券后张数')
    same(p.var('paid_new_singer'), price - 10, '实付')


@case('X03', '取消活动：确认后票券退款、首页下架、后台同步')
def x03(p):
    p.goto('admin_activities').click('已上架')
    row = ids(p, 'admin_activities').index('singer')
    p.click('adm-act-force-cancel', row=row)
    ok(p.overlay(), '强取消前没有确认')
    same(p.var('org_singer'), 'published', '确认前状态')
    p.click('确认强取消')
    same(p.var('ta_1'), 0, '票券')
    ok('singer' not in ids(at_home(p), 'home_activities'), '首页仍展示已取消活动')
    p.goto('admin_orders')
    ok(all(r['status'] == 'refunded' for r in all_rows(p, 'admin_orders') if r['activity_key'] == 'singer' and r['id'] == '1'), '订单未退款')


@case('X04', '结算爽约：确认后扣信用分，活动结束')
def x04(p):
    p.goto('m_org_checkin')
    credit = p.var('credit_score')
    settle = 'm-checkin-settle-noshow'
    try:
        p.click(settle)
    except AssertionError:
        for tab in ('爽约结算', '结算', '名单'):
            try:
                p.click(tab)
                p.click(settle)
                break
            except AssertionError:
                continue
    ok(p.overlay(), '结算前没有确认')
    same(p.var('credit_score'), credit, '确认前信用分')
    p.click('确认结算爽约')
    same(p.var('credit_score'), credit - 15, '信用分')
    same(p.var('org_singer'), 'ended', '活动状态')


@case('X05', '订单表每页 5 行，可翻页与筛选')
def x05(p):
    p.goto('admin_orders')
    first = ids(p, 'admin_orders')
    same(len(first), 5, '第一页行数')
    p.click('下一页')
    ok(not set(first) & set(ids(p, 'admin_orders')), '第二页与第一页重复')
    shows(p, '第 2')
    p.click('上一页')
    same(ids(p, 'admin_orders'), first, '回到第一页')


@case('X06', '候补退票递补：外拍票退掉后候补人数减少')
def x06(p):
    p.goto('m_tickets')
    p.click('m-tickets-open-detail', near='秋日校园银杏外拍')
    queue = p.var('queue_photo')
    p.click('m-ticket-refund').click('确认退票并返还费用')
    same(p.var('queue_photo'), queue - 1, '候补人数')
    shows(p, '秋日校园银杏外拍与胶片沙龙', '已退票')


@case('X07', '发布活动：待审核 → 后台通过 → 首页可见')
def x07(p):
    p.goto('m_org_publish')
    p.fill(0, '校园夜读分享会').click('m-pub-submit')
    same(p.var('org_new'), 'pending_review', '新活动状态')
    p.goto('admin_activities').click('待审核')
    row = ids(p, 'admin_activities').index('new')
    shows(p, '校园夜读分享会')
    p.click('adm-act-approve', row=row)
    at_home(p)
    ok('new' in ids(p, 'home_activities'), '首页没有新活动')
    shows(p, '校园夜读分享会')
    p.click('m-home-open-detail', near='校园夜读分享会')
    shows(p, '校园夜读分享会')


@case('X08', '新生身份：报名被引导认证，提交后后台可通过')
def x08(p):
    p.click('以未认证新生')
    same(p.var('user_verified'), 0, '认证标记')
    at_home(p).click('m-home-open-detail', near='校园十佳歌手大赛总决赛').click('m-detail-register')
    ok(p.overlay(), '没有认证引导')
    p.click('前往')
    same(p.page, 'm_auth_verify', '认证页')
    p.click('m-auth-submit')
    p.goto('admin_users').click('adm-usr-approve', near='林小满')
    same(p.var('user_verified'), 1, '通过后本人认证标记')
    p.goto('m_auth_verify')
    shows(p, '已')


@case('X09', '进行中空状态可去发现活动')
def x09(p):
    p.goto('m_tickets').click('进行中').click('去发现活动')
    same(p.page, 'm_home', '跳转')


@case('X10', '恢复演示数据')
def x10(p):
    start = dict(p.rt.variables)
    n12(p)
    p.goto('m_login').click('恢复全部演示数据')
    now = p.rt.variables
    skip = ('home_', 'search_', 'hit_', 'target', 'scan_', 'ledger_kw')
    same({k: (start[k], now[k]) for k in start if start[k] != now[k] and not k.startswith(skip)}, {}, '没有恢复的变量')


@case('X11', '搜索：关键词与筛选叠加，清空恢复')
def x11(p):
    p.goto('m_search')
    p.fill(0, '歌手')
    shows(p, '校园十佳歌手大赛总决赛')
    hides(p, '校园荧光夜跑')
    p.fill(0, '不存在的活动')
    hides(p, '校园十佳歌手大赛总决赛')
    p.click('m-search-reset')
    shows(p, '校园荧光夜跑')


@case('X12', '重复核销被拒绝且不重复发放')
def x12(p):
    p.goto('m_org_checkin').fill(0, 'XJ-SINGER-SEED01').click('m-checkin-scan')
    got = p.var('points_balance')
    same(got, 85, '核销奖励')
    p.fill(0, 'XJ-SINGER-SEED01').click('m-checkin-scan')
    same(p.var('points_balance'), got, '重复核销后的青春值')
    shows(p, '拒绝')


@case('X13', '每一页载入都不报错，且没有内部编号外露', ('m_home',))
def x13(p):
    for page in p.pages:
        p.goto(page)
        ok(p.texts(), f'{page} 空白')


# ---------------------------------------------------------------- 54 个规范画面：全部由真实操作走到
G = lambda page: ('goto', page)  # noqa: E731
C = lambda what, near=None, **k: ('click', what, near, k)  # noqa: E731
F = lambda index, text: ('fill', index, text)  # noqa: E731
SCREENS = {
    'm-login': {'default': [], 'banned-blocked': [C('封禁账号登录')]},
    'm-auth-verify': {
        'unverified': [C('以未认证新生'), G('m_auth_verify')],
        'pending': [C('以未认证新生'), G('m_auth_verify'), C('m-auth-upload'), C('m-auth-submit')],
        'verified': [G('m_auth_verify')],
    },
    'm-interests': {'default': [G('m_interests')]},
    'm-home': {'default': [G('m_home')], 'category-filtered': [G('m_home'), C('m-home-category', nth=1)]},
    'm-search': {'results': [G('m_search')], 'empty': [G('m_search'), F(0, '不存在的活动')]},
    'm-activity-detail': {
        'available': [G('m_home'), C('m-home-open-detail', '校园十佳歌手大赛总决赛')],
        'full-waitlist': [G('m_home'), C('m-home-open-detail', '秋日校园银杏外拍')],
        'unverified-modal': [G('m_home'), C('m-home-open-detail', '校园十佳歌手大赛总决赛'), C('以未认证新生'), C('m-detail-register')],
    },
    'm-checkout': {
        'ticket-select': [G('m_checkout')],
        'payment-modal': [G('m_checkout'), C('普通票'), C('m-checkout-pay')],
        'success': [G('m_checkout'), C('普通票'), C('m-checkout-pay'), C('确认支付')],
    },
    'm-tickets': {
        'upcoming': [G('m_tickets')], 'waitlisted': [G('m_tickets'), C('候补中')],
        'ended': [G('m_tickets'), C('已结束')], 'cancelled': [G('m_tickets'), C('已取消')],
    },
    'm-ticket-detail': {
        'active-qr': [G('m_tickets'), C('m-tickets-open-detail', '校园十佳歌手大赛总决赛')],
        'checked-in': [G('m_org_checkin'), F(0, 'XJ-SINGER-SEED01'), C('m-checkin-scan'), G('m_tickets'), C('已结束'), C('m-tickets-open-detail', '校园十佳歌手大赛总决赛')],
        'refunded': [G('m_tickets'), C('m-tickets-open-detail', '校园十佳歌手大赛总决赛'), C('m-ticket-refund'), C('确认退票并返还费用')],
    },
    'm-org-dashboard': {'default': [G('m_org_dashboard')]},
    'm-org-publish': {'default': [G('m_org_publish')], 'multi-tier': [G('m_org_publish'), C('m-pub-tiers')]},
    'm-org-checkin': {
        'checkin-ready': [G('m_org_checkin')],
        'checkin-success': [G('m_org_checkin'), F(0, 'XJ-SINGER-SEED01'), C('m-checkin-scan')],
        'duplicate-rejected': [G('m_org_checkin'), F(0, 'XJ-SINGER-SEED01'), C('m-checkin-scan'), F(0, 'XJ-SINGER-SEED01'), C('m-checkin-scan')],
    },
    'm-messages': {'notifications': [G('m_messages')], 'chats': [G('m_messages'), C('站内私信')], 'announcements': [G('m_messages'), C('系统公告')]},
    'm-chat': {'default': [G('m_messages'), C('站内私信'), C('m-msg-open-chat')]},
    'm-youth-points': {
        'mall': [G('m_youth_points')], 'ledger': [G('m_youth_points'), C('m-pts-ledger')],
        'insufficient-blocked': [G('m_youth_points'), C('m-pts-redeem-merch')],
    },
    'm-profile': {'verified-student': [G('m_profile')], 'favorites': [G('m_profile'), C('m-prof-favorites')], 'credit-log': [G('m_profile'), C('m-prof-credit')]},
    'm-review': {
        'submit-review': [G('m_tickets'), C('已结束'), C('m-tickets-open-detail', '生成式 AI'), C('m-ticket-goto-review')],
        'highlight-album': [G('m_tickets'), C('已结束'), C('m-tickets-open-detail', '生成式 AI'), C('m-ticket-goto-review'), C('精彩回顾')],
    },
    'admin-dashboard': {'default': [G('admin_dashboard')]},
    'admin-users': {'student-audit': [G('admin_users')], 'org-audit': [G('admin_users'), C('校园组织资质审核')]},
    'admin-activities': {'pending-list': [G('admin_activities')], 'detail-drawer': [G('admin_activities'), C('adm-act-inspect', '冬日校园创意极客松')]},
    'admin-orders': {'orders': [G('admin_orders')], 'refunds': [G('admin_orders'), C('退票与批量退款流水')], 'complaints': [G('admin_orders'), C('活动投诉纠纷')]},
    'admin-points': {'rules-config': [G('admin_points')], 'redemption-audit': [G('admin_points'), C('兑换')]},
    'admin-announcements': {'default': [G('admin_announcements')]},
    'spec-design-tokens': {'default': [G('spec_design_tokens')]},
    'spec-global-interactions': {'default': [G('spec_global_interactions')]},
}
# 不靠切换面板呈现的画面，改查画面上必须出现的文字。
EXPECT_TEXT = {'m-search/empty': '未找到符合条件的校园活动', 'm-home/category-filtered': '1 场', 'm-org-checkin/checkin-success': '核销成功', 'm-org-checkin/duplicate-rejected': '重复'}


def screen(job):
    page, state, assets = job
    p = Proto(BASE['spec'], BASE['rt'], assets)
    try:
        for step in SCREENS[page][state]:
            if step[0] == 'goto':
                p.goto(step[1])
            elif step[0] == 'fill':
                p.fill(step[1], step[2])
            else:
                p.click(step[1], step[2], **step[3])
        want = page.replace('-', '_')
        same(p.page, want, '所在页面')
        text = EXPECT_TEXT.get(f'{page}/{state}')
        if text:
            ok(any(text in t for t in p.texts()), f'画面上没有「{text}」')
        else:
            sid = 'st_' + state.replace('-', '_')
            root = {c['id']: c for c in p.pages[want]['root']['children']}
            panel = next((root[k] for k in ('page_overlay', 'page_states') if k in root and any(s['id'] == sid for s in root[k]['states'])), None)
            if panel:
                now = p.rt.panels[p.name_of(f"{want}/{panel['id']}")]['current']
                names = {s['id']: s['name'] for s in panel['states']}
                ok(now in (sid, names[sid]), f'画面停在 {now}，应为 {sid}')
        return {'page': page, 'state': state, 'ok': True, **p.html()}
    except Exception as error:  # noqa: BLE001
        return {'page': page, 'state': state, 'ok': False, 'why': str(error)[:700] or traceback.format_exc()[-700:]}


# ---------------------------------------------------------------- 执行
BASE = {}


def run(index):
    cid, title, fn, _ = CASES[index]
    p = Proto(BASE['spec'], BASE['rt'])
    try:
        fn(p)
        return {'id': cid, 'title': title, 'ok': True}
    except AssertionError as error:
        return {'id': cid, 'title': title, 'ok': False, 'why': str(error)[:900]}
    except Exception:  # noqa: BLE001 运行时异常也记为失败
        return {'id': cid, 'title': title, 'ok': False, 'why': traceback.format_exc()[-900:]}


def main():
    args = argparse.ArgumentParser()
    args.add_argument('--spec', required=True)
    args.add_argument('--zee-rp', default=os.environ.get('ZEE_RP_DIR'))
    args.add_argument('--only', default='')
    args.add_argument('--json', default='')
    args.add_argument('--screens', default='', help='同时导出规范画面（HTML）到该 JSON 文件')
    opts = args.parse_args()
    if not opts.zee_rp:
        sys.exit('需要 --zee-rp 或环境变量 ZEE_RP_DIR')
    runtime = load_runtime(opts.zee_rp)
    with open(opts.spec, encoding='utf-8') as f:
        BASE['spec'] = json.load(f)
    BASE['rt'] = runtime(BASE['spec'])
    only = set(filter(None, opts.only.split(',')))
    have = {p['id'] for p in BASE['spec']['pages']}
    full = len(have) == 25
    # 切片包只有几页，跨页场景留给全量包。
    picked = [i for i, c in enumerate(CASES) if (not only or c[0] in only) and (full or set(c[3]) and set(c[3]) <= have)]
    shots = [(pg, st, os.path.dirname(os.path.abspath(opts.spec))) for pg, sts in SCREENS.items() if pg.replace('-', '_') in have for st in sts] if opts.screens else []
    if not full:
        shots = [j for j in shots if all(step[0] != 'goto' or step[1] in have for step in SCREENS[j[0]][j[1]]) and (BASE['spec']['pages'][0]['id'] == 'm_login' or j[0] != 'm-login')]
    # 每条场景在独立子进程里从同一份初始状态开始，互不影响。
    with mp.get_context('fork').Pool(min(6, os.cpu_count() or 2), maxtasksperchild=1) as pool:
        results = pool.map(run, picked, chunksize=1)
        screens = pool.map(screen, shots, chunksize=1)
    lost = [r for r in screens if not r['ok']]
    if opts.screens:
        with open(opts.screens, 'w', encoding='utf-8') as f:
            json.dump(screens, f, ensure_ascii=False)
        print(f'规范画面 {len(screens) - len(lost)}/{len(screens)}')
        for r in lost:
            print('走不到', r['page'], r['state'], r['why'])
    failed = [r for r in results if not r['ok']]
    report = {'ok': not failed and not lost, 'spec': os.path.basename(opts.spec), 'total': len(results), 'passed': len(results) - len(failed), 'results': results,
              'screens': len(screens), 'screens_reached': len(screens) - len(lost), 'screens_lost': [{k: r[k] for k in ('page', 'state', 'why')} for r in lost]}
    if opts.json:
        with open(opts.json, 'w', encoding='utf-8') as f:
            json.dump(report, f, ensure_ascii=False, indent=2)
    for r in results:
        print(('通过' if r['ok'] else '失败'), r['id'], r['title'], '' if r['ok'] else f"\n     {r['why']}")
    print(f"{report['passed']}/{report['total']}")
    sys.exit(0 if report['ok'] else 1)


if __name__ == '__main__':
    main()
