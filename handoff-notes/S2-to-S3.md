# 跨会话切片交接文档：`S2 (GAP-03)` → `S3 (GAP-04)`

> **用途说明**：本文件为「一会话对应一切片」协作模式下的接续摘要，供人类审查与下一实现会话快速入场。**项目唯一权威进度与缺口状态仍以 [reasoning/process.md](../reasoning/process.md) §1 为准**；`handoff/` 目录专用于 macOS → Windows Axure RP 9 机器契约包，严禁将自然语言交接文档写入 `handoff/`。

---

## 1. 交接元信息与基线快照

| 项目 | 当前值 |
| --- | --- |
| **上一切片** | `S2` / `GAP-03`（`VERIFIED`，已放行进入 `GAP-04`） |
| **下一认领** | `S3` / `GAP-04`（刻度：`L1` — 补齐搜索筛选、私信通知、双向评价与自动精彩回顾相册及后台统计看板） |
| **绑定构建摘要** | `build_id`: `build-5951100125b1` |
| **绑定契约摘要** | `spec_rev`: `dbad6540ea87c82c`（对应 `specs/{ia-routes,design-tokens,flows}.json`） |
| **累计覆盖率快照** | 已实现 `18 / 25` 页（72%）、`43 / 54` 采集态（79.6%）、`56 / 72` 声明交互（`0.7778`）、`6 / 7` 边界规则激活通过 |
| **本机环境快照** | macOS、Node `v22.22.3`、`pnpm 11.5.1`（`app/pnpm-workspace.yaml` 已配置 `allowBuilds: { esbuild: true }`）、`playwright-core` 调用 `/Applications/Google Chrome.app` |
| **Git 仓库状态** | 仓库当前尚未建立初始 commit（所有文件处于工作区未提交状态） |

---

## 2. 当前实建 UML 架构图与 S2 核心业务时序

> **图例**：实线蓝/绿框 = 截至 `S2` 已真实落地并跑通；虚线灰框 = 路由已注册但当前由 `SliceDeferredPage` 占位，留待 `S3–S4` 切片补全。

### 2.1 当前实建系统架构图（As-Built Snapshot · 截至 `S2`）

```mermaid
flowchart LR
    subgraph SSOT["单一事实源（已生效）"]
        Specs["specs/*.json\n25页路由 · 色板断点 · 状态机与青春值规则"]
    end

    subgraph App["前端响应式应用 app/（React + Vite + Zustand）"]
        Store["共享状态引擎 (M2)\n已通：认证封禁 · 兴趣推荐 · 发活动 · 选票支付 · 原子候补递补 · 取消批量退款\n已通：核销发分 · 爽约扣信用 · 青春值兑换/退分 · 后台改分同步 · 退款/投诉裁决\n待扩：搜索筛选 · 消息已读/私信 · 双向评价与回顾相册 · 看板聚合"]

        subgraph Front["前台响应式壳 AppShell（390/768/1440 自适应）"]
            F_Done["已落地 13 页（S0+S1+S2）\n首页 · 详情 · 登录 · 认证 · 兴趣 · 结算支付\n我的票券 · 电子票二维码 · 青春值商城 · 个人中心\n组织工作台 · 发布多票种 · 扫码核销"]
            F_Todo["占位 4 页（S3）\n搜索筛选 · 消息通知 · 私信 · 评价相册"]
        end

        subgraph Admin["后台响应式壳 AdminShell（1440/768/390 自适应）"]
            A_Done["已落地 4 页（S0+S1+S2）\n活动图文审核监管 · 用户资质审核/封禁\n订单退款纠纷监管 · 青春值规则与兑换审核"]
            A_Todo["占位 2 页（S3）\n数据统计看板 · 平台系统公告"]
        end

        subgraph SpecView["规范视图 SpecShell"]
            S_Done["已落地 1 页（S0）\n视觉设计规范页"]
            S_Todo["占位 1 页（S4）\n全局交互规范页"]
        end
    end

    subgraph Pipeline["采集与质量防线（累计覆盖 S0+S1+S2）"]
        Cap["Playwright 累计采集\nscripts/capture.mjs --slice=S2"]
        Pkg["handoff/ 交接包\n43 张纯净截图 + manifest + checklist"]
        Chk["边界校验 checks/run.mjs\n已激活：PR-01 · PR-02 · PR-03 · PR-04 · PR-06 · PR-07\n待激活：PR-05（全站覆盖率收口）"]
    end

    Specs --> Store
    Specs --> Front
    Specs --> Admin
    Specs --> SpecView
    Store <--> F_Done
    Store <--> A_Done
    F_Done & A_Done & S_Done --> Cap
    Cap --> Pkg
    Pkg --> Chk
    App --> Chk

    style F_Done fill:#EFF6FF,stroke:#2563EB,stroke-width:2px
    style A_Done fill:#EFF6FF,stroke:#2563EB,stroke-width:2px
    style S_Done fill:#EFF6FF,stroke:#2563EB,stroke-width:2px
    style Store fill:#ECFDF5,stroke:#10B981,stroke-width:2px
    style Pkg fill:#ECFDF5,stroke:#10B981,stroke-width:2px
    style Chk fill:#ECFDF5,stroke:#10B981,stroke-width:2px
    style F_Todo fill:#F8FAFC,stroke:#94A3B8,stroke-dasharray: 5 5
    style A_Todo fill:#F8FAFC,stroke:#94A3B8,stroke-dasharray: 5 5
    style S_Todo fill:#F8FAFC,stroke:#94A3B8,stroke-dasharray: 5 5
```

