# 标准层 · 设计与原型文档（Design & Prototype）

> **层属**：推理框架 · 标准层（Design）  
> **版本**：`v1.2`（已接入响应式前端专项设计 [frontend-design.md](./frontend-design.md)；v1.2 新增 RP/1 编译链 `M8` 与 Windows 原生还原 `M9`，见 §1、§3.2、`DES-07`）  
> **产物不变量**：每项权威事实的写权可定位；每条状态迁移与失败语义均须守住业务不变量。  
> **实现边界提示（反过度防御）**：本文档规定的 `PR-01`–`PR-07` **严格止于总体边界**。实现层各组件与内部工具函数必须**信任已通过总体边界的状态与契约，内部坚持 Fail-Fast**，禁止在页面组件内部重复做多层兜底吞错、静默造假态或堆砌冗余校验脚本。

---

## 1. 总体系统边界与唯一写权（`DES-01 v1`）

### 1.1 跨平台与双端组件依赖图

本图划定三类不可跨越的写权边界：① **macOS 研发/采集侧与 Windows 还原侧单向交接**；② **移动端 `/m/*` 与管理后台 `/admin/*` 共用同一权威领域状态引擎（Store）**；③ **Windows 只消费 `M8` 编译出的 RP/1 包，不再直接解读 `manifest.json` 自行还原**（v1.2 起）。

```mermaid
flowchart LR
    subgraph Reasoning["推理框架（自然语言 + UML + 规则权威）"]
        RSpec["reasoning/requirements.md & design.md"]
    end

    subgraph MacSSOT["macOS 唯一写权：机器契约与双端应用"]
        Specs["specs/*.json (SSOT)"]
        Store["M2: 共享领域状态引擎 (Zustand + localStorage)"]
        Mobile["M3: 前台响应式 /m/* (390/768/1440)"]
        Admin["M4: 后台响应式 /admin/* (1440/768/390)"]
        Scripts["M5: Playwright 采集脚本"]
        Checks["M6: 规则校验 checks/run.mjs"]
    end

    subgraph MacRP["macOS 唯一写权：RP/1 编译链（v1.2）"]
        Compiler["M8: RP/1 编译器\n(app/dist 采集 IR → 规则映射 → 离线校验)"]
    end

    subgraph Handoff["GitHub 单向契约包（macOS 写 / Windows 只读）"]
        Pkg["handoff/ (manifest + screenshots + assets + checklist)"]
        RP1["handoff/rp1/ (4 个 RP/1 包 + 相对 PNG + build-meta + 验收清单)"]
    end

    subgraph WinSide["Windows 唯一写权（独立技术栈）"]
        WinBuild["M9: RP 9 原生编译与验收\n(锁定 zee-rp + 空白模板门禁)"]
        RP["axure-win/ (template + build + verification)"]
    end

    RSpec -. "编号与版本锚定" .-> Specs
    RSpec -. "按 PR-xx@rev 引用" .-> Checks
    Specs --> Mobile
    Specs --> Admin
    Specs --> Scripts
    Mobile <--> Store
    Admin <--> Store
    Mobile --> Scripts
    Admin --> Scripts
    Scripts --> Pkg
    Store --> Checks
    Pkg --> Checks
    Mobile --> Compiler
    Admin --> Compiler
    Specs --> Compiler
    Compiler --> RP1
    RP1 --> WinBuild
    WinBuild --> RP
```

### 1.2 写权归属表

| 资产 / 事实域 | 唯一写者 | 允许的读者 | 禁止行为（违反即构成越权） |
| --- | --- | --- | --- |
| 业务语义、UML、规则定义 | `reasoning/*.md` | 全体人与 Agent | 在代码或脚本旁另写一份可独立修改的规则副本 |
| 路由树、Design Tokens、状态枚举 | `specs/*.json`（锚定 `design_ref`） | `app/`、`scripts/`、`checks/`、`report/` | 在页面组件或测试里硬编码第二套路由名、色值或状态名 |
| 领域状态（用户/活动/票券/候补/积分/通知/规则） | `M2: store-domain`（统一 Action 入口） | `M3: mobile-ui`、`M4: admin-ui`、`M6: rule-checks` | UI 页面直接修改 `localStorage` 或绕过 Action 拼接伪造票券/流水 |
| 跨平台交接包 `handoff/`（`manifest`、`screenshots`、`assets`、`checklist`） | `M5: capture-scripts`（macOS） | `M6: rule-checks`、`M8: rp1-compiler` | Windows 侧反向篡改 `handoff/`；手工 PS 改截图绕过构建绑定 |
| RP/1 编译产物 `handoff/rp-ir.json`、`handoff/assets-raster/`、`handoff/rp1/` | `M8: rp1-compiler`（macOS） | `M9: win-rp9-build`、人工抽检 | 手改 RP/1 JSON 或 PNG 后不更新 `build-meta.json` 摘要；Windows 侧就地修补 RP/1 |
| 原生 `.rp` 文件、空白模板与 Windows 验收记录 | `M9: win-rp9-build`（Windows `axure-win/`） | 最终评分交付与人机验收 | macOS 侧臆造未在 RP 9 打开验证的 `.rp` 成品；在 Axure 中手改后不回写差异记录 |

