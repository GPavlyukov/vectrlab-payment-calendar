plugins {
    id("com.android.application")
}

android {
    namespace = "ru.vectrlab.soglasovanie"
    compileSdk = 37
    defaultConfig {
        applicationId = "ru.vectrlab.soglasovanie"
        minSdk = 26          // Android 8.0: EMUI 8+, HarmonyOS 2–4 запускают APK
        targetSdk = 35
        versionCode = 11
        versionName = "0.9.10"
        // Встроенный OpenVPN: интерфейс OpenVPN for Android не нужен (skeleton), движок OpenVPN 2 (ovpn2)
        missingDimensionStrategy("implementation", "skeleton")
        missingDimensionStrategy("ovpnimpl", "ovpn2")
        ndk { abiFilters += listOf("armeabi-v7a", "arm64-v8a") }
    }
    buildTypes {
        release { optimization { enable = false } }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    buildFeatures { buildConfig = true }
    packaging { jniLibs { useLegacyPackaging = true } }
    lint { abortOnError = false }
    // Интерфейс приложения — папка ../../web (та же, что в демо): копируется в assets/web при сборке
    sourceSets["main"].assets.directories.add(layout.buildDirectory.dir("generated/webassets").get().asFile.path)
}

val copyWeb by tasks.registering(Copy::class) {
    from("../../web") { include("index.html", "app.js", "app.css") }
    into(layout.buildDirectory.dir("generated/webassets/web"))
}
tasks.named("preBuild") { dependsOn(copyWeb) }

dependencies {
    implementation(project(":openvpn"))                               // встроенный VPN (ics-openvpn, GPL v2)
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("com.journeyapps:zxing-android-embedded:4.3.0")   // сканер QR без сервисов Google (Apache 2.0)
}
