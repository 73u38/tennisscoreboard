#!/usr/bin/env bash
# Installs the debug APK on the running emulator, starts it and drives the app (android-check.mjs).
set -uo pipefail
PKG=io.github.u73u38.tennisscoreboard
fail() { echo "::error::$1 $(tail -c 1200 "${2:-/dev/null}" | tr '\n' ' ')"; exit 1; }
adb install -r android/app/build/outputs/apk/debug/app-debug.apk || fail "APK install failed"
adb shell am start -W -n "$PKG/.MainActivity" || fail "activity did not start"
sleep 25
PID=$(adb shell pidof "$PKG" | tr -d '\r')
[ -n "$PID" ] || { adb logcat -d -b crash > crash.log; fail "the app is not running:" crash.log; }
adb forward tcp:9222 "localabstract:webview_devtools_remote_$PID"
node .github/android-check.mjs > check.log 2>&1
CODE=$?
cat check.log
adb exec-out screencap -p > android-home.png
[ $CODE -eq 0 ] || fail "app check failed:" check.log
