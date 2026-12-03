# VectrLab Согласование — прототип мобильного приложения (Android)

Сборка от 02.12.2026, версия 0.9.0. Телефоны и планшеты Android 8.0+, Huawei/Honor на EMUI и HarmonyOS 2–4.

## Из чего состоит

| Папка | Что это |
|---|---|
| `web/` | Интерфейс приложения (HTML/JS/CSS): список реестров, реестр, решения по строкам, «Оплатить часть», отклонение с причиной, голосовой ввод, подключение, настройки. Телефон — один экран, планшет (ширина от 900 px) — список слева, реестр справа. |
| `android/` | Android-оболочка (Kotlin): WebView с интерфейсом из `web/`, мост `VLNative`, запросы к 1С (OkHttp), ключ устройства в Android Keystore, сканер QR (ZXing, без сервисов Google), голосовой ввод (каскад офлайн → системный → клавиатура), опрос и уведомления, загрузка профиля .ovpn, точка подключения встроенного VPN. |
| `dist/index.html` | Тот же интерфейс одним файлом — открывается в браузере, есть демо-режим. |
| `mock_server.js` | Стенд: `node mock_server.js` — интерфейс и демо-сервис с тем же API, что HTTP-сервис 1С (`/hs/vlpay/v1/...`). QR-ссылка для подключения: `http://127.0.0.1:8765/issue`. |

## Сборка APK

Собирается автоматически на GitHub при каждом изменении в ветке `main` (`.github/workflows/build.yml` → `ci/build.sh`):
Android SDK и NDK, исходники OpenVPN (ics-openvpn, проверенный коммит, с подмодулями), компиляция OpenVPN/OpenSSL
под процессоры ARM, сборка приложения. Готовый APK и журнал — в ветке `builds` (`VectrLab_Soglasovanie.apk`, `build.log`, `STATUS`).

Локально (Android Studio, JDK 21): `ci/fetch_openvpn.sh`, затем открыть папку `android/` и собрать.

## VPN

Встроенный клиент — модуль main проекта ics-openvpn (OpenVPN 2, GPL v2), собирается как библиотека
(`android/openvpn-main.gradle.kts`): варианты skeleton + ovpn2, без интерфейса OpenVPN for Android; внешний API
управления VPN другими приложениями из манифеста убран. Профиль .ovpn хранится зашифрованным (Android Keystore);
туннель — только для трафика этого приложения, маршруты — из профиля. Переподключение — при запуске приложения,
после перезагрузки устройства и при опросе, если туннель упал.

**Лицензия:** с встроенным OpenVPN приложение распространяется по GPL v2 — получателям APK передается и исходный код (этот репозиторий).

## Что проверено, что нет

- Интерфейс проверен автотестами в браузере (телефон 390×844 и планшет 1280×800): подключение по ссылке из QR, список, реестр, утверждение, отклонение с причиной, оплата части с пересчетом назначения, отправка, повтор по requestId, ETag, отключение устройства (401 → экран подключения), мост с имитацией Android.
- APK собирается на GitHub (сборка 03.12.2026 — успешно, OpenVPN 2 под arm64-v8a и armeabi-v7a). Подключение VPN по реальному профилю предприятия проверяется на устройстве.
- Опрос в прототипе выполняет отдельная служба `SyncService`; по п. 6.5 ТЗ на этапе 6 он переносится в службу VPN (одно уведомление в шторке).

## Мост VLNative (интерфейс ↔ Android)

`VLNative.call('{"id","op","args"}')` → ответ `VL.onNative(id, json)`; события Android → `VL.onEvent(name, json)`.

| op | args | Ответ |
|---|---|---|
| `http` | method, path, body, etag | status, body, etag / error |
| `saveConnection` | url, device, key | ok / error (http — только адреса сети предприятия) |
| `getConnection` / `forget` | — | connected, url, device / ok |
| `scanQr` | — | text / error |
| `listen` / `listenCancel` | lang | text, offline / error |
| `pickOvpn` | — | name, server, routes, certUntil, needsKeyPassword, needsLogin |
| `vpnConnect` / `vpnState` | keyPassword, login, password | state |
| `appInfo`, `setPoll`, `requestIgnoreBattery` | … | … |

События: `vpn`, `registersChanged`, `openRegister` (нажатие на уведомление), `resume`, `profile` (.ovpn открыт из почты «Открыть с помощью»).
