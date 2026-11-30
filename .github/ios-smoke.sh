#!/usr/bin/env bash
# Installs the simulator build on an iPhone simulator, starts it and takes a screenshot.
set -euo pipefail
PKG=io.github.u73u38.tennisscoreboard
APP=ios/App/build/Build/Products/Debug-iphonesimulator/App.app
UDID=$(xcrun simctl list devices available -j | python3 -c "
import json, sys
d = json.load(sys.stdin)['devices']
print([x['udid'] for k, v in d.items() if 'iOS' in k for x in v if x['name'].startswith('iPhone')][-1])")
xcrun simctl boot "$UDID"
xcrun simctl bootstatus "$UDID" -b
xcrun simctl install "$UDID" "$APP"
xcrun simctl launch "$UDID" "$PKG"
sleep 25
xcrun simctl io "$UDID" screenshot ios-home.png
xcrun simctl spawn "$UDID" launchctl list | grep "$PKG"