### 2.2 S2 核心业务闭环交互时序图（信用优先候补递补 + 后台改分联动核销）

```mermaid
sequenceDiagram
    participant StuA as "原持票人 (u-student-a)"
    participant Low as "低信用候补 (u-student-lowcredit, 72)"
    participant High as "高信用候补 (u-student-b, 96)"
    participant Store as "共享状态引擎 (M2)"
    participant Admin as "管理员 (u-admin)"
    participant Org as "组织者 (u-org-photo)"

    Low->>Store: "t0 加入满员活动候补 (72分)"
    High->>Store: "t1 加入同一活动候补 (96分)"
    StuA->>Store: "发起退票 refundTicket(ticketId)"
    Note over Store: "DES-04 原子事务: 票券A->refunded + 写入RefundRecord"
    Store->>Store: "sortWaitlistEntries(creditScore DESC, enqueuedAt ASC)"
    Store-->>High: "仅递补队首 1 人生成 active 电子票 + 通知双方（总占用守恒）"
    Store-->>Low: "保持 waitlisted 队列，绝不插队或超卖"

    Admin->>Store: "在 /admin/points 将签到分值 20 -> 35"
    Org->>Store: "在 /m/organizer/.../checkin 扫码核销"
    Store-->>StuA: "按实时 pointsRules.checkin (+35) 入账积分与流水"
```

---

## 3. 截至 S2 已落地资产与入口地图（按 `M1–M7`）

- **`M1`（SSOT 只读桥接）**：
  - [specs/ia-routes.json](../specs/ia-routes.json)（25 页 / 54 态 / 72 项声明交互）、[specs/design-tokens.json](../specs/design-tokens.json)、[specs/flows.json](../specs/flows.json)
  - [app/src/specs/index.ts](../app/src/specs/index.ts)
- **`M2`（共享领域状态引擎）**：
  - [app/src/store/types.ts](../app/src/store/types.ts)：新增 `CreditLedgerEntry`、`RedemptionRecord`、`RefundRecord`、`ComplaintRecord` 与 `User.priorityPassCount`
  - [app/src/store/domain.ts](../app/src/store/domain.ts)：`assertActivityTransition`、`assertTicketTransition`、`canUserPurchaseTier`、`sortWaitlistEntries`
  - [app/src/store/seed.ts](../app/src/store/seed.ts)：修正 `tkt-photo-1` 持有人为 `u-student-a`，补齐 `creditLedger`、`redemptions`、`refunds`、`complaints` 种子数据
  - [app/src/store/usePlatformStore.ts](../app/src/store/usePlatformStore.ts)：升级 `refundTicket`（`DES-04` 原子递补事务）、`forceCancelActivity`（`DES-05` 批量退款流水落库）、`checkInTicket`/`settleActivityNoShow`（信用流水与候补队列同步），新增 `redeemPointsItem`（零负分守卫）、`updatePointsRules`、`reviewRedemption`、`resolveAbnormalRefund`、`resolveComplaint`
