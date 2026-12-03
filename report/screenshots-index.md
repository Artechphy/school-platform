# 校聚平台 · 全量多状态截图与模块覆盖索引

- **构建摘要 (`build_id`)**：`build-a4dbc1e5d323`
- **契约摘要 (`spec_rev`)**：`dbad6540ea87c82c`
- **生成时间**：`2026-12-03T12:44:02.694Z`
- **全量规模**：`25 / 25` 页面 · `54 / 54` 采集态 · `72 / 72` 动态交互（`100.00%`）
- **视口基准**：mobile `390×844` · admin `1440×900` · spec `1440×900`

## 1. 分模块动态交互覆盖汇总

| 模块编号 | 模块名称 | 端属 | 关联需求 | 已验证 / 声明交互 | 覆盖率 |
| --- | --- | --- | --- | --- | --- |
| `MOD-1` | 用户注册与登录 | `mobile` | `REQ-01@v1` | `7 / 7` | 100.0% |
| `MOD-2` | 活动发布与管理 | `mobile` | `REQ-02@v1` | `8 / 8` | 100.0% |
| `MOD-3` | 活动浏览与报名/购票 | `mobile` | `REQ-03@v1,REQ-04@v1` | `13 / 13` | 100.0% |
| `MOD-4` | 报名管理与签到核销 | `mobile` | `REQ-05@v1` | `9 / 9` | 100.0% |
| `MOD-5` | 消息与通知系统 | `mobile` | `REQ-06@v1` | `5 / 5` | 100.0% |
| `MOD-6` | 青春值积分系统 | `mobile` | `REQ-07@v1` | `4 / 4` | 100.0% |
| `MOD-7` | 辅助功能（搜索/收藏/评价/信用） | `mobile` | `REQ-07@v1,REQ-08@v1` | `9 / 9` | 100.0% |
| `MOD-8` | 后台管理端（Web） | `admin` | `REQ-09@v1` | `15 / 15` | 100.0% |
| `MOD-SPEC` | 设计规范与全局交互说明 | `spec` | `REQ-10@v1` | `2 / 2` | 100.0% |

## 2. 全量 54 态截图明细索引

### 2.1 移动端 APP 截图（390×844）（共 41 态）

