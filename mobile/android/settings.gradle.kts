pluginManagement {
    repositories { gradlePluginPortal(); google(); mavenCentral() }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories { google(); mavenCentral() }
}
rootProject.name = "VectrLabSoglasovanie"
include(":app")
// Встроенный VPN: модуль main проекта ics-openvpn (OpenVPN 2, GPL v2) как библиотека.
// Исходники скачивает ../ci/fetch_openvpn.sh в android/openvpn (так же делает сборка на GitHub).
include(":openvpn")
project(":openvpn").projectDir = file("openvpn/main")
