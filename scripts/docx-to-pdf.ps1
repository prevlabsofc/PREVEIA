param(
  [Parameter(Mandatory = $true)][string]$InputPath,
  [Parameter(Mandatory = $true)][string]$OutputPath
)

$ErrorActionPreference = 'Stop'
$inFull = (Resolve-Path $InputPath).Path
$outFull = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputPath)
$outDir = Split-Path $outFull -Parent
if (-not (Test-Path $outDir)) { New-Item -ItemType Directory -Path $outDir | Out-Null }

function Invoke-WithRetry {
  param([scriptblock]$Action, [int]$Tries = 8)
  for ($i = 1; $i -le $Tries; $i++) {
    try {
      return & $Action
    } catch {
      if ($i -eq $Tries) { throw }
      Start-Sleep -Milliseconds (400 * $i)
    }
  }
}

# Encerra instâncias órfãs que bloqueiam COM
Get-Process WINWORD -ErrorAction SilentlyContinue | ForEach-Object {
  try { $_.CloseMainWindow() | Out-Null } catch {}
}
Start-Sleep -Milliseconds 800
Get-Process WINWORD -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 500

$word = Invoke-WithRetry { New-Object -ComObject Word.Application }
$word.Visible = $false
$word.DisplayAlerts = 0
try {
  $doc = Invoke-WithRetry { $word.Documents.Open($inFull, $false, $true) }
  $wdFormatPDF = 17
  Invoke-WithRetry { $doc.SaveAs2($outFull, $wdFormatPDF) | Out-Null }
  Invoke-WithRetry { $doc.Close($false) | Out-Null }
  Write-Output "OK $outFull"
} finally {
  try { $word.Quit() } catch {}
  [System.Runtime.Interopservices.Marshal]::ReleaseComObject($word) | Out-Null
  [GC]::Collect()
  [GC]::WaitForPendingFinalizers()
}