### 1.3 响应式纯净视口采集隔离设计（`DES-02 v1`）

为了同时满足“全站为真响应式应用（适配手机/平板/桌面）”“演示时可随时切换学生/组织者/管理员角色”与“Playwright 采集的基准图/坐标绝不被调试栏污染”三项要求（完整响应式布局细则见 [frontend-design.md](./frontend-design.md)）：

- **流体业务根节点（不写死固定画布外框）**：
  - 前台 `/m/*`、后台 `/admin/*` 与规范页 `/spec/*` 均采用 `inline-size: 100%; min-block-size: 100dvh;` 流体渲染在 `[data-capture-root="mobile|admin|spec"]` 内，通过三档视口断点与 `@container` 容器查询自适应重排；
- **演示辅助壳（Demo Harness Shell）**：角色切换器、一键切换 `/m/* ↔ /admin/*`、触发扫码/爽约时间推进等演示工具，**仅当 URL 不含 `?capture=1` 时渲染在 `[data-capture-root]` 外部**。
- **视口驱动采集约束**：`M5: capture-scripts` 访问页面时必须带 `?capture=1`，由 Playwright 通过 `page.setViewportSize` 切换至 `390×844`（mobile）或 `1440×900`（admin/spec）触发真实响应式重排，仅对 `[data-capture-root]` 内部元素提取相对坐标 `(x, y, w, h)` 与截图；坐标原点 `(0, 0)` 以 `[data-capture-root]` 左上角为准。

---

## 2. 核心领域状态机与关键交互时序

> 以下状态名、事件名与业务参数以 [flows.json](../specs/flows.json) 为唯一机器枚举源；本节只阐明写权、合法边、互斥终态与提交点。

### 2.1 活动生命周期与票券/候补双状态机（`DES-03 v1`）

#### 活动状态机（Activity Lifecycle）

```mermaid
stateDiagram-v2
    state "草稿 (draft)" as Draft
    state "待审核 (pending_review)" as Pending
    state "已驳回 (rejected)" as Rejected
    state "已上架 (published)" as Published
    state "已下架 (unpublished)" as Unpublished
    state "进行中 (ongoing)" as Ongoing
    state "已结束 (ended)" as Ended
    state "已取消 (cancelled)" as Cancelled

    [*] --> Draft : 组织者新建保存
    Draft --> Pending : 提交审核
    Rejected --> Pending : 修改重提
    Pending --> Published : 管理员审核通过
    Pending --> Rejected : 管理员驳回
    Published --> Unpublished : 组织者下架
    Unpublished --> Published : 重新上架
    Published --> Ongoing : 到达开始时间/演练触发
    Published --> Cancelled : 组织者或管理员取消
    Ongoing --> Ended : 到达结束时间/结算爽约
    Ongoing --> Cancelled : 紧急取消
    Ended --> [*]
    Cancelled --> [*]
```

#### 票券与候补状态机（Ticket & Waitlist Lifecycle）

