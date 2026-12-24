# Windows 原生 Axure RP 9 首跑

1. 以 Git 仓库方式获取 `LilZeeCN/zee-rp`，检出提交 `2065bd043074af9d1311327c80197f13ccaa8911`。准备 Node.js 18+ 和 Python 3.10+，在 Python 环境按 zee-rp 的 `requirements.txt` 安装 `pillow numpy scipy jsonschema`。克隆本仓库前确认 `.gitattributes` 已生效，`handoff/` 按字节检出，否则 RP/1 摘要校验会失败。
2. 同步同轮的 `handoff/rp1/`，保留 `assets/` 相对路径和 `build-meta.json`。入口验证所选规格的 SHA-256。
3. 用 Windows Axure RP 9 新建工程，保留一个无元件的页面。中文版默认「页面 1」时，在大纲重命名为精确的 `Page 1`，保存到 `axure-win\template\blank-rp9.rp`。入口验证 `AC EF 09 00`，并用 `rp-read.mjs` 读取页名和元件数。
4. 先用 Axure 打开 `handoff\rp1\probe\scrollbar-probe.rp`。四个面板的滚动条依次写入 0、1、2、3，确认哪一个能上下滚动。脚本默认用 2；结果不同就在后面的命令里加 `-PanelScrollbars <数值>`。
5. 从项目根目录执行 S0 首开。

```powershell
$Build = '.\.agent\skills\zee-rp-win-builder\scripts\build-win-rp9.ps1'
& $Build -ZeeRpDir C:\work\zee-rp -Bundle s0-probe
```

产物、检查 JSON、实际 Python/Pillow/测量字体记录与中间目录集中在 `axure-win\build\`，用毫秒与随机后缀标识本轮。打开 `s0-probe-*.rp`，核对中文文本、内容区能否上下滚动、首页分类与排序、报名入口和活动审核表格。在 Axure 按 F5 验证交互，Ctrl+S 保存后关闭并重开。完成这些检查再生成全量。

```powershell
& $Build -ZeeRpDir C:\work\zee-rp -Bundle xiaoju-all
```

生成时各页并行组装，耗时写入 `*-generate.json`。内存紧张时加 `-Jobs 2`。滚动条补写前的文件保留为 `*-raw.rp`，结果写入 `*-scrollbars.json`。

`-PythonExe` 可指定解释器，`-BlankTemplate` 可传仓库相对或绝对路径。`-AllowSynthBlank` 清除通用和 RP9 模板变量后允许上游使用其默认候选或内置合成路径。用作诊断时记录实际模板来源。

`AXURE_DEFAULT_SETTINGS_RP9` 指向 **DefaultSettings 本身**，例如 `C:\Program Files (x86)\Axure\Axure RP 9\DefaultSettings`。`AXURE_INSTALL_ROOT_RP9` 指向 **安装根目录**，例如 `C:\Program Files (x86)\Axure\Axure RP 9`。上游由此定位 `DefaultSettings\Prototype_Files\resources\scripts\axure`。Windows 实际的渲染字体与 Pillow 测量字体都应核对。

按 [验收与人工收尾清单](../../../../handoff/rp1/prebuild-checklist.md) 记录 Windows 结果。逆向 HTML、静态诊断和离线合成验证属于前置证据。
