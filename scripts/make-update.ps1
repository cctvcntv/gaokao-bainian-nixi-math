# 生成在线更新包与更新清单（由项目作者发布新版本时使用）
# 用法：pwsh -File scripts/make-update.ps1 -Version 1.4.1 -Notes "修复 xxx" [-MinVersion 1.3.0] [-OutDir data/updates]
param(
  [Parameter(Mandatory = $true)][string]$Version,
  [string]$Notes = '',
  [string]$MinVersion = '',
  [string]$OutDir = ''
)
$ErrorActionPreference = 'Stop'
if ($Version -notmatch '^\d+\.\d+\.\d+([-+][0-9A-Za-z.-]+)?$') { throw "版本号格式无效：$Version（应为 x.y.z）" }
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
if (-not $OutDir) { $OutDir = Join-Path $root 'data\updates' }
$outFull = [IO.Path]::GetFullPath($OutDir)
New-Item -ItemType Directory -Force -Path $outFull | Out-Null

$stage = Join-Path ([IO.Path]::GetTempPath()) ('gk-make-update-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force -Path $stage | Out-Null
try {
  Copy-Item -LiteralPath (Join-Path $root 'server') -Destination (Join-Path $stage 'server') -Recurse -Force
  Copy-Item -LiteralPath (Join-Path $root 'dist') -Destination (Join-Path $stage 'dist') -Recurse -Force
  if (Test-Path -LiteralPath (Join-Path $root 'README.md')) { Copy-Item -LiteralPath (Join-Path $root 'README.md') -Destination (Join-Path $stage 'README.md') -Force }
  $pkgText = Get-Content -LiteralPath (Join-Path $root 'package.json') -Raw -Encoding UTF8
  $pkgText = [regex]::Replace($pkgText, '"version"\s*:\s*"[^"]+"', '"version": "' + $Version + '"', 1)
  [IO.File]::WriteAllText((Join-Path $stage 'package.json'), $pkgText, (New-Object System.Text.UTF8Encoding($false)))

  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $zipName = "bainian-nixi-$Version.zip"
  $zipPath = Join-Path $outFull $zipName
  if (Test-Path -LiteralPath $zipPath) { Remove-Item -LiteralPath $zipPath -Force }
  [System.IO.Compression.ZipFile]::CreateFromDirectory($stage, $zipPath, [System.IO.Compression.CompressionLevel]::Optimal, $false)
  $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $zipPath).Hash.ToLowerInvariant()
  $size = (Get-Item -LiteralPath $zipPath).Length
  $manifest = [ordered]@{
    version = $Version
    publishedAt = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ')
    notes = $Notes
    minVersion = $MinVersion
    url = $zipName
    sha256 = $hash
    size = $size
  }
  $manifestPath = Join-Path $outFull 'manifest.json'
  $json = $manifest | ConvertTo-Json -Depth 5
  [IO.File]::WriteAllText($manifestPath, $json, (New-Object System.Text.UTF8Encoding($false)))
  Write-Output "Update package: $zipPath"
  Write-Output "Manifest: $manifestPath"
  Write-Output "Version: $Version  SHA256: $hash  Size: $size"
} finally {
  if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue }
}