```mermaid
stateDiagram-v2
    state "待审核报名 (pending_approval)" as PendingApp
    state "候补排队中 (waitlisted)" as Waitlisted
    state "有效待核销 (active)" as Active
    state "已核销签到 (checked_in)" as CheckedIn
    state "已退票退款 (refunded)" as Refunded
    state "已取消 (cancelled)" as Cancelled
    state "已爽约 (no_show)" as NoShow

    [*] --> PendingApp : 报名需审核活动
    [*] --> Active : 免费/支付成功直接出票
    [*] --> Waitlisted : 活动满员加入候补
    PendingApp --> Active : 组织者审批通过
    PendingApp --> Cancelled : 组织者拒绝或用户撤回
    Waitlisted --> Active : 退票释放名额自动递补
    Waitlisted --> Cancelled : 用户取消候补或活动取消
    Active --> CheckedIn : 组织者现场扫码核销
    Active --> Refunded : 用户退票或活动取消批量退款
    Active --> NoShow : 活动结束未签到结算
    CheckedIn --> [*]
    Refunded --> [*]
    Cancelled --> [*]
    NoShow --> [*]
```

**核心互斥终态不变量**：
1. 同一票券记录只能进入 `checked_in`、`refunded`、`cancelled`、`no_show` 四者之一，且一旦进入终态禁止任何反向或横向迁移；
2. 活动处于 `cancelled` 时，其名下不得残留任何 `active`、`pending_approval` 或 `waitlisted` 票券；
3. 任意时刻，某票种 `active + checked_in + pending_approval` 占用数不得大于该票种总库存 `quota`（零超卖不变量）。

### 2.2 满员候补 → 退票释放 → 按信用优先级自动递补（`DES-04 v1`）

```mermaid
sequenceDiagram
    participant U1 as 已报名学生A
    participant Store as 领域状态引擎 (M2 原子事务)
    participant Q as 候补队列 (按信用分DESC, 入队时间ASC)
    participant U2 as 队首候补学生B
    participant Msg as 消息通知模块

    U1->>Store: 发起退票 (ticketId)
    Store->>Store: 校验票券为 active 且未核销
    Store->>Store: 票券A -> refunded; 退回款项/优惠券
    Store->>Q: 查询该票种首个 waitlisted 候补者
    alt 存在有效候补者 B
        Store->>Store: 原子切换: B 候补记录 -> active + 生成唯一电子票码
        Store->>Msg: 写入通知(A: 退票退款成功; B: 候补递补成功)
    else 无候补者
        Store->>Store: 该票种已占用名额 - 1 (余票 + 1)
        Store->>Msg: 写入通知(A: 退票退款成功)
    end
    Store-->>U1: 返回退票完成与最新余额/票券状态
```

### 2.3 活动取消 → 批量退款、候补失效与通知联动（`DES-05 v1`）

```mermaid
sequenceDiagram
    participant Op as 组织者/管理员
    participant Store as 领域状态引擎 (M2 原子事务)
    participant T as 关联票券与候补集
    participant L as 退款订单与消息流水

    Op->>Store: 确认取消活动 (activityId, reason)
    Store->>Store: 校验活动非 ended/cancelled
    Store->>Store: 活动状态 -> cancelled
    Store->>T: 枚举所有 active / pending_approval / waitlisted 记录
    Store->>T: active 全部 -> refunded; pending_approval & waitlisted -> cancelled
    Store->>L: 为每笔付费 active 票券生成已退款流水并返还已用优惠券
    Store->>L: 向全部受影响学生写入“活动取消与退款通知”
    Store-->>Op: 返回受影响人数与批量退款汇总
```

---

## 3. 跨平台单向交接契约（`DES-06 v1`）

macOS 侧 `M5: capture-scripts` 必须输出确定性交接包 `handoff/`，供 Windows 侧独立消费：

### 3.1 `handoff/manifest.json` 最小必需 Schema

```json
{
  "schema_version": "1.0",
  "design_ref": "DES-06@v1",
  "build_id": "<git short sha 或构建内容哈希>",
  "spec_rev": "<specs/*.json 合并校验摘要>",
  "generated_at": "ISO-8601",
  "viewports": {
    "mobile": { "width": 390, "height": 844 },
    "admin": { "width": 1440, "height": 900 },
    "spec": { "width": 1440, "height": 900 }
  },
  "pages": [
    {
      "page_id": "m-home",
      "end": "mobile",
      "route": "/m/home",
      "state": "default",
      "title": "首页发现",
      "screenshot": "screenshots/mobile/m-home__default.png",
      "elements": [
        {
          "id": "el-001",
          "widget_type": "button|text|input|image|card|tab|modal|badge|qrcode|chart",
          "text": "立即报名",
          "rect": { "x": 16, "y": 760, "w": 358, "h": 48 },
          "z_index": 10,
          "style": { "bg": "#2563EB", "color": "#FFFFFF", "fontSize": 16, "radius": 12 },
          "asset_ref": null,
          "interactions": [
            {
              "trigger": "onClick",
              "action": "navigate|toggleState|openModal|submitAction",
              "target": "/m/ticket-confirm",
              "note": "未认证学生弹窗拦截引导去认证"
            }
          ]
        }
      ]
    }
  ]
}
```

