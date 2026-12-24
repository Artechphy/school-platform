---
name: zee-rp-win-builder
description: 将校聚 app/dist 的页面与采集态转换成 RP/1，离线校验后交由 Windows Axure RP 9 编译和验收。
---

# 校聚 Axure RP 9 原型流水线

在仓库根目录执行。页面、采集态和声明交互以 `specs/ia-routes.json` 为准。

```sh
scripts=.agent/skills/zee-rp-win-builder/scripts
zee=/path/to/zee-rp
# 1. 先跑 S0
s0=handoff/rp1/slices/S0
node "$scripts/extract-rp-ir.mjs" --slice=S0
node "$scripts/compile-rp1.mjs" --ir=$s0/rp-ir.json --out-dir=$s0
node "$scripts/preview-rp-ir.mjs" --slice=S0 --zee-rp "$zee"
# 2. S0 通过后跑全量
node "$scripts/extract-rp-ir.mjs" --slice=ALL
node "$scripts/compile-rp1.mjs"
node "$scripts/preview-rp-ir.mjs" --zee-rp "$zee"
node "$scripts/test-font-measurement.mjs" "$zee"
node "$scripts/test-validator-negatives.mjs"
node checks/run.mjs PR-01@1 manifest-integrity-full
node checks/run.mjs PR-06@1
```

Chrome 采集使用项目现有 `app/dist`，需要可启动 Chrome 和回环 HTTP 服务的宿主。若沙箱阻断采集，保留 IR 的实际来源记录并在合适的宿主补跑。页面或 `specs/` 改动后，先重新构建 `app/` 并运行 `scripts/capture.mjs`，再从第 1 步开始。

macOS 产物位于 `handoff/rp-ir.json`、`handoff/assets-raster/` 和 `handoff/rp1/`。后者包含四个规格、相对路径 PNG、逆向预览、`prebuild-checklist.md` 和 `build-meta.json`。独立切片写入 `handoff/rp1/slices/<slice>/`，全量分母始终为 72。

Windows 从 `handoff/rp1/` 读取输入。在原生 Axure RP 9 中保存单页空白模板，页名使用 `Page 1`。运行 `build-win-rp9.ps1` 时先生成 S0，打开、预览、保存并重开通过后再生成全量。模板保存在 `axure-win/template/`，编译输出位于 `axure-win/build/`。

| 脚本 | 职责 |
| --- | --- |
| `rp-scenes.mjs` | 每页要采集哪些状态，全部通过真实操作得到 |
| `rp-dom.mjs` / `rp-variants.mjs` | 读取页面坐标与样式，合并同一画面的多次采集 |
| `rp-model.mjs` / `interaction-rules.mjs` | 业务变量、派生值与每个控件的交互规则 |
| `rp-render.mjs` / `compile-rp1.mjs` | 生成控件、中继器与固定画框 |
| `validate-rp1.mjs` | 门禁：真交互、中继器、确认弹窗、封禁拦截、画面干净 |
| `rp_regress.py` | 在 zee-rp 参考运行时逐条操作并断言，预览命令会自动调用 |
| `generate-rp-parallel.mjs` | 各页并行生成原生 `.rp`，结果与上游串行命令一致 |
| `set-panel-scrollbars.mjs` | 给内容面板补上滚动条 |

- [RP/1 映射](references/rp1-mapping.md)
- [交互规则](references/interaction-wiring.md)
- [Windows RP 9 操作手册](references/win-rp9-playbook.md)
