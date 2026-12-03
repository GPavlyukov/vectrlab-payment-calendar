pluginManagement {
    repositories { google(); mavenCentral(); gradlePluginPortal() }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories { google(); mavenCentral() }
}
rootProject.name = "VectrLabSoglasovanie"
include(":app")
// Встроенный VPN: модуль main из ics-openvpn (GPL v2), подключается как git submodule:
//   git submodule add https://github.com/schwabe/ics-openvpn.git openvpn
// и раскомментировать две строки ниже (см. README.md, раздел «VPN»).
// include(":openvpn")
// project(":openvpn").projectDir = file("openvpn/main")
