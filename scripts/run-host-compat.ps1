# PowerShell Wrapper for Unified Host-Assisted Compatibility Verification (Execution 4D-3B)
# Launches an isolated browser session and invokes scripts/host-compat-verify.mjs
# without mutating personal browser profiles or storing API keys in PowerShell history/files.

[CmdletBinding()]
param(
  [ValidateSet('auto', 'chrome', 'edge', 'brave', 'firefox', 'none')]
  [string]$Browser = 'auto',
  [switch]$ProbeGemini,
  [switch]$Interactive,
  [switch]$DryRun,
  [string]$ReportOut = 'sandbox-storage/reviews/execution-4d-3b/HOST_COMPAT_RUN_RESULT.json'
)

$ErrorActionPreference = 'Stop'

if ($ProbeGemini -and -not $env:GEMINI_API_KEY -and -not $DryRun) {
  $secureKey = Read-Host -Prompt 'Enter GEMINI_API_KEY (held in memory only, not logged)' -AsSecureString
  $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureKey)
  try {
    $env:GEMINI_API_KEY = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
  } finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
  }
}

$nodeArgs = @('scripts/host-compat-verify.mjs', "--launch=$Browser", "--report-out=$ReportOut")
if ($ProbeGemini) { $nodeArgs += '--probe-gemini' }
if ($Interactive) { $nodeArgs += '--interactive' }
if ($DryRun) { $nodeArgs += '--dry-run' }

try {
  & node @nodeArgs
  exit $LASTEXITCODE
} finally {
  if ($ProbeGemini -and $secureKey) {
    Remove-Item Env:GEMINI_API_KEY -ErrorAction SilentlyContinue
  }
}