### 3.2 目录与路径铁律
- 截图命名：`handoff/screenshots/{end}/{page_id}__{state}.png`（其中 `end ∈ {mobile, admin, spec}`）；
- 静态资源：`handoff/assets/...`，`manifest.json` 内所有路径必须为**相对 POSIX 路径**（严禁 `http://`、`https://`、`file://`、`/` 开头或 `\` 反斜杠）；
- 验收清单：`handoff/acceptance-checklist.json`，按 8 大模块逐项记录动态交互项（总分母必须直接读取 `specs/ia-routes.json` 中的声明数，动态交互覆盖率 = 已验证可交互项 / 声明总交互项，硬底线 `≥ 0.90`）。


### 3.2 RP/1 编译包与 Windows 原生还原契约（`DES-07 v1`，v1.2 新增）

`manifest.json` 仍是采集事实源，但 Windows 端不再从它手工还原。`M8` 把同一构建编译成 RP/1，`M9` 只做编译、打开和验收。

```mermaid
flowchart LR
    Dist["app/dist + specs"] --> IR["采集 IR\n(坐标/样式/交互/栅格)"]
    IR --> RP1["RP/1 四包\nS0 探针 · 移动 · 后台 · 全量"]
    RP1 --> Val["离线校验\n页数 · 态数 · 可观察交互 ≥90%"]
    Val --> Meta["build-meta\n摘要 · 构建绑定 · 锁定引擎版本"]
    Meta -- "Git 单向同步" --> Gate["Windows 入口门禁\n摘要 · 引擎版本 · 模板 · 文件头"]
    Gate --> Gen["原生生成 .rp"]
    Gen --> Open["RP 9 打开 · 预览 · 保存重开"]
    Open --> Rec["验收记录回写 axure-win/verification"]
