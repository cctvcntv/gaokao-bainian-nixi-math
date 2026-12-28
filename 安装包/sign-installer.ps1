# 高考百日逆袭（数学）安装包代码签名脚本
# 需要：CA 签发的代码签名证书（PFX 文件，或已安装到 Windows 证书存储的 USB Token / 云 HSM 证书）+ Windows SDK signtool.exe
# 用法：
#   .\sign-installer.ps1 -PfxPath "D:\certs\codesign.pfx"              # 交互输入 PFX 密码
#   .\sign-installer.ps1 -PfxPath "D:\certs\codesign.pfx" -PfxPassword "***"
#   .\sign-installer.ps1 -Thumbprint "ABCDEF..."                        # USB Token / 云 HSM 已安装证书
# 可选参数：
#   -Installer <exe路径>     默认同目录下 高考百日逆袭（数学）安装包.exe
#   -TimestampUrl <Url>      默认 http://timestamp.digicert.com
#   -NoTimestamp             不添加时间戳（不推荐；证书过期后签名将失效）
#   -NoBackup                不备份原文件（默认备份到同目录 backup\）
#   -SignToolPath <exe路径>  手动指定 signtool.exe
[CmdletBinding()]
param(
  [string]$Installer = (Join-Path $PSScriptRoot '高考百日逆袭（数学）安装包.exe'),
  [string]$PfxPath = '',
  [string]$PfxPassword = '',
  [string]$Thumbprint = '',
  [string]$TimestampUrl = 'http://timestamp.digicert.com',
  [switch]$NoTimestamp,
  [switch]$NoBackup,
  [string]$SignToolPath = ''
)

$ErrorActionPreference = 'Stop'

