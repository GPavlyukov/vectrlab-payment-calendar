#!/usr/bin/env bash
# Полная сборка APK на сервере GitHub: SDK/NDK, исходники OpenVPN, Gradle. Журнал — build.log.
set -euo pipefail
exec > >(tee build.log) 2>&1
set -x
SDKM=""
for c in "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" "$ANDROID_SDK_ROOT/cmdline-tools/latest/bin/sdkmanager" "$(command -v sdkmanager || true)"; do
  if [ -n "$c" ] && [ -x "$c" ]; then SDKM="$c"; break; fi
done
echo "sdkmanager: $SDKM"
yes | "$SDKM" --licenses > /dev/null || true
"$SDKM" --list_installed | grep -E "ndk|platforms;|cmake" || true
"$SDKM" --install "ndk;30.0.14904198" || "$SDKM" --list | grep -E "^ +ndk;" | tail -5
"$SDKM" --install "platforms;android-37" || "$SDKM" --list | grep -E "^ +platforms;" | tail -5
sudo apt-get update -qq && sudo apt-get install -y -qq swig
ci/fetch_openvpn.sh
cd android
gradle --no-daemon --stacktrace :app:assembleDebug
