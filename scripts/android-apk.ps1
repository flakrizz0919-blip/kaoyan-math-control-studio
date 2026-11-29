param(
    [string]$Serial,
    [string]$AdbPath
)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$localJdk = Get-ChildItem (Join-Path $projectRoot '.android-jdk') -Directory -ErrorAction SilentlyContinue |
    Where-Object { Test-Path (Join-Path $_.FullName 'bin\javac.exe') } | Select-Object -First 1
$studioJdk = Join-Path $env:ProgramFiles 'Android\Android Studio\jbr'
if ($localJdk) { $env:JAVA_HOME = $localJdk.FullName }
elseif (!$env:JAVA_HOME -and (Test-Path (Join-Path $studioJdk 'bin\javac.exe'))) { $env:JAVA_HOME = $studioJdk }
if ($env:JAVA_TOOL_OPTIONS -notmatch 'java\.net\.useSystemProxies=') {
    $env:JAVA_TOOL_OPTIONS = ("$env:JAVA_TOOL_OPTIONS -Djava.net.useSystemProxies=true").Trim()
}
Push-Location (Join-Path $projectRoot 'android')
try {
    & .\gradlew.bat assembleDebug --no-daemon
    $gradleExit = $LASTEXITCODE
} finally {
    try {
        & .\gradlew.bat --stop
        if ($LASTEXITCODE -ne 0 -and $gradleExit -eq 0) { $gradleExit = $LASTEXITCODE }
    } finally { Pop-Location }
}
if ($gradleExit -ne 0) { exit $gradleExit }
if ($Serial) {
    if (!$AdbPath) {
        $adbCommand = Get-Command adb.exe -ErrorAction SilentlyContinue
        if ($adbCommand) { $AdbPath = $adbCommand.Source }
        elseif ($env:ANDROID_HOME) { $AdbPath = Join-Path $env:ANDROID_HOME 'platform-tools\adb.exe' }
        elseif ($env:ANDROID_SDK_ROOT) { $AdbPath = Join-Path $env:ANDROID_SDK_ROOT 'platform-tools\adb.exe' }
        else { $AdbPath = Join-Path $env:LOCALAPPDATA 'Android\Sdk\platform-tools\adb.exe' }
    }
    $apk = Join-Path $projectRoot 'android\app\build\outputs\apk\debug\app-debug.apk'
    & $AdbPath -s $Serial install -r --user 0 $apk
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    $packageState = & $AdbPath -s $Serial shell dumpsys package com.kaoyan.mathcontrol
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    $owner = $packageState -match '^\s*User 0:.*\binstalled=true\b'
    $otherInstalls = $packageState -match '^\s*User (?!0:)\d+:.*\binstalled=true\b'
    $dualApp = $packageState -match '^\s*User 95:.*\binstalled=false\b'
    $users = & $AdbPath -s $Serial shell pm list users
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    if (!$owner -or $otherInstalls -or (($users -match 'UserInfo\{95:') -and !$dualApp)) {
        throw 'Expected the app to be installed only for Android User 0.'
    }
    Write-Host 'User 0: installed=true'
    if ($dualApp) { Write-Host 'User 95: installed=false' }
}
exit $gradleExit
