<#
.SYNOPSIS
  Windows 原生 Axure RP 9 确定性编译入口（基于 LilZeeCN/zee-rp RP/1 native backend）。

.DESCRIPTION
  强制锁定 target=9（Axure RP 9），在 Windows 本机完成：
  1) 检查 Node.js、Python（含 pillow/numpy/scipy/jsonschema）、zee-rp 路径与空白 RP 9 模板文件头（AC EF 09 00）；
  2) 执行 zee-rp proto.mjs check 静态类型与引用校验；
  3) 用 zee-rp 的 native 后端生成原生 Axure RP 9 文件，各页并行组装（默认先跑 s0-probe，严禁盲跑全量）；
  4) 把「内容区（上下滚动）」面板的滚动条打开（RP/1 没有这个属性，生成后补写并读回核对）；
  5) 校验产物二进制文件头为 AC EF 09 00（拒绝任何 RP 11 混入），输出打开与保存重开验收指引。

.EXAMPLE
  # 1. 首跑 S0 4页探针（强烈推荐先验通）
  .\.agent\skills\zee-rp-win-builder\scripts\build-win-rp9.ps1 -ZeeRpDir C:\work\zee-rp -Bundle s0-probe

.EXAMPLE
  # 2. S0 在 Axure RP 9 打开/预览/保存重开通过后，编译全量 25 页原型
  .\.agent\skills\zee-rp-win-builder\scripts\build-win-rp9.ps1 -ZeeRpDir C:\work\zee-rp -Bundle xiaoju-all
#>