function Find-SignTool {
  param([string]$Preferred)
  if ($Preferred) {
    if (-not (Test-Path -LiteralPath $Preferred)) { throw "指定的 signtool.exe 不存在：$Preferred" }
    return (Resolve-Path -LiteralPath $Preferred).Path
  }
  $cmd = Get-Command signtool.exe -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $roots = @()
  if (${env:ProgramFiles(x86)}) { $roots += (Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\bin') }
  if ($env:ProgramFiles) { $roots += (Join-Path $env:ProgramFiles 'Windows Kits\10\bin') }
  $candidates = @()
  foreach ($r in $roots) {
    if (Test-Path -LiteralPath $r) {
      $candidates += Get-ChildItem -LiteralPath $r -Recurse -Filter signtool.exe -File -ErrorAction SilentlyContinue | Where-Object { $_.FullName -match '\\x64\\' }
    }
  }
  if ($candidates.Count -eq 0) {
    throw '未找到 signtool.exe。请安装 Windows SDK（含 Signing Tools）或通过 -SignToolPath 指定路径。'
  }
  return ($candidates | Sort-Object FullName -Descending | Select-Object -First 1).FullName
}

if (-not (Test-Path -LiteralPath $Installer)) { throw "找不到安装包：$Installer" }
$installerFull = (Resolve-Path -LiteralPath $Installer).Path
$signtool = Find-SignTool -Preferred $SignToolPath
Write-Host "使用签名工具：$signtool"

# 1) 定位/导入证书
if ($PfxPath) {
  if (-not (Test-Path -LiteralPath $PfxPath)) { throw "找不到 PFX 证书文件：$PfxPath" }
  if (-not $PfxPassword) {
    $sec = Read-Host "请输入 PFX 证书密码（不回显）" -AsSecureString
  } else {
    $sec = ConvertTo-SecureString $PfxPassword -AsPlainText -Force
  }
  Write-Host '正在把 PFX 证书导入当前用户证书存储（Cert:\CurrentUser\My）…'
  $imported = Import-PfxCertificate -FilePath (Resolve-Path -LiteralPath $PfxPath).Path -CertStoreLocation Cert:\CurrentUser\My -Password $sec
  $Thumbprint = $imported.Thumbprint
  Write-Host "证书已导入，指纹：$Thumbprint（私钥由 Windows 当前用户保护）"
} elseif (-not $Thumbprint) {
  $certs = @(Get-ChildItem Cert:\CurrentUser\My, Cert:\LocalMachine\My -CodeSigningCert -ErrorAction SilentlyContinue | Where-Object { $_.HasPrivateKey })
  if ($certs.Count -eq 0) {
    throw "未找到可用代码签名证书。请通过 -PfxPath 提供 CA 签发的 PFX，或将 USB Token/云 HSM 证书安装到证书存储后通过 -Thumbprint 指定指纹。"
  }
  if ($certs.Count -gt 1) {
    $list = ($certs | ForEach-Object { "  $($_.Thumbprint)  $($_.Subject)" }) -join "`n"
    throw "证书存储中存在多张代码签名证书，请用 -Thumbprint 指定：`n$list"
  }
  $Thumbprint = $certs[0].Thumbprint
}

$certInfo = Get-ChildItem Cert:\CurrentUser\My, Cert:\LocalMachine\My -CodeSigningCert -ErrorAction SilentlyContinue |
  Where-Object { $_.Thumbprint -eq $Thumbprint } | Select-Object -First 1
if (-not $certInfo) { throw "证书存储中未找到指纹为 $Thumbprint 的证书" }
if (-not $certInfo.HasPrivateKey) { throw "证书 $Thumbprint 没有关联私钥，无法签名。请确认 USB Token/云 HSM 已连接并解锁。" }
if ($certInfo.NotAfter -lt (Get-Date)) { throw "证书已过期：$($certInfo.NotAfter)" }
Write-Host "使用证书：$($certInfo.Subject)"
Write-Host "指纹：$($certInfo.Thumbprint)  有效期至：$($certInfo.NotAfter)"
if ($certInfo.Subject -match 'CN=([^,]+)') { Write-Host "发布者名称（CN）：$($Matches[1])" }

# 2) 备份原安装包
if (-not $NoBackup) {
  $backupDir = Join-Path (Split-Path -Parent $installerFull) 'backup'
  New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
  $base = [IO.Path]::GetFileNameWithoutExtension($installerFull)
  $backupPath = Join-Path $backupDir ("$base-unsigned-" + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.exe')
  Copy-Item -LiteralPath $installerFull -Destination $backupPath -Force
  Write-Host "已备份未签名安装包：$backupPath"
}

# 3) 调用 signtool 签名（RFC3161 时间戳 + SHA-256）
$signArgs = @('sign', '/v', '/fd', 'sha256')
if (-not $NoTimestamp) {
  if ([string]::IsNullOrWhiteSpace($TimestampUrl)) { throw 'TimestampUrl 不能为空；或添加 -NoTimestamp 明确跳过时间戳' }
  $signArgs += @('/tr', $TimestampUrl, '/td', 'sha256')
}
$isMachineStore = $false
try { $isMachineStore = ($certInfo.PSParentPath -match 'LocalMachine') } catch { }
if ($isMachineStore) { $signArgs += '/sm' }
$signArgs += @('/sha1', $Thumbprint, $installerFull)
Write-Host '正在签名…'
& $signtool @signArgs
if ($LASTEXITCODE -ne 0) {
  throw "signtool 签名失败（退出码 $LASTEXITCODE）。请检查证书私钥访问权限、USB Token/云端解锁状态、时间戳服务器网络连通性；也可尝试 -TimestampUrl http://timestamp.sectigo.com。"
}

# 4) 验证签名
$sig = Get-AuthenticodeSignature -LiteralPath $installerFull
Write-Host "签名校验状态：$($sig.Status)"
if ($sig.StatusMessage) { Write-Host "状态说明：$($sig.StatusMessage)" }
if ($sig.SignerCertificate) {
  Write-Host "签名者：$($sig.SignerCertificate.Subject)"
  Write-Host "证书指纹：$($sig.SignerCertificate.Thumbprint)"
}
if ($sig.TimeStamperCertificate) { Write-Host "时间戳：$($sig.TimeStamperCertificate.Subject)  有效期至 $($sig.TimeStamperCertificate.NotAfter)" }
$hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $installerFull).Hash
Write-Host "SHA256：$hash"
if ($sig.Status -ne 'Valid') {
  throw "签名未通过信任校验（Status=$($sig.Status)）。请确认 CA 中级证书链已正确安装、证书未过期/吊销，且时间戳服务器可访问。"
}
Write-Host '签名成功且证书链校验通过（Valid）。'
