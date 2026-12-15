# 校聚（XiaoJu）校园活动发布与参与平台

> **工程方法**：基于《Agent Engineering 工程设计框架（v0.3.1）》独立实践，严格区分**推理框架（标准层 + 计划层）**与**实现框架（实现层）**。  
> **跨平台路线**：macOS 端双端可运行 Web 蓝图与确定性采集 → GitHub 单向契约包 `handoff/` → Windows 端原生 Axure RP 9 还原与验收。

---

## 1. 仓库层级与权威入口

| 层级 | 目录/文件 | 权威职责 | 写权 |
| --- | --- | --- | --- |
| **原始输入** | `orginal-material/requirement.md` | 课程设计原始任务书与评分标准 | 只读 |
| **推理框架 · 标准层** | `reasoning/requirements.md` | 10 条业务与交付需求（`REQ-01`–`REQ-10`），含正反例与排除范围 | 推理层维护 |
| **推理框架 · 标准层** | `reasoning/design.md` | 轻量化原型文档：写权边界、5 幅最小 UML、`handoff/` Schema、总体规则 `PR-01`–`PR-07` 与模块计数口径 `M1–M7` | 推理层维护 |
| **推理框架 · 前端专项** | `reasoning/frontend-design.md` | 响应式前端专项设计：三档视口断点、`@container` 容器查询、流体排版、原生 `<dialog>`/`popover`/响应式表格规范与 Playwright 视口采集桥接（`DES-FE-01`–`05`） | 推理层维护 |
| **机器契约 SSOT** | `specs/ia-routes.json` | 25 页路由树、54 个采集态、72 项声明动态交互与切片分配（锚定 `DES-01@v1`） | 锚定标准层 |
| **机器契约 SSOT** | `specs/design-tokens.json` | 视觉色板、字号、间距、圆角、阴影与双端视口规范（`390×844` / `1440×900`） | 锚定标准层 |
| **机器契约 SSOT** | `specs/flows.json` | 活动/票券权威状态机与合法迁移边、候补排序、青春值/信用规则与确定性种子人物 | 锚定标准层 |
| **推理框架 · 计划层** | `reasoning/process.md` | 外部缺口队列（`GAP-01`–`GAP-05`）、5 个纵向切片（`S0`–`S4`）与 1+3 划界、证伪止损指引 | 计划层维护 |
| **推理框架 · 计划层** | `reasoning/acceptance-plan.md` | 独立可重放验收场景（`ACP-01`–`ACP-05`）、三速反馈、汇报纪律与周期末审计协议 | 计划层维护 |
| **进度与现状日志** | `reasoning/progress-log.md` | 面向人的完成进度表、每轮刷新的当前实建 UML 架构图、踩坑修复与保留的验收证据 | 每切片末更新 |
| **实现层（待实现会话创建）** | `app/`、`scripts/`、`checks/`、`handoff/`、`report/` | React+Vite+TS+Zustand（`pnpm`）双端应用、Playwright 采集、规则校验脚本与交接包 | 实现会话 |
| **RP/1 编译链（M8）** | `.agent/skills/zee-rp-win-builder/` → `handoff/rp1/` | 由 `app/dist` 编译四个 RP/1 包并离线校验，摘要写入 `build-meta.json` | macOS |
| **Windows 端（M9）** | `axure-win/` | 只读消费 `handoff/rp1/`，用锁定 zee-rp 生成原生 RP 9 `.rp` 并回写验收记录；计划见 `reasoning/process.md` `S5` | Windows 端 |

---

## 2. 给实现层新会话的启动指引

当你新开会话接手**实现层（实现 + 测试）**时，请严格按以下顺序开展：

1. **先读五份推理文档与三份 SSOT**：
   - `reasoning/requirements.md` → `reasoning/design.md` → `reasoning/frontend-design.md` → `reasoning/process.md` → `reasoning/acceptance-plan.md`
   - 机器参数唯一来源为 `specs/ia-routes.json`、`specs/design-tokens.json`、`specs/flows.json`，**禁止在代码或脚本里硬编码第二套路由、状态名、色值、断点或覆盖率分母**。
2. **从 `GAP-01`（`S0`）启动，严禁瀑布式先写全量页面**：
   - 先用 4 个 `S0` 页面穿通 `specs → app → scripts/capture.mjs → handoff/ → checks/run.mjs`，跑通 `PR-01@1`、`PR-06@1` 与 `PR-07@1` 并在视觉基调确认后再推进 `S1`–`S4`。
3. **严守五条实现红线**：
   - **真响应式 + 纯净视口采集隔离**：业务节点流体渲染不写死像素画布，由 Playwright 切视口（`390×844` / `768×1024` / `1440×900`）重排采集；演示/角色切换壳严禁进入 `[data-capture-root]`，`?capture=1` 下完全隐藏；
   - **总体边界防御 + 内部 Fail-Fast**：只在 `M2` 领域边界、`M5` 采集边界和 `M6` 校验脚本守住 `PR-01`–`PR-07`，组件内部不堆多层兜底吞错；
   - **统一四退出码 JSON**：`node checks/run.mjs <RULE>@<REV> <CASE>` 必须输出约定 JSON 且退出码与 `exit` 一致（`0/1/2/3`），严禁把 `2` 伪装为 `3`；
   - **反 Goodhart**：禁止通过删减 `specs/ia-routes.json` 交互项或把无状态变化的空按钮计入分子来凑 90% 覆盖率；
   - **遇到设计证伪严禁静默 hack**：按 `reasoning/process.md` §3 固定四字段最小反例并上报，单次根因波及 `M1–M7` 中 ≥3 个模块联动修改时停止叠补丁。
4. **每轮切片结束遵守“人读优先”四段式汇报纪律（详见 `reasoning/acceptance-plan.md` §3.1）**：
   - 先更新 `reasoning/progress-log.md`（刷新总体进度表、更新**当前实建 UML 架构图**区分“已落地 vs 占位”、追加本轮业务可见进展、踩坑修复与验收证据），再同步更新 `reasoning/process.md` §1 缺口状态；
   - 给用户的交付回复**禁止堆砌文件名、模块代码号和长串哈希**，必须按四段呈现：① 进度总览与产品现在能做什么 → ② 当前实建 UML 架构图 → ③ 保留的关键验收证据（规则通过项、扰动实测、截图链接、真实踩坑修复） → ④ 下一步与需人确认的点；
   - 原有机器单行交接（实现行 + 测试行，含构建哈希与 `spec_rev`）统一收入 `progress-log.md` 折叠附录或回复末尾折叠区，供下一会话和独立审计追溯，不喧宾夺主。
