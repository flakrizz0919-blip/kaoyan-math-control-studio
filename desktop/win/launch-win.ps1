param([switch]$SmokeTest)
$ErrorActionPreference = 'Stop'
$runtime = Join-Path $PSScriptRoot 'runtime\node.exe'
if (!(Test-Path -LiteralPath $runtime)) {
    $runtime = (Get-Command node.exe -ErrorAction Stop).Source
}
$serverScript = Join-Path $PSScriptRoot 'server.mjs'
if ($SmokeTest) {
    & $runtime $serverScript --smoke-test
} else {
    & $runtime $serverScript
}
exit $LASTEXITCODE
