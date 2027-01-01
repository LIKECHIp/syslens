# Builds standalone zero-console Windows .EXE launchers using built-in csc.exe
param(
  [string]$OutDir = "C:\Users\user\Downloads",
  [switch]$IncludeOwner
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem

$csc = 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path $csc)) { throw "csc.exe not found at $csc" }
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$launcherSrc = Join-Path $root 'SysLensLauncher.cs'

function Build-Edition {
  param([string]$ExeName, [bool]$IsOwner, [string]$DirTag, [int]$DefaultPort)
  $stage = Join-Path $env:TEMP ("syslens_build_" + [Guid]::NewGuid().ToString('N'))
  $zipPath = Join-Path $env:TEMP ("syslens_payload_" + [Guid]::NewGuid().ToString('N') + ".zip")
  $csPatched = Join-Path $env:TEMP ("syslens_launcher_" + [Guid]::NewGuid().ToString('N') + ".cs")
  try {
    New-Item -ItemType Directory -Path (Join-Path $stage 'public') -Force | Out-Null
    Copy-Item -Path (Join-Path $root 'server.ps1') -Destination (Join-Path $stage 'server.ps1') -Force
    Copy-Item -Path (Join-Path $root 'public\*') -Destination (Join-Path $stage 'public') -Recurse -Force
    $flagVal = if ($IsOwner) { 'true' } else { 'false' }
    $flagLabel = if ($IsOwner) { 'Owner Edition (Opal)' } else { 'Community Edition' }
    $flagJs = "// SysLens Edition Flag ($flagLabel)`r`nwindow.__SYSLENS_OWNER__ = $flagVal;`r`n"
    [System.IO.File]::WriteAllText((Join-Path $stage 'public\js\owner-flags.js'), $flagJs, [System.Text.UTF8Encoding]::new($false))

    if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
    [System.IO.Compression.ZipFile]::CreateFromDirectory($stage, $zipPath, [System.IO.Compression.CompressionLevel]::Optimal, $false)

    $csText = [System.IO.File]::ReadAllText($launcherSrc, [System.Text.Encoding]::UTF8)
    $csText = $csText.Replace('private const string APP_DIR_NAME = "SysLensDesktop";', "private const string APP_DIR_NAME = `"$DirTag`";")
    $csText = $csText.Replace('private const int DEFAULT_PORT = 47890;', "private const int DEFAULT_PORT = $DefaultPort;")
    $title = if ($IsOwner) { 'SysLens Owner Edition (Opal)' } else { 'SysLens' }
    $csText = $csText.Replace('private const string APP_TITLE = "SysLens";', "private const string APP_TITLE = `"$title`";")
    [System.IO.File]::WriteAllText($csPatched, $csText, [System.Text.UTF8Encoding]::new($false))

    $outExe = Join-Path $OutDir $ExeName
    & $csc /nologo /target:winexe /optimize+ /out:"$outExe" `
      /r:System.Windows.Forms.dll /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll `
      /resource:"$zipPath,syslens_payload.zip" "$csPatched"
    if ($LASTEXITCODE -ne 0) { throw "csc.exe failed for $ExeName" }
    $fi = Get-Item $outExe
    Write-Output "BUILT $outExe ($($fi.Length) bytes)"
  } finally {
    if (Test-Path $stage) { Remove-Item $stage -Recurse -Force -ErrorAction SilentlyContinue }
    if (Test-Path $zipPath) { Remove-Item $zipPath -Force -ErrorAction SilentlyContinue }
    if (Test-Path $csPatched) { Remove-Item $csPatched -Force -ErrorAction SilentlyContinue }
  }
}

Build-Edition -ExeName 'SysLens-Community.exe' -IsOwner $false -DirTag 'SysLensCommunity' -DefaultPort 47890
if ($IncludeOwner) {
  Build-Edition -ExeName 'SysLens-Opal-Owner-Edition.exe' -IsOwner $true -DirTag 'SysLensOpalOwner' -DefaultPort 47895
}
