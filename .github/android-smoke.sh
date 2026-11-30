#!/usr/bin/env bash
# Installs the debug APK on the running emulator, starts it and fails if the process is gone or the page did not load.
set -euo pipefail
PKG=io.github.u73u38.tennisscoreboard
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb logcat -c
adb shell am start -W -n "$PKG/.MainActivity"
sleep 25
adb exec-out screencap -p > android-home.png
adb shell pidof "$PKG"
adb logcat -d > logcat.txt
if grep -E "FATAL EXCEPTION|Uncaught|Unable to load" logcat.txt; then exit 1; fi
adb shell uiautomator dump /sdcard/ui.xml
adb shell cat /sdcard/ui.xml | grep -q "Match control"