- **`M3 / M4 / M7`（前端壳层、原语与 18 个已落地页面）**：
  - S0 页面（4 页）：`HomePage.tsx`、`ActivityDetailPage.tsx`、`AdminActivitiesPage.tsx`、`DesignTokensPage.tsx`
  - S1 页面（10 页）：`LoginPage.tsx`、`AuthVerifyPage.tsx`、`InterestsPage.tsx`、`CheckoutPage.tsx`、`TicketsPage.tsx`、`TicketDetailPage.tsx`、`OrgDashboardPage.tsx`、`OrgPublishPage.tsx`、`OrgCheckinPage.tsx`、`AdminUsersPage.tsx`
  - S2 移动端页面（2 页）：[YouthPointsPage.tsx](../app/src/mobile/YouthPointsPage.tsx)、[ProfilePage.tsx](../app/src/mobile/ProfilePage.tsx)
  - S2 后台页面（2 页）：[AdminOrdersPage.tsx](../app/src/admin/AdminOrdersPage.tsx)、[AdminPointsPage.tsx](../app/src/admin/AdminPointsPage.tsx)
  - 路由与占位：[App.tsx](../app/src/App.tsx)（18 页已接入，其余 7 页由 [SliceDeferredPage.tsx](../app/src/components/SliceDeferredPage.tsx) 承接）
- **`M5`（确定性累计采集器）**：
  - [scripts/capture.mjs](../scripts/capture.mjs)：`--slice=S2` 累计覆盖 `S0 + S1 + S2` 全部 18 页 / 43 态 / 56 项交互
- **`M6`（四退出码边界校验器）**：
  - [checks/run.mjs](../checks/run.mjs) 已激活 `PR-01`、`PR-02`、`PR-03`、`PR-04`、`PR-06`、`PR-07`（仅 `PR-05` 仍返回 `exit: 3` 待 `S3` 预检 / `S4` 收口）

---

## 4. S2 实测验收证据与标准单行交接

- `pnpm --dir app typecheck && pnpm --dir app build`：通过
- `node scripts/capture.mjs --slice=S2`：`exit: 0`，产出 43 态截图，累计验证 `56 / 56`（全量 `56 / 72`，`overall_coverage: 0.7778`）
- `node checks/run.mjs PR-01@1 manifest-integrity`：`exit: 0`（43/43 态齐备，`severe_count: 0, minor_count: 0`）
- `node checks/run.mjs PR-02@1 state-invariants`：`exit: 0`（含取消活动 ≥20 条 `activity_cancel` 退款流水与零残留校验）
- `node checks/run.mjs PR-03@1 waitlist-and-checkin`：`exit: 0`（核销 `+20` 防重、爽约 `-15` 不误伤已签到、`act-photo` 退票原子递补 `u-student-b` 且占用数 `20 -> 20` 守恒）
- `node checks/run.mjs PR-04@1 dual-end-sync`：`exit: 0`（含 `/admin/points` 改分值 `20 -> 35` 实时入账 `+35`、低余额 `15` 兑换 `80` 拒绝）
- `node checks/run.mjs PR-06@1 evidence-binding`：`exit: 0`（`build-5951100125b1` / `spec_rev:dbad6540ea87c82c` / 72 项分母全匹配）
- `node checks/run.mjs PR-07@1 responsive-layout`：`exit: 0`（3 视口 × 18 页 = 54 项矩阵零横向溢出）
- `ACP-03` 端到端全链路扰动：全项通过（`p1Occupied: 1`, `p1Winner: "u-student-b"`, `ptsAfterCoupon: 35`, `discountedPaid: 20`, `singerBatchRefunds: 63`, `singerResidual: 0`, `newCheckinLedgerDelta: 35`, `rdmSeed1Status: "approved"`, `studentACredit: 100`, `lowErr: "INSUFFICIENT_POINTS"`）