[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [string]$ZeeRpDir,

  [ValidateSet('s0-probe', 'xiaoju-mobile', 'xiaoju-admin', 'xiaoju-all')]
  [string]$Bundle = 's0-probe',

  [string]$BlankTemplate = 'axure-win\template\blank-rp9.rp',

  [string]$PythonExe = '',

  [string]$AxureApp = '',

  # Axure 动态面板「滚动条」：0 从不 / 1 自动 / 2 垂直 / 3 水平。取值次序请先用 handoff\rp1\probe\scrollbar-probe.rp 核对。
  [ValidateRange(0, 3)]
  [int]$PanelScrollbars = 2,

  # 同时组装的页数。0 表示按处理器与内存自动决定（最多 6）；内存紧张时可设为 2。
  [ValidateRange(0, 16)]
  [int]$Jobs = 0,

  [switch]$AllowSynthBlank
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Assert-Rp9MagicHeader {
  param([string]$FilePath, [string]$Label)
  if (-not (Test-Path -LiteralPath $FilePath)) {
    throw "[$Label] 文件不存在：$FilePath"
  }
  $bytes = [System.IO.File]::ReadAllBytes((Resolve-Path -LiteralPath $FilePath).Path)
  if ($bytes.Length -lt 4) {
    throw "[$Label] 文件过短（<4字节），不是合法 .rp 文件：$FilePath"
  }
  $hex = ('{0:X2} {1:X2} {2:X2} {3:X2}' -f $bytes[0], $bytes[1], $bytes[2], $bytes[3])
  if ($bytes[0] -ne 0xAC -or $bytes[1] -ne 0xEF -or $bytes[2] -ne 0x09 -or $bytes[3] -ne 0x00) {
    throw "[$Label] 版本校验失败！期望 Axure RP 9 文件头 [AC EF 09 00]，实际为 [$hex]。严禁混用 RP 10/11 文件！"
  }
  Write-Host "[OK] $Label 文件头校验通过（Axure RP 9: $hex）" -ForegroundColor Green
}

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..\..\..')).Path
$ZeeRpAbs = (Resolve-Path -LiteralPath $ZeeRpDir).Path
$ProtoMjs = Join-Path $ZeeRpAbs 'scripts\proto.mjs'
$ReaderMjs = Join-Path $ZeeRpAbs 'scripts\rp-read.mjs'
$PinnedCommit = '2065bd043074af9d1311327c80197f13ccaa8911'
$Git = (Get-Command git -CommandType Application).Source
$Commit = & $Git -C $ZeeRpAbs rev-parse --verify HEAD
if ($LASTEXITCODE -ne 0 -or "$Commit".Trim() -ne $PinnedCommit) {
  throw "zee-rp 版本不匹配。请在指定仓库检出 $PinnedCommit。当前 HEAD：$Commit"
}
$Changes = & $Git -C $ZeeRpAbs status --porcelain --untracked-files=no
if ($LASTEXITCODE -ne 0 -or $Changes) {
  throw 'zee-rp 已跟踪文件存在修改或无法读取状态，请使用锁定提交的干净检出。'
}
foreach ($Tool in @($ProtoMjs, $ReaderMjs)) {
  if (-not (Test-Path -LiteralPath $Tool -PathType Leaf)) { throw "缺少 zee-rp 脚本：$Tool" }
}
$Node = (Get-Command node -CommandType Application).Source
$NodeMajor = & $Node -p "Number(process.versions.node.split('.')[0])"
if ($LASTEXITCODE -ne 0 -or [int]$NodeMajor -lt 18) { throw '编译需要 Node.js 18 或以上。' }

if ([string]::IsNullOrWhiteSpace($PythonExe)) {
  $Venv = Join-Path $ZeeRpAbs '.venv\Scripts\python.exe'
  if (Test-Path -LiteralPath $Venv -PathType Leaf) { $PythonExe = $Venv }
  else { $PythonExe = (Get-Command python -CommandType Application).Source }
}
$PythonAbs = (Resolve-Path -LiteralPath $PythonExe).Path
$SpecAbs = Join-Path $RepoRoot "handoff\rp1\$Bundle.rp1.json"
$MetaPath = Join-Path $RepoRoot 'handoff\rp1\build-meta.json'
if (-not (Test-Path -LiteralPath $SpecAbs -PathType Leaf) -or -not (Test-Path -LiteralPath $MetaPath -PathType Leaf)) {
  throw '缺少 handoff\rp1\ 下的 RP/1 或 build-meta.json。请同步同一次编译的整套产物。'
}
$Meta = Get-Content -LiteralPath $MetaPath -Raw -Encoding UTF8 | ConvertFrom-Json
$BundleMeta = @($Meta.bundles | Where-Object { $_.file -eq "$Bundle.rp1.json" })
if ($Meta.zee_rp_commit -ne $PinnedCommit -or $BundleMeta.Count -ne 1) {
  throw "构建元数据与 $Bundle 或锁定的 zee-rp 提交不匹配。"
}
$ActualHash = (Get-FileHash -LiteralPath $SpecAbs -Algorithm SHA256).Hash.ToLowerInvariant()
if ($ActualHash -ne $BundleMeta[0].sha256) { throw "RP/1 摘要与 build-meta.json 不符：$SpecAbs" }
Write-Host "[INFO] build=$($Meta.build_id) spec=$($Meta.spec_rev) dist=$($Meta.dist_hash) capture=$($Meta.capture_provenance.method)"

$EnvKeys = @('ZEE_PYTHON', 'AXURE_TARGET_VERSION', 'AXURE_BLANK_TEMPLATE', 'AXURE_BLANK_TEMPLATE_RP9', 'AXURE_APP_RP9', 'PYTHONDONTWRITEBYTECODE')
$SavedEnv = @{}
foreach ($Key in $EnvKeys) { $SavedEnv[$Key] = [Environment]::GetEnvironmentVariable($Key, 'Process') }
try {
  $env:ZEE_PYTHON = $PythonAbs
  $env:PYTHONDONTWRITEBYTECODE = '1'
  $env:AXURE_TARGET_VERSION = '9'
  $env:AXURE_BLANK_TEMPLATE = $null
  $env:AXURE_BLANK_TEMPLATE_RP9 = $null
  if (-not [string]::IsNullOrWhiteSpace($AxureApp)) {
    $env:AXURE_APP_RP9 = (Resolve-Path -LiteralPath $AxureApp).Path
  }
  if ($AllowSynthBlank) {
    # 即使允许内置合成，上游仍可能先命中 APPDATA / TEMP 下遗留的缓存空白模板；若存在必须过同一 Page 1 门禁。
    $CachedCandidates = @(
      (Join-Path ([Environment]::GetFolderPath('ApplicationData')) 'zee-axure\templates\axure-rp9-blank.rp'),
      (Join-Path $env:TEMP 'axure-rp9-blank.rp')
    ) | Where-Object { -not [string]::IsNullOrWhiteSpace($_) -and (Test-Path -LiteralPath $_ -PathType Leaf) }
    foreach ($Cached in $CachedCandidates) {
      Assert-Rp9MagicHeader -FilePath $Cached -Label '默认缓存 RP 9 模板'
      $CachedJson = & $Node $ReaderMjs $Cached --json | Out-String
      if ($LASTEXITCODE -ne 0) { throw "默认缓存模板无法读取，请清理后重试：$Cached" }
      $CachedInfo = $CachedJson | ConvertFrom-Json
      $CachedPages = @($CachedInfo.sitemap.pages)
      if ($CachedPages.Count -ne 1 -or $CachedPages[0].name -cne 'Page 1' -or $CachedInfo.counts.widgets -ne 0) {
        throw "默认缓存模板不符合单页零元件且页名为 Page 1 的门禁（$Cached）。请重命名或移走该缓存文件后重试。"
      }
    }
    Write-Warning '已清除两个显式模板变量并核验默认缓存模板，允许 zee-rp 使用内置合成或已通过门禁的默认模板。合成件仅用于前置验证。'
  } else {
    if ([IO.Path]::IsPathRooted($BlankTemplate)) { $TemplateAbs = $BlankTemplate }
    else { $TemplateAbs = Join-Path $RepoRoot $BlankTemplate }
    Assert-Rp9MagicHeader -FilePath $TemplateAbs -Label 'Windows RP 9 空白模板'
    $TemplateAbs = (Resolve-Path -LiteralPath $TemplateAbs).Path
    $TemplateJson = & $Node $ReaderMjs $TemplateAbs --json | Out-String
    if ($LASTEXITCODE -ne 0) { throw "zee-rp 无法读取 RP 9 模板：$TemplateAbs" }
    $TemplateInfo = $TemplateJson | ConvertFrom-Json
    $TemplatePages = @($TemplateInfo.sitemap.pages)
    if ($TemplatePages.Count -ne 1 -or $TemplatePages[0].name -cne 'Page 1' -or $TemplateInfo.counts.widgets -ne 0) {
      throw '请在 Axure RP 9 大纲中仅保留一张空白页，把中文版的「页面 1」精确重命名为「Page 1」，删除元件后重新保存模板。'
    }
    $env:AXURE_BLANK_TEMPLATE_RP9 = $TemplateAbs
  }

  $ZeeScripts = Join-Path $ZeeRpAbs 'scripts'
  $FontProbe = @'
import sys
sys.path.insert(0, sys.argv[1])
import PIL, numpy, scipy, jsonschema
if sys.version_info < (3, 10):
    raise RuntimeError("Python 3.10+ is required")
from proto_engine.fonts import load_font, FONT_PATHS, FALLBACK_FONT_PATHS
from pathlib import Path
from os import environ
print("Python:", sys.version.split()[0], "Pillow:", PIL.__version__)
for size, weight in [(13, 400), (14, 500), (18, 700)]:
    font = load_font(size, weight)
    face = getattr(font, "path", None)
    print(f"zee-rp measure {size}px/{weight}: {face if isinstance(face, (str, bytes)) else 'Pillow bundled default'}")
print("Existing zee-rp font candidates:", [p for p in FONT_PATHS + FALLBACK_FONT_PATHS if Path(p).is_file()])
fonts = Path(environ.get("WINDIR", r"C:\Windows")) / "Fonts"
print("Axure Microsoft YaHei candidates:", [str(p) for p in fonts.glob("msyh*")])
'@
  $FontInfo = & $PythonAbs -c $FontProbe $ZeeScripts
  if ($LASTEXITCODE -ne 0) {
    throw '需要 Python 3.10+ 和 pillow、numpy、scipy、jsonschema。请用 -PythonExe 指定已安装这些依赖的解释器。'
  }
  $FontInfo | ForEach-Object { Write-Host $_ }

  $Stamp = '{0}-{1}' -f (Get-Date -Format 'yyyyMMdd-HHmmss-fff'), ([Guid]::NewGuid().ToString('N').Substring(0, 10))
  $BuildDir = Join-Path $RepoRoot 'axure-win\build'
  $WorkDir = Join-Path $BuildDir "bundle-$Bundle-$Stamp"
  $OutRp = Join-Path $BuildDir "$Bundle-$Stamp.rp"
  New-Item -ItemType Directory -Force -Path $BuildDir | Out-Null
  $FontInfo | Set-Content -LiteralPath (Join-Path $BuildDir "$Bundle-$Stamp-fonts.txt") -Encoding UTF8

  Write-Host '[STEP 1/4] zee-rp check'
  & $Node $ProtoMjs check --spec $SpecAbs | Tee-Object -FilePath (Join-Path $BuildDir "$Bundle-$Stamp-check.json")
  if ($LASTEXITCODE -ne 0) { throw 'zee-rp check 未通过，已中止编译。' }

  Write-Host '[STEP 2/4] 生成原生 .rp（各页并行组装，-Jobs 可调并行数）'
  $RawRp = Join-Path $BuildDir "$Bundle-$Stamp-raw.rp"
  & $Node (Join-Path $PSScriptRoot 'generate-rp-parallel.mjs') --zee-rp $ZeeRpAbs --spec $SpecAbs --out-dir $WorkDir --out-rp $RawRp --jobs $Jobs | Tee-Object -FilePath (Join-Path $BuildDir "$Bundle-$Stamp-generate.json")
  if ($LASTEXITCODE -ne 0) { throw "zee-rp generate 失败（exit=$LASTEXITCODE）。工作目录：$WorkDir" }

  Write-Host "[STEP 3/4] 打开内容面板滚动条（scrollbars=$PanelScrollbars）"
  & $Node (Join-Path $PSScriptRoot 'set-panel-scrollbars.mjs') --zee-rp $ZeeRpAbs --in $RawRp --out $OutRp --value $PanelScrollbars | Set-Content -LiteralPath (Join-Path $BuildDir "$Bundle-$Stamp-scrollbars.json") -Encoding UTF8
  if ($LASTEXITCODE -ne 0) { throw "滚动条补写失败。未处理的文件仍在：$RawRp" }

  Write-Host '[STEP 4/4] 校验 RP 9 容器版本'
  Assert-Rp9MagicHeader -FilePath $OutRp -Label '生成产物'
  Write-Host "编译完成：$OutRp"
  Write-Host '请用原生 Axure RP 9 打开、F5 预览、Ctrl+S 保存并关闭重开。S0 验收后再运行 -Bundle xiaoju-all。'
} finally {
  foreach ($Key in $EnvKeys) {
    [Environment]::SetEnvironmentVariable($Key, $SavedEnv[$Key], 'Process')
  }
}
