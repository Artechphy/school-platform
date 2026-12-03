# 校聚 (XiaoJu) 校园活动发布与参与平台

> 同源导出元数据：`build_id=build-a4dbc1e5d323` · `spec_rev=dbad6540ea87c82c` · 页面 25 · 采集态 54 · 动态交互 72/72（100.00%）

## 移动端 APP（/m/* · 17 页）

### MOD-1 用户注册与登录（REQ-01@v1）

#### 登录与注册（m-login）
- 路由：`/m/login` · 切片：`S1`
- 采集状态（2 态）：`default` / `banned-blocked`
- [m-login-sms] 手机号+模拟验证码登录 · 已验证
- [m-login-oauth] 微信/QQ 快捷登录模拟 · 已验证
- [m-login-banned] 封禁账号登录拦截提示 · 已验证

#### 学生身份与组织认证（m-auth-verify）
- 路由：`/m/auth/verify` · 切片：`S1`
- 采集状态（3 态）：`unverified` / `pending` / `verified`
- [m-auth-upload] 上传学生证/组织资质模拟凭证 · 已验证
- [m-auth-submit] 提交认证进入待审核态 · 已验证

#### 兴趣标签配置（m-interests）
- 路由：`/m/interests` · 切片：`S1`
- 采集状态（1 态）：`default`
- [m-interests-toggle] 多选切换校园兴趣标签 · 已验证
- [m-interests-save] 保存标签并联动首页推荐排序 · 已验证

### MOD-2 活动发布与管理（REQ-02@v1）

#### 组织者活动工作台（m-org-dashboard）
- 路由：`/m/organizer` · 切片：`S1`
- 采集状态（1 态）：`default`
- [m-org-create] 跳转发布新活动 · 已验证
- [m-org-toggle-shelf] 上架/下架已审活动 · 已验证
- [m-org-cancel-activity] 取消活动触发批量退款与通知 · 已验证
- [m-org-open-checkin] 进入活动报名审核与扫码核销页 · 已验证

#### 发布/编辑活动与票种设置（m-org-publish）
- 路由：`/m/organizer/publish` · 切片：`S1`
- 采集状态（2 态）：`default` / `multi-tier`
- [m-pub-form] 填写基础信息（分类/时间/校内外或线上地点/报名方式） · 已验证
- [m-pub-tiers] 增删配置多票种（免费/早鸟/普通、库存、价格、限购） · 已验证
- [m-pub-draft] 保存草稿（仅自己可见） · 已验证
- [m-pub-submit] 提交后台审核 · 已验证

### MOD-3 活动浏览与报名/购票（REQ-03@v1,REQ-04@v1）

#### 首页发现（m-home）
- 路由：`/m/home` · 切片：`S0`
- 采集状态（2 态）：`default` / `category-filtered`
- [m-home-category] 切换活动分类标签（讲座/比赛/演出/志愿/运动/聚会） · 已验证
- [m-home-sort] 切换推荐维度（兴趣推荐/最热/临近开始） · 已验证
- [m-home-open-detail] 点击活动卡片进入详情页 · 已验证
- [m-home-open-search] 点击顶部搜索栏进入搜索筛选页 · 已验证

#### 活动详情页（m-activity-detail）
- 路由：`/m/activity/:id`（采集示例：`/m/activity/act-singer`） · 切片：`S0`
- 采集状态（3 态）：`available` / `full-waitlist` / `unverified-modal`
- [m-detail-favorite] 收藏/取消收藏活动 · 已验证
- [m-detail-share] 打开模拟分享面板（微信/QQ/朋友圈/海报） · 已验证
- [m-detail-chat] 私信咨询主办方 · 已验证
- [m-detail-register] 发起报名/购票（未认证拦截） · 已验证
- [m-detail-waitlist] 满员时点击加入候补队列 · 已验证
- [m-detail-album] 查看往届回顾与评价标签 · 已验证

#### 票种选择与模拟支付（m-checkout）
- 路由：`/m/activity/:id/checkout`（采集示例：`/m/activity/act-singer/checkout`） · 切片：`S1`
- 采集状态（3 态）：`ticket-select` / `payment-modal` / `success`
- [m-checkout-tier] 选择票种（免费票/早鸟票/普通票）与限购校验 · 已验证
- [m-checkout-coupon] 选用青春值兑换的活动优惠券抵扣 · 已验证
- [m-checkout-pay] 模拟微信/支付宝确认支付并生成电子票 · 已验证

