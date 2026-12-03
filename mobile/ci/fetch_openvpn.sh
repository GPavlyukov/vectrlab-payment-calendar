#!/usr/bin/env bash
# Скачивает ics-openvpn (проверенный коммит) с подмодулями в android/openvpn и подключает его как библиотеку.
set -euo pipefail
COMMIT=8e15005fe6360b4204a329adfda9c84009b13908   # ics-openvpn 0.7.69, 29.11.2026
DIR="$(cd "$(dirname "$0")/.." && pwd)/android/openvpn"
if [ ! -d "$DIR/.git" ]; then
  git init -q "$DIR"
  git -C "$DIR" remote add origin https://github.com/schwabe/ics-openvpn.git
fi
git -C "$DIR" fetch -q --depth 1 origin "$COMMIT"
git -C "$DIR" checkout -q -f FETCH_HEAD
git -C "$DIR" submodule update --init --depth 1 --jobs 4
cp "$(dirname "$0")/../android/openvpn-main.gradle.kts" "$DIR/main/build.gradle.kts"
echo "ics-openvpn $COMMIT готов: $DIR"

# Уведомления OpenVPN не должны давать «1» на значке приложения: каналы без значка и с новыми идентификаторами
# (у уже созданного канала настройку значка изменить нельзя). Старые каналы удаляет App.
APP_JAVA="$DIR/main/src/main/java/de/blinkt/openvpn/core/ICSOpenVPNApplication.java"
SVC_JAVA="$DIR/main/src/main/java/de/blinkt/openvpn/core/OpenVPNService.java"
sed -i 's/^\(\s*\)mNotificationManager.createNotificationChannel(mChannel);/\1mChannel.setShowBadge(false);\n\1mNotificationManager.createNotificationChannel(mChannel);/' "$APP_JAVA"
sed -i 's/"openvpn_bg"/"vl_openvpn_bg"/; s/"openvpn_newstat"/"vl_openvpn_newstat"/; s/"openvpn_userreq"/"vl_openvpn_userreq"/' "$SVC_JAVA"
grep -c "setShowBadge(false)" "$APP_JAVA"
grep -n '"vl_openvpn_' "$SVC_JAVA"