**标准单行交接（S2 基线）**：
- **实现行**：`build-5951100125b1 / S2` · `app/src/{store/{types,seed,usePlatformStore},mobile/{YouthPointsPage,ProfilePage,TicketDetailPage,OrgCheckinPage},admin/{AdminOrdersPage,AdminPointsPage},App,components/shell/DemoHarnessBar,styles/pages}` + `scripts/capture.mjs` + `checks/lib/{pr02,pr03,pr04,pr07}.mjs` · `REQ-04,05,07@v1 / DES-04,05@v1 / DES-FE-01..05@v1 / specs/*.json (spec_rev: dbad6540ea87c82c)` · `handoff/manifest.json`（43 态）、`handoff/acceptance-checklist.json`（`56/72`, `0.7778`） · `其余 7 页由 SliceDeferredPage 占位；回退至 S1 放行点`
- **测试行**：`build-5951100125b1 / S2` · `ACP-03`（4 项特色闭环全链路扰动）+ 累计 18 页 × 3 视口（54 项） · 预期与实测一致：`PR-01@1=0`、`PR-02@1=0`、`PR-03@1=0`、`PR-04@1=0`、`PR-06@1=0`、`PR-07@1=0`，`56/56` 切片交互通过 · 证据：`handoff/screenshots/` 43 张截图、`checks/run.mjs` 单行 JSON · `未覆 S3-S4 搜索/消息私信/评价相册/看板（PR-05 返回 exit: 3）及积分定时过期清理`

---

## 5. 新增坑点与 S3 必守约束

1. **继承 S0 §4 与 S1 §5 全部约束**：`<dialog>` 留在 `[data-capture-root]` 内部、`DemoHarnessBar` 位于外部且 `?capture=1` 返回 `null`、禁止 `100vw`、`.xj-detail-sticky-bar` 不放纵向多控件表单、操作弹 Toast 时截图前等待 `2350ms`。
2. **后台页面默认态须包含 `<ResponsiveTable>`（`PR-07` 契约）**：`checks/lib/pr07.mjs` 在 `admin` 视口下会检查 `table thead` 在 `1440×900` 可见、`390×844` 隐藏。S3 落地 `admin-dashboard`（看板）与 `admin-announcements`（公告）时，务必在默认态内包含 `<ResponsiveTable>`（例如看板的分类热度明细表、公告管理表），确保三档响应式表头切换正常。
3. **长页面点击报错须滚回错误提示位置**：如 `YouthPointsPage` 在底部点击兑换失败时顶部展示 Alert，应调用 `window.scrollTo({ top: 0, behavior: 'auto' })` 或将错误 Alert 置入视口可见区，避免用户与截图看不到拦截原因。
4. **S3 核心扩展切点提示**：
   - `M2` 须新增 `ChatThread` / `ChatMessage`、`ReviewItem`、`AnnouncementItem`（及对应的初始种子数据），并与 `notifications`（业务通知 + 系统公告）、`activities.reviewTags` / `highlightPhotos` 实时联动。
   - **评价防刷分不变量**：仅 `checked_in` 持票用户可对活动提交评价；首次评价按 `state.pointsRules.review` 发放青春值并写入 `pointsLedger`；同一用户同一活动重复提交或组织者回复均不再重复发分，同时新评价标签与照片必须实时写入 `activity.reviewTags` 与 `activity.highlightPhotos`。
   - **看板实时聚合**：`admin-dashboard` 的发布量、报名转化率、分类热度分布、核销与活跃趋势必须基于共享 Store 的 `activities`、`tickets`、`users` 实时计算，严禁写死常量。

---

## 6. 下一会话（`S3` / `GAP-04`）启动清单

