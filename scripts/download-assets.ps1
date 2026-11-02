param([string]$ManifestPath = 'design/assets.json')
$ErrorActionPreference = 'Stop'
$taskRoot = Split-Path -Parent $PSScriptRoot
$taskManifest = Get-Content -Raw (Join-Path $taskRoot $ManifestPath) | ConvertFrom-Json
$taskAssetDir = Join-Path $taskRoot 'public/assets'
New-Item -ItemType Directory -Force -Path $taskAssetDir | Out-Null
foreach ($taskAsset in $taskManifest.PSObject.Properties) {
  $taskDestination = Join-Path $taskRoot ('public' + $taskAsset.Value.path)
  if (-not (Test-Path -LiteralPath $taskDestination)) {
    & curl.exe -f -s -S -L --retry 2 $taskAsset.Value.url -o $taskDestination
    if ($LASTEXITCODE -ne 0) { throw "Asset download failed: $($taskAsset.Name)" }
  }
  if ((Get-Item -LiteralPath $taskDestination).Length -eq 0) { throw "Empty asset: $taskDestination" }
}
Write-Output "Verified $(@($taskManifest.PSObject.Properties).Count) asset entries."
