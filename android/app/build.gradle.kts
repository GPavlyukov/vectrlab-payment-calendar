plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "ru.vectrlab.soglasovanie"
    compileSdk = 35
    defaultConfig {
        applicationId = "ru.vectrlab.soglasovanie"
        minSdk = 26          // Android 8.0: EMUI 8+, HarmonyOS 2–4 запускают APK
        targetSdk = 35
        versionCode = 1
        versionName = "0.9.0"
    }
    buildTypes {
        release { isMinifyEnabled = false }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    buildFeatures { buildConfig = true }
    // Интерфейс приложения — папка ../../web (та же, что в демо): копируется в assets/web при сборке
    sourceSets["main"].assets.srcDir(layout.buildDirectory.dir("generated/webassets"))
}

val copyWeb by tasks.registering(Copy::class) {
    from("../../web") { include("index.html", "app.js", "app.css") }
    into(layout.buildDirectory.dir("generated/webassets/web"))
}
tasks.named("preBuild") { dependsOn(copyWeb) }

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("androidx.work:work-runtime-ktx:2.9.1")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("com.journeyapps:zxing-android-embedded:4.3.0")   // сканер QR без сервисов Google (Apache 2.0)
    // implementation(project(":openvpn"))                           // встроенный VPN (см. settings.gradle.kts)
}