### MOD-4 报名管理与签到核销（REQ-05@v1）

#### 我的票券（m-tickets）
- 路由：`/m/tickets` · 切片：`S1`
- 采集状态（4 态）：`upcoming` / `waitlisted` / `ended` / `cancelled`
- [m-tickets-tab] 切换票券分组（待开始/进行中/候补中/已结束/已取消） · 已验证
- [m-tickets-open-detail] 打开电子票二维码详情 · 已验证
- [m-tickets-cancel-waitlist] 主动取消候补排队 · 已验证

#### 电子票二维码与退票（m-ticket-detail）
- 路由：`/m/tickets/:id`（采集示例：`/m/tickets/tkt-seed-1`） · 切片：`S1`
- 采集状态（3 态）：`active-qr` / `checked-in` / `refunded`
- [m-ticket-qr] 展示电子票二维码与唯一核销码 · 已验证
- [m-ticket-refund] 申请退票退款并触发候补递补联动 · 已验证
- [m-ticket-goto-review] 签到结束后跳转评价与回顾相册 · 已验证

#### 报名管理与现场核销签到（m-org-checkin）
- 路由：`/m/organizer/activity/:id/checkin`（采集示例：`/m/organizer/activity/act-singer/checkin`） · 切片：`S1`
- 采集状态（3 态）：`checkin-ready` / `checkin-success` / `duplicate-rejected`
- [m-checkin-approve] 审批需审核报名申请（通过/拒绝） · 已验证
- [m-checkin-scan] 扫码/输入票码核销签到并自动发青春值 · 已验证
- [m-checkin-settle-noshow] 活动结束一键结算未签到爽约扣信用分 · 已验证

### MOD-5 消息与通知系统（REQ-06@v1）

#### 消息与通知中心（m-messages）
- 路由：`/m/messages` · 切片：`S3`
- 采集状态（3 态）：`notifications` / `chats` / `announcements`
- [m-msg-tab] 切换业务通知 / 站内私信 / 系统公告 · 已验证
- [m-msg-read] 单条与全部标记已读消除角标 · 已验证
- [m-msg-open-chat] 进入站内私信会话 · 已验证

#### 站内私信会话（m-chat）
- 路由：`/m/messages/chat/:threadId`（采集示例：`/m/messages/chat/thread-photo-1`） · 切片：`S3`
- 采集状态（1 态）：`default`
- [m-chat-send] 发送私信消息并双向视角同步 · 已验证
- [m-chat-quick-reply] 发送快捷咨询短语（集合地点/签到时间） · 已验证

### MOD-6 青春值积分系统（REQ-07@v1）

#### 青春值积分与兑换中心（m-youth-points）
- 路由：`/m/points` · 切片：`S2`
- 采集状态（3 态）：`mall` / `ledger` / `insufficient-blocked`
- [m-pts-redeem-coupon] 兑换活动优惠券并立即可用于购票 · 已验证
- [m-pts-redeem-merch] 兑换限量周边进入后台审核 · 已验证
- [m-pts-redeem-priority] 兑换热门活动优先抢票资格 · 已验证
- [m-pts-ledger] 查看青春值收支明细与有效期提示 · 已验证

### MOD-7 辅助功能（搜索/收藏/评价/信用）（REQ-07@v1,REQ-08@v1）

#### 搜索与多维筛选（m-search）
- 路由：`/m/search` · 切片：`S3`
- 采集状态（2 态）：`results` / `empty`
- [m-search-keyword] 输入关键词实时检索活动 · 已验证
- [m-search-filters] 组合筛选（时间/地点类型/价格/热度） · 已验证
- [m-search-reset] 空态一键重置筛选条件 · 已验证

#### 个人中心与信用档案（m-profile）
- 路由：`/m/profile` · 切片：`S2`
- 采集状态（3 态）：`verified-student` / `favorites` / `credit-log`
- [m-prof-favorites] 查看并管理我的收藏列表 · 已验证
- [m-prof-credit] 查看信用分等级、优先权状态与爽约扣分记录 · 已验证
- [m-prof-entries] 跳转学生认证 / 兴趣标签 / 青春值 / 组织者工作台 · 已验证