### 6.1 本切片范围与 1+3 划界（详见 [reasoning/process.md](../reasoning/process.md#L75-L86)）
- **目标页面（6 页，读取自 `specs/ia-routes.json` `slice: "S3"`）**：
  - 移动端 4 页：`m-search`（`/m/search`）、`m-messages`（`/m/messages`）、`m-chat`（`/m/messages/chat/:threadId`）、`m-review`（`/m/activity/:id/review`）
  - 后台端 2 页：`admin-dashboard`（`/admin/dashboard`）、`admin-announcements`（`/admin/announcements`）
- **基本流（1）**：搜索多维组合筛选；消息中心查看真实业务通知/系统公告并与组织者互发私信（双视角可见且已读消红点）；签后提交双向评价自动生成/更新“精彩回顾相册”并发首评青春值；后台看板实时聚合展示发布量、转化率、分类热度与活跃趋势。
- **关键备用流（3）**：
  1. 未签到学生进入评价页被阻止提交；已评价学生重复提交不再重复发放青春值（防刷分）；
  2. 搜索筛选无结果时展示标准空态与一键重置按钮；
  3. 管理员发布新系统公告后，移动端消息中心公告栏与未读角标实时增加（`PR-04`）。
- **留白**：富文本编辑器与真实图片上传压缩留白（用预设校园实景素材库点选替代）；`spec-global-interactions` 与全站 `PR-05` 最终收口留在 `S4`。

### 6.2 S3 须同步升级的检查与采集边界
- **`M5` 累计切片口径**：将 `scripts/capture.mjs --slice=S3` 扩展覆盖 `S0 + S1 + S2 + S3`（24 页 / 53 态 / 71 项交互，覆盖率达 `71 / 72 = 98.61%`）。
- **`PR-04@1` 扩展**：补齐后台发布系统公告 → 移动端消息中心公告栏与未读角标同步、以及私信双视角同步与首评防刷分校验。
- **`PR-05@1` 预检激活（可选/推荐）**：在 `checks/run.mjs` 中实现 `PR-05`（读取 `handoff/acceptance-checklist.json` 与实测 24 页零 404/零控制台异常），验证除 `S4` 最后 1 页外全站交互真实可达且覆盖率 ≥ 90%。

---

### 6.3 可直接复制到下一会话的启动 Prompt

```text
请进入仓库 /Users/artechphy/Documents/原型/推理框架/project/school-platform，你负责本项目的【实现层（实现 + 测试）】，接续上一切片 S2 继续推进。

1. 先按顺序阅读：handoff-notes/S2-to-S3.md、reasoning/requirements.md、reasoning/design.md、reasoning/frontend-design.md、reasoning/process.md、reasoning/acceptance-plan.md，以及 specs/*.json。
2. 认领 reasoning/process.md 中的 GAP-04（切片 S3，共 6 页：m-search、m-messages、m-chat、m-review、admin-dashboard、admin-announcements），严格遵守「1 条基本流 + 3 条关键备用流」划界，不提前铺开 S4 的 spec-global-interactions 或报告导出脚本。
3. 严守约定：
   - 路由、Design Tokens、状态机、分值与覆盖率分母（72）只从 specs/*.json 读取；
   - 遵守 S2-to-S3.md §5 中列出的全部原生浮层（<dialog> 留在 [data-capture-root] 内）、演示壳隔离（?capture=1 隐藏）、后台页面默认含 <ResponsiveTable> 与响应式容器查询约定；
   - 将 scripts/capture.mjs --slice=S3 与 PR-01/PR-07 升级为累计覆盖 S0+S1+S2+S3（24 页 / 53 态），并在 checks/lib/pr04.mjs 补齐后台公告联动移动端未读角标与评价防刷分校验（可同步预检激活 PR-05）；
   - 发现设计证伪严禁静默 hack，按 process.md §3 固定四字段反例回报。
4. 先给出 S3 的实现计划，完成后跑通 ACP-04 与 PR-01/02/03/04/06/07@1（全部 exit: 0），更新 reasoning/process.md §1 缺口状态与 reasoning/progress-log.md，并输出标准单行实现/测试交接及 S3-to-S4 交接文档。
```