```

| 约束 | 内容 | 失效时 |
| --- | --- | --- |
| 构建绑定 | RP/1 包、IR 与 `build_id`、`spec_rev`、`app/dist` 摘要三者一致；任一变动必须重新编译整套 | Windows 入口拒绝，回 macOS 重编 |
| 字节稳定 | RP/1 与 `build-meta.json` 跨平台同步时按字节保持，不做换行转换 | 摘要不符，入口拒绝 |
| 引擎锁定 | 编译引擎固定为同一提交的干净检出 | 入口拒绝，换回锁定提交 |
| 模板门禁 | 原生 RP 9 保存的单页零元件模板，页名精确为 `Page 1`，文件头为 RP 9 | 入口拒绝；合成模板只作诊断 |
| 先探针后全量 | S0 探针在 RP 9 打开、预览、保存重开全部通过后，才生成全量 | 停在 S0，按 §3 反例格式上报 |
| 分母不变 | 全量可观察交互分母恒为 72，未接线项列入清单而非删除 | 视为 Goodhart 违规 |
| 证据分层 | 离线校验和逆向预览只是前置证据；原生打开、交互触发与保存重开才算 Windows 验收 | 不得把前置证据记为已验收 |

---

## 4. 项目总体防御性边界规则（`PR-01 v1` – `PR-07 v1`）

### 4.1 规则引用协议与共用四退出码 JSON 信号

实现层在 `checks/run.mjs` 中通过 `node checks/run.mjs <RULE>@<REV> <CASE>` 执行校验。每条命令必须向 `stdout` 输出单行 JSON，且进程退出码与 JSON 内 `exit` 严格一致：

```json
{"rule":"PR-01","rev":1,"build":"<git-sha-or-hash>","entry":"<入口名>","case":"<案例名>","exit":0,"observed":{},"evidence":"<日志/文件路径或查询摘要>"}
```

- `0`：本次观测满足该规则；
- `1`：普通规则反例（契约细节不符，未击穿核心不变量）；
- `2`：触及关键不变量的严重反例（如超卖、双倍发分、互斥终态冲突、调试壳污染基准图、覆盖率跌破 90%），必须停止向下游传播；
- `3`：缺环境、版本不匹配、命令异常或取证不全，结论待定（严禁把 `2` 伪装为 `3`）。

### 4.2 总体边界规则表

| 规则编号/版本 | 推理框架的防御性定义与约束点 | 实现框架引用命令与观测判定 | 适用与退场 |
| --- | --- | --- | --- |
| `PR-01 v1` · 跨平台交接契约完整性 | `handoff/manifest.json` 覆盖 `specs/ia-routes.json` 声明的全部页面与状态；元素坐标在对应视口内且宽高 > 0；所有截图与资源文件物理存在且全为相对 POSIX 路径；纯净视口无调试壳污染 | `node checks/run.mjs PR-01@1 manifest-integrity`；缺少可选样式属性记 `1`；缺失页面/断链资源/越界或外链路径/检测到调试壳节点记 `2`；文件缺失或解析失败记 `3` | 每次生成或更新 `handoff/` 必跑；提交最终 `.rp` 后封存 |
| `PR-02 v1` · 业务状态机合法迁移与互斥终态 | 活动与票券状态仅允许 `specs/flows.json` 列出的迁移边；任一票券不得同时处于两个终态；`cancelled` 活动下零残留 `active`/`waitlisted`/`pending_approval` 票券；票种永不超卖 | `node checks/run.mjs PR-02@1 state-invariants`；出现未登记中间字段记 `1`；非法迁移、互斥终态并存、超卖或取消残留有效票记 `2` | 每次修改 `M2: store-domain` 必跑；项目交付后归档 |
| `PR-03 v1` · 候补递补与单次核销守恒 | 退票触发递补时，仅按 `(creditScore DESC, enqueuedAt ASC)` 递补队首 1 人且总占用数守恒；同一票券重复核销必须拒绝，青春值只发一次；未签到才可判爽约 | `node checks/run.mjs PR-03@1 waitlist-and-checkin`；通知文本格式偏差记 `1`；一次退票补多人、低信用插队、重复核销双倍发分或已签到被扣爽约分记 `2` | Slice 1 起启用；核心业务稳定后保留为必跑回归 |
| `PR-04 v1` · 双端实时联动与唯一写权 | Web 后台执行的资质审批、活动审核、封禁、规则改价/改分、公告发布，在移动端同一共享 Store 读取后立即反映真实语义；移动端禁止越过未认证/封禁拦截 | `node checks/run.mjs PR-04@1 dual-end-sync`；展示刷新延迟需手动重进记 `1`；后台操作后移动端仍按旧状态/硬编码分值执行，或未认证/封禁成功出票记 `2` | Slice 1 起启用；覆盖全部双端接缝 |
| `PR-05 v1` · 评分覆盖率与动态交互红线 | 以 `specs/ia-routes.json` 为唯一分母，验证各模块真实可触发的动态交互（状态变更、路由跳转、弹窗提交、数据写回）占比 ≥ 90%，无 404/控制台未捕获错误 | `node checks/run.mjs PR-05@1 coverage-and-routes`；存在次要样式告警记 `1`；动态交互覆盖率 < 90%、路由死链或交互为空壳无状态变化记 `2`；未跑浏览器实测记 `3` | Slice 4 收口与每轮新增页面后运行 |
| `PR-06 v1` · 证据与构建摘要绑定 | `handoff/manifest.json` 与 `acceptance-checklist.json` 中的 `build_id`、`spec_rev` 必须与当前仓库 `specs/` 及被测构建一致，禁止拿过期截图或旧清单充当本轮证据 | `node checks/run.mjs PR-06@1 evidence-binding`；发现人为伪造或显式错配记 `1`；无法确认构建与清单来源记 `3` | 凡输出或审计 `handoff/` 均强制生效 |
| `PR-07 v1` · 响应式三档视口无溢出与自适应 | 在 `390×844`、`768×1024`、`1440×900` 三档视口下，所有已实现页面满足 `scrollWidth <= clientWidth`（零横向溢出），前后台导航壳按断点正确切换，`< 600px` 容器数据表转为卡片堆叠且移动端主按钮热区高度 ≥ 40px（见 `DES-FE-02/03/05`） | `node checks/run.mjs PR-07@1 responsive-layout`；次要间距轻微偏差记 `1`；任一视口发生横向溢出、窄屏表格撑爆、按钮重叠或固定像素框破坏响应式记 `2`；未跑浏览器实测记 `3` | `S0` 起启用，每次新增页面或布局重构必跑 |

---

## 5. 模块职责切分表（周期末审计重构计数口径）

为执行 v0.3.1 第 4.4 节“**单次根因涉及 ≥3 个模块联动修改即触发系统性重构**”，本项目唯一模块计数口径按以下 **9 个职责边界** 计算（v1.2 由 7 个扩为 9 个）（同模块内拆多文件或改测试不另计模块）：

| 模块编号 | 职责边界 | 对应目录 |
| --- | --- | --- |
| `M1` | 机器契约单一事实源（路由/Tokens/状态流枚举） | `specs/` |
| `M2` | 领域状态引擎、原子事务与校园种子数据 | `app/src/store/`（含 `domain/`） |
| `M3` | 移动端 APP 视图与页面交互（`/m/*`） | `app/src/mobile/` |
| `M4` | Web 后台管理端视图与页面交互（`/admin/*`） | `app/src/admin/` |
| `M5` | Playwright 多状态采集与 `handoff/` 导出器 | `scripts/` |
| `M6` | 规则引用校验器（`PR-01`–`PR-07`） | `checks/` |
| `M7` | 报告同源导出器（XMind 源数据、规范展示页、截图索引） | `report/` + `app/src/spec-views/` |
| `M8` | RP/1 编译链：采集 IR、规则映射、离线校验与逆向预览（macOS） | `.agent/skills/zee-rp-win-builder/` → `handoff/rp-ir.json`、`handoff/assets-raster/`、`handoff/rp1/` |
| `M9` | Windows 原生 RP 9 编译、打开验收与交付记录 | `build-win-rp9.ps1` → `axure-win/` |

---

## 6. 标准单行交接表（Design）

| 设计交接单行（格式：`[设计号/版本] · [所承需求/不变量] · [写权归属/允许的变化] · [契约或图引用] · [前提/失效条件]`） |
| --- |
| `DES-01/v1` · 承 `REQ-09/10`，守跨平台单向交接与双端同源联动不变量 · macOS 独写 `specs/app/handoff`，`M2` 独写领域状态，Windows 独写 `axure-win` · 见 §1.1 组件图 · 前提：同源浏览器 `localStorage` 可共享；若改独立后端则升级 C 级 |
| `DES-02/v1` · 承 `REQ-10`，守基准图与坐标零调试壳污染不变量 · 演示壳仅外挂于 `[data-capture-root]` 之外，允许增删演示快捷键 · 见 §1.3 与 `PR-01` · 前提：采集统一携带 `?capture=1`；若视口尺寸变更须同步改 `specs/design-tokens.json` |
| `DES-03/v1` · 承 `REQ-02/03/05`，守合法迁移、互斥终态与零超卖不变量 · `M2` 统一校验迁移边，允许内部存储结构重构 · 见 §2.1 双状态机与 `specs/flows.json`、`PR-02` · 前提：状态枚举仅从 `specs/flows.json` 读取 |
| `DES-04/v1` · 承 `REQ-04/07`，守退票递补总数守恒与信用优先级排序不变量 · `M2` 原子事务写票券与候补队列，允许调整通知文案模板 · 见 §2.2 时序图与 `PR-03` · 前提：单线程本地原子更新；若引入并发异步队列则需加乐观锁 |
| `DES-05/v1` · 承 `REQ-02/05/06`，守活动取消零有效票残留与批量退款一致性不变量 · `M2` 一次事务关闭活动并批量结算票券与通知 · 见 §2.3 时序图与 `PR-02` · 前提：单次取消同步结算；若未来改异步批处理则需引入补偿态 |
| `DES-06/v1` · 承 `REQ-10`，守 `handoff/` 确定性解析与构建绑定不变量 · `M5` 唯一产出 `handoff/`，允许新增非破坏性扩展字段 · 见 §3.1 Schema 与 `PR-01/05/06` · 前提：Windows 端消费本版 Schema；若 Windows 还原器变更字段要求须按 B 级升版 |
| `DES-07/v1` · 承 `REQ-09/10`，守 RP/1 与构建字节一致、先探针后全量、全量分母 72 不变量 · `M8` 独写 `handoff/rp1`，`M9` 独写 `axure-win`，允许调整映射规则但须重编整套并更新摘要 · 见 §3.2 · 前提：编译引擎锁定提交可取得且 Windows 有原生 RP 9；若引擎升级或改用 RP 10/11 按 C 级升版 |