| 序号 | 页面 ID | 页面标题 | 模块 | 切片 | 状态 | 采集路由 | 实测像素 | DOM 元素数 | 截图相对路径 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `m-login` | 登录与注册 | `MOD-1` | `S1` | `default` | `/m/login` | `390×844` | 19 | [screenshots/mobile/m-login__default.png](../handoff/screenshots/mobile/m-login__default.png) |
| 2 | `m-login` | 登录与注册 | `MOD-1` | `S1` | `banned-blocked` | `/m/login` | `390×844` | 16 | [screenshots/mobile/m-login__banned-blocked.png](../handoff/screenshots/mobile/m-login__banned-blocked.png) |
| 3 | `m-auth-verify` | 学生身份与组织认证 | `MOD-1` | `S1` | `unverified` | `/m/auth/verify` | `390×844` | 10 | [screenshots/mobile/m-auth-verify__unverified.png](../handoff/screenshots/mobile/m-auth-verify__unverified.png) |
| 4 | `m-auth-verify` | 学生身份与组织认证 | `MOD-1` | `S1` | `pending` | `/m/auth/verify` | `390×844` | 11 | [screenshots/mobile/m-auth-verify__pending.png](../handoff/screenshots/mobile/m-auth-verify__pending.png) |
| 5 | `m-auth-verify` | 学生身份与组织认证 | `MOD-1` | `S1` | `verified` | `/m/auth/verify` | `390×844` | 10 | [screenshots/mobile/m-auth-verify__verified.png](../handoff/screenshots/mobile/m-auth-verify__verified.png) |
| 6 | `m-interests` | 兴趣标签配置 | `MOD-1` | `S1` | `default` | `/m/interests` | `390×844` | 23 | [screenshots/mobile/m-interests__default.png](../handoff/screenshots/mobile/m-interests__default.png) |
| 7 | `m-home` | 首页发现 | `MOD-3` | `S0` | `default` | `/m/home` | `390×844` | 27 | [screenshots/mobile/m-home__default.png](../handoff/screenshots/mobile/m-home__default.png) |
| 8 | `m-home` | 首页发现 | `MOD-3` | `S0` | `category-filtered` | `/m/home` | `390×844` | 22 | [screenshots/mobile/m-home__category-filtered.png](../handoff/screenshots/mobile/m-home__category-filtered.png) |
| 9 | `m-search` | 搜索与多维筛选 | `MOD-7` | `S3` | `results` | `/m/search` | `390×844` | 29 | [screenshots/mobile/m-search__results.png](../handoff/screenshots/mobile/m-search__results.png) |
| 10 | `m-search` | 搜索与多维筛选 | `MOD-7` | `S3` | `empty` | `/m/search` | `390×844` | 25 | [screenshots/mobile/m-search__empty.png](../handoff/screenshots/mobile/m-search__empty.png) |
| 11 | `m-activity-detail` | 活动详情页 | `MOD-3` | `S0` | `available` | `/m/activity/act-singer` | `390×844` | 15 | [screenshots/mobile/m-activity-detail__available.png](../handoff/screenshots/mobile/m-activity-detail__available.png) |
| 12 | `m-activity-detail` | 活动详情页 | `MOD-3` | `S0` | `full-waitlist` | `/m/activity/act-photo` | `390×844` | 15 | [screenshots/mobile/m-activity-detail__full-waitlist.png](../handoff/screenshots/mobile/m-activity-detail__full-waitlist.png) |
| 13 | `m-activity-detail` | 活动详情页 | `MOD-3` | `S0` | `unverified-modal` | `/m/activity/act-singer` | `390×844` | 11 | [screenshots/mobile/m-activity-detail__unverified-modal.png](../handoff/screenshots/mobile/m-activity-detail__unverified-modal.png) |
| 14 | `m-checkout` | 票种选择与模拟支付 | `MOD-3` | `S1` | `ticket-select` | `/m/activity/act-singer/checkout` | `390×844` | 15 | [screenshots/mobile/m-checkout__ticket-select.png](../handoff/screenshots/mobile/m-checkout__ticket-select.png) |
| 15 | `m-checkout` | 票种选择与模拟支付 | `MOD-3` | `S1` | `payment-modal` | `/m/activity/act-singer/checkout` | `390×844` | 20 | [screenshots/mobile/m-checkout__payment-modal.png](../handoff/screenshots/mobile/m-checkout__payment-modal.png) |
| 16 | `m-checkout` | 票种选择与模拟支付 | `MOD-3` | `S1` | `success` | `/m/activity/act-singer/checkout` | `390×844` | 13 | [screenshots/mobile/m-checkout__success.png](../handoff/screenshots/mobile/m-checkout__success.png) |
| 17 | `m-tickets` | 我的票券 | `MOD-4` | `S1` | `upcoming` | `/m/tickets` | `390×844` | 18 | [screenshots/mobile/m-tickets__upcoming.png](../handoff/screenshots/mobile/m-tickets__upcoming.png) |
| 18 | `m-tickets` | 我的票券 | `MOD-4` | `S1` | `waitlisted` | `/m/tickets` | `390×844` | 17 | [screenshots/mobile/m-tickets__waitlisted.png](../handoff/screenshots/mobile/m-tickets__waitlisted.png) |
| 19 | `m-tickets` | 我的票券 | `MOD-4` | `S1` | `ended` | `/m/tickets` | `390×844` | 16 | [screenshots/mobile/m-tickets__ended.png](../handoff/screenshots/mobile/m-tickets__ended.png) |
| 20 | `m-tickets` | 我的票券 | `MOD-4` | `S1` | `cancelled` | `/m/tickets` | `390×844` | 16 | [screenshots/mobile/m-tickets__cancelled.png](../handoff/screenshots/mobile/m-tickets__cancelled.png) |
| 21 | `m-ticket-detail` | 电子票二维码与退票 | `MOD-4` | `S1` | `active-qr` | `/m/tickets/tkt-seed-1` | `390×844` | 14 | [screenshots/mobile/m-ticket-detail__active-qr.png](../handoff/screenshots/mobile/m-ticket-detail__active-qr.png) |
| 22 | `m-ticket-detail` | 电子票二维码与退票 | `MOD-4` | `S1` | `checked-in` | `/m/tickets/tkt-seed-checkedin` | `390×844` | 13 | [screenshots/mobile/m-ticket-detail__checked-in.png](../handoff/screenshots/mobile/m-ticket-detail__checked-in.png) |
| 23 | `m-ticket-detail` | 电子票二维码与退票 | `MOD-4` | `S1` | `refunded` | `/m/tickets/tkt-seed-refunded` | `390×844` | 13 | [screenshots/mobile/m-ticket-detail__refunded.png](../handoff/screenshots/mobile/m-ticket-detail__refunded.png) |
| 24 | `m-org-dashboard` | 组织者活动工作台 | `MOD-2` | `S1` | `default` | `/m/organizer` | `390×844` | 14 | [screenshots/mobile/m-org-dashboard__default.png](../handoff/screenshots/mobile/m-org-dashboard__default.png) |
| 25 | `m-org-publish` | 发布/编辑活动与票种设置 | `MOD-2` | `S1` | `default` | `/m/organizer/publish` | `390×844` | 10 | [screenshots/mobile/m-org-publish__default.png](../handoff/screenshots/mobile/m-org-publish__default.png) |
| 26 | `m-org-publish` | 发布/编辑活动与票种设置 | `MOD-2` | `S1` | `multi-tier` | `/m/organizer/publish` | `390×844` | 3 | [screenshots/mobile/m-org-publish__multi-tier.png](../handoff/screenshots/mobile/m-org-publish__multi-tier.png) |
| 27 | `m-org-checkin` | 报名管理与现场核销签到 | `MOD-4` | `S1` | `checkin-ready` | `/m/organizer/activity/act-singer/checkin` | `390×844` | 16 | [screenshots/mobile/m-org-checkin__checkin-ready.png](../handoff/screenshots/mobile/m-org-checkin__checkin-ready.png) |
| 28 | `m-org-checkin` | 报名管理与现场核销签到 | `MOD-4` | `S1` | `checkin-success` | `/m/organizer/activity/act-singer/checkin` | `390×844` | 9 | [screenshots/mobile/m-org-checkin__checkin-success.png](../handoff/screenshots/mobile/m-org-checkin__checkin-success.png) |
| 29 | `m-org-checkin` | 报名管理与现场核销签到 | `MOD-4` | `S1` | `duplicate-rejected` | `/m/organizer/activity/act-singer/checkin` | `390×844` | 9 | [screenshots/mobile/m-org-checkin__duplicate-rejected.png](../handoff/screenshots/mobile/m-org-checkin__duplicate-rejected.png) |
| 30 | `m-messages` | 消息与通知中心 | `MOD-5` | `S3` | `notifications` | `/m/messages` | `390×844` | 14 | [screenshots/mobile/m-messages__notifications.png](../handoff/screenshots/mobile/m-messages__notifications.png) |
| 31 | `m-messages` | 消息与通知中心 | `MOD-5` | `S3` | `chats` | `/m/messages` | `390×844` | 13 | [screenshots/mobile/m-messages__chats.png](../handoff/screenshots/mobile/m-messages__chats.png) |
| 32 | `m-messages` | 消息与通知中心 | `MOD-5` | `S3` | `announcements` | `/m/messages` | `390×844` | 15 | [screenshots/mobile/m-messages__announcements.png](../handoff/screenshots/mobile/m-messages__announcements.png) |
| 33 | `m-chat` | 站内私信会话 | `MOD-5` | `S3` | `default` | `/m/messages/chat/thread-photo-1` | `390×844` | 12 | [screenshots/mobile/m-chat__default.png](../handoff/screenshots/mobile/m-chat__default.png) |
| 34 | `m-youth-points` | 青春值积分与兑换中心 | `MOD-6` | `S2` | `mall` | `/m/points` | `390×844` | 16 | [screenshots/mobile/m-youth-points__mall.png](../handoff/screenshots/mobile/m-youth-points__mall.png) |
| 35 | `m-youth-points` | 青春值积分与兑换中心 | `MOD-6` | `S2` | `ledger` | `/m/points` | `390×844` | 10 | [screenshots/mobile/m-youth-points__ledger.png](../handoff/screenshots/mobile/m-youth-points__ledger.png) |
| 36 | `m-youth-points` | 青春值积分与兑换中心 | `MOD-6` | `S2` | `insufficient-blocked` | `/m/points` | `390×844` | 15 | [screenshots/mobile/m-youth-points__insufficient-blocked.png](../handoff/screenshots/mobile/m-youth-points__insufficient-blocked.png) |
| 37 | `m-profile` | 个人中心与信用档案 | `MOD-7` | `S2` | `verified-student` | `/m/profile` | `390×844` | 15 | [screenshots/mobile/m-profile__verified-student.png](../handoff/screenshots/mobile/m-profile__verified-student.png) |
| 38 | `m-profile` | 个人中心与信用档案 | `MOD-7` | `S2` | `favorites` | `/m/profile` | `390×844` | 14 | [screenshots/mobile/m-profile__favorites.png](../handoff/screenshots/mobile/m-profile__favorites.png) |
| 39 | `m-profile` | 个人中心与信用档案 | `MOD-7` | `S2` | `credit-log` | `/m/profile` | `390×844` | 11 | [screenshots/mobile/m-profile__credit-log.png](../handoff/screenshots/mobile/m-profile__credit-log.png) |
| 40 | `m-review` | 双向评价与精彩回顾相册 | `MOD-7` | `S3` | `submit-review` | `/m/activity/act-ai-talk/review` | `390×844` | 27 | [screenshots/mobile/m-review__submit-review.png](../handoff/screenshots/mobile/m-review__submit-review.png) |
| 41 | `m-review` | 双向评价与精彩回顾相册 | `MOD-7` | `S3` | `highlight-album` | `/m/activity/act-photo/review` | `390×844` | 15 | [screenshots/mobile/m-review__highlight-album.png](../handoff/screenshots/mobile/m-review__highlight-album.png) |