#### 双向评价与精彩回顾相册（m-review）
- 路由：`/m/activity/:id/review`（采集示例：`/m/activity/act-photo/review`） · 切片：`S3`
- 采集状态（2 态）：`submit-review` / `highlight-album`
- [m-rev-submit] 签到后提交星级评分、标签与照片并首评领青春值 · 已验证
- [m-rev-org-reply] 组织者回评/回复参与者 · 已验证
- [m-rev-album-share] 浏览自动生成的精彩回顾相册卡片并模拟分享 · 已验证

## Web 后台管理端（/admin/* · 6 页）

### MOD-8 后台管理端（Web）（REQ-09@v1）

#### 后台数据统计看板（admin-dashboard）
- 路由：`/admin/dashboard` · 切片：`S3`
- 采集状态（1 态）：`default`
- [adm-dash-range] 切换统计周期筛选（近7天/近30天/全学期） · 已验证
- [adm-dash-charts] 实时联动展示发布量、转化率、分类热度与活跃趋势 · 已验证

#### 用户与组织资质审核管理（admin-users）
- 路由：`/admin/users` · 切片：`S1`
- 采集状态（2 态）：`student-audit` / `org-audit`
- [adm-usr-approve] 审核通过/驳回学生身份与组织资质申请 · 已验证
- [adm-usr-ban] 封禁/解封违规用户并实时同步移动端拦截 · 已验证

#### 活动上架图文审核与监管（admin-activities）
- 路由：`/admin/activities` · 切片：`S0`
- 采集状态（2 态）：`pending-list` / `detail-drawer`
- [adm-act-inspect] 打开待审核活动图文与票种详情抽屉 · 已验证
- [adm-act-approve] 审核通过上架或填写驳回理由退回 · 已验证
- [adm-act-force-cancel] 强制取消违规活动并触发批量退款 · 已验证

#### 订单、退款与投诉纠纷监管（admin-orders）
- 路由：`/admin/orders` · 切片：`S2`
- 采集状态（3 态）：`orders` / `refunds` / `complaints`
- [adm-ord-filter] 按状态筛选订单与批量退款流水 · 已验证
- [adm-ord-refund-resolve] 审核/确认异常退票退款单 · 已验证
- [adm-ord-complaint] 受理并裁决用户活动投诉纠纷 · 已验证

#### 青春值发放、兑换审核与规则配置（admin-points）
- 路由：`/admin/points` · 切片：`S2`
- 采集状态（2 态）：`rules-config` / `redemption-audit`
- [adm-pts-rule-save] 修改签到/评价/发布分值与有效期并实时同步移动端 · 已验证
- [adm-pts-redeem-approve] 审核通过/驳回限量周边兑换申请 · 已验证
- [adm-pts-ledger] 检索平台青春值发放与消耗记录 · 已验证

#### 平台系统公告管理（admin-announcements）
- 路由：`/admin/announcements` · 切片：`S3`
- 采集状态（1 态）：`default`
- [adm-ann-publish] 发布新平台公告并实时推送到移动端消息中心 · 已验证
- [adm-ann-archive] 下线过期公告 · 已验证

## 设计与交互规范视图（/spec/* · 2 页）

### MOD-SPEC 设计规范与全局交互说明（REQ-10@v1）

#### 校聚视觉设计规范页（spec-design-tokens）
- 路由：`/spec/design-tokens` · 切片：`S0`
- 采集状态（1 态）：`default`
- [spec-tok-copy] 实时读取 design-tokens.json 展示色板/字体/圆角/核心组件并支持复制 Token · 已验证

#### 全局交互规范与状态说明页（spec-global-interactions）
- 路由：`/spec/global-interactions` · 切片：`S4`
- 采集状态（1 态）：`default`
- [spec-int-preview] 切换演示导航规则、登录/认证拦截、加载/空态/Toast 反馈样板 · 已验证

## 项目基线与规则摘要

- 构建与契约绑定：`build_id=build-a4dbc1e5d323` · `spec_rev=dbad6540ea87c82c` · `schema_version=1.0`
- 覆盖率统计：25 页 · 54 采集态 · 72/72 动态交互（100.00% ≥ 90%）
- 品牌与视口：校聚（青春活力蓝 × 暖橙行动色 × 清爽校园留白）· mobile 390×844 · admin/spec 1440×900
- 核心规则参数：活动状态 8 态 · 票券状态 7 态 · 候补排序 creditScore desc, enqueuedAt asc · 默认签到 +20 / 评价 +10 · 爽约 -15
