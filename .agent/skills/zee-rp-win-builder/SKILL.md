---
name: zee-rp-win-builder
description: 将校聚 app/dist 的页面与采集态转换成 RP/1，离线校验后交由 Windows Axure RP 9 编译和验收。
---

# 校聚 Axure RP 9 原型流水线

在仓库根目录执行。页面、采集态和声明交互以 `specs/ia-routes.json` 为准。

```sh
scripts=.agent/skills/zee-rp-win-builder/scripts
node "$scripts/extract-rp-ir.mjs"
node "$scripts/compile-rp1.mjs"
node "$scripts/preview-rp-ir.mjs" --zee-rp /path/to/zee-rp
node "$scripts/test-font-measurement.mjs" /path/to/zee-rp
node "$scripts/test-validator-negatives.mjs"
node checks/run.mjs PR-01@1 manifest-integrity-full
node checks/run.mjs PR-06@1
```

Chrome 采集使用项目现有 `app/dist`，需要可启动 Chrome 和回环 HTTP 服务的宿主。若沙箱阻断采集，保留 IR 的实际来源记录并在合适的宿主补跑。切片采集可用 `--slice=S0 --out=handoff/rp1/slices/S0/rp-ir.json`，切片编译使用 `--ir=handoff/rp1/slices/S0/rp-ir.json`。

macOS 产物位于 `handoff/rp-ir.json`、`handoff/assets-raster/` 和 `handoff/rp1/`。后者包含四个规格、相对路径 PNG、逆向预览、`prebuild-checklist.md` 和 `build-meta.json`。独立切片写入 `handoff/rp1/slices/<slice>/`，全量分母始终为 72。

Windows 从 `handoff/rp1/` 读取输入。在原生 Axure RP 9 中保存单页空白模板，页名使用 `Page 1`。运行 `build-win-rp9.ps1` 时先生成 S0，打开、预览、保存并重开通过后再生成全量。模板保存在 `axure-win/template/`，编译输出位于 `axure-win/build/`。

- [RP/1 映射](references/rp1-mapping.md)
- [交互规则](references/interaction-wiring.md)
- [Windows RP 9 操作手册](references/win-rp9-playbook.md)