### 2.2 Web 后台管理端截图（1440×900）（共 11 态）

| 序号 | 页面 ID | 页面标题 | 模块 | 切片 | 状态 | 采集路由 | 实测像素 | DOM 元素数 | 截图相对路径 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 42 | `admin-dashboard` | 后台数据统计看板 | `MOD-8` | `S3` | `default` | `/admin/dashboard` | `1440×900` | 15 | [screenshots/admin/admin-dashboard__default.png](../handoff/screenshots/admin/admin-dashboard__default.png) |
| 43 | `admin-users` | 用户与组织资质审核管理 | `MOD-8` | `S1` | `student-audit` | `/admin/users` | `1440×900` | 21 | [screenshots/admin/admin-users__student-audit.png](../handoff/screenshots/admin/admin-users__student-audit.png) |
| 44 | `admin-users` | 用户与组织资质审核管理 | `MOD-8` | `S1` | `org-audit` | `/admin/users` | `1440×900` | 17 | [screenshots/admin/admin-users__org-audit.png](../handoff/screenshots/admin/admin-users__org-audit.png) |
| 45 | `admin-activities` | 活动上架图文审核与监管 | `MOD-8` | `S0` | `pending-list` | `/admin/activities` | `1440×900` | 23 | [screenshots/admin/admin-activities__pending-list.png](../handoff/screenshots/admin/admin-activities__pending-list.png) |
| 46 | `admin-activities` | 活动上架图文审核与监管 | `MOD-8` | `S0` | `detail-drawer` | `/admin/activities` | `1440×900` | 31 | [screenshots/admin/admin-activities__detail-drawer.png](../handoff/screenshots/admin/admin-activities__detail-drawer.png) |
| 47 | `admin-orders` | 订单、退款与投诉纠纷监管 | `MOD-8` | `S2` | `orders` | `/admin/orders` | `1440×900` | 19 | [screenshots/admin/admin-orders__orders.png](../handoff/screenshots/admin/admin-orders__orders.png) |
| 48 | `admin-orders` | 订单、退款与投诉纠纷监管 | `MOD-8` | `S2` | `refunds` | `/admin/orders` | `1440×900` | 19 | [screenshots/admin/admin-orders__refunds.png](../handoff/screenshots/admin/admin-orders__refunds.png) |
| 49 | `admin-orders` | 订单、退款与投诉纠纷监管 | `MOD-8` | `S2` | `complaints` | `/admin/orders` | `1440×900` | 15 | [screenshots/admin/admin-orders__complaints.png](../handoff/screenshots/admin/admin-orders__complaints.png) |
| 50 | `admin-points` | 青春值发放、兑换审核与规则配置 | `MOD-8` | `S2` | `rules-config` | `/admin/points` | `1440×900` | 16 | [screenshots/admin/admin-points__rules-config.png](../handoff/screenshots/admin/admin-points__rules-config.png) |
| 51 | `admin-points` | 青春值发放、兑换审核与规则配置 | `MOD-8` | `S2` | `redemption-audit` | `/admin/points` | `1440×900` | 14 | [screenshots/admin/admin-points__redemption-audit.png](../handoff/screenshots/admin/admin-points__redemption-audit.png) |
| 52 | `admin-announcements` | 平台系统公告管理 | `MOD-8` | `S3` | `default` | `/admin/announcements` | `1440×900` | 14 | [screenshots/admin/admin-announcements__default.png](../handoff/screenshots/admin/admin-announcements__default.png) |

### 2.3 规范视图截图（1440×900）（共 2 态）

| 序号 | 页面 ID | 页面标题 | 模块 | 切片 | 状态 | 采集路由 | 实测像素 | DOM 元素数 | 截图相对路径 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 53 | `spec-design-tokens` | 校聚视觉设计规范页 | `MOD-SPEC` | `S0` | `default` | `/spec/design-tokens` | `1440×900` | 26 | [screenshots/spec/spec-design-tokens__default.png](../handoff/screenshots/spec/spec-design-tokens__default.png) |
| 54 | `spec-global-interactions` | 全局交互规范与状态说明页 | `MOD-SPEC` | `S4` | `default` | `/spec/global-interactions` | `1440×900` | 14 | [screenshots/spec/spec-global-interactions__default.png](../handoff/screenshots/spec/spec-global-interactions__default.png) |
