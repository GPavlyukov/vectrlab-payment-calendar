import org.gradle.api.file.DirectoryProperty
import org.gradle.api.tasks.OutputDirectory
import org.gradle.api.tasks.TaskProvider

/*
 * Сборка модуля main проекта ics-openvpn (Arne Schwabe, GPL v2) как библиотеки для VectrLab Согласование.
 * Заменяет main/build.gradle.kts при скачивании (ci/fetch_openvpn.sh). Оставлены только варианты
 * skeleton (без интерфейса OpenVPN for Android) и ovpn2 (OpenVPN 2); нативная часть и генерация SWIG — как в оригинале.
 */
plugins {
    id("com.android.library")
}

android {
    namespace = "de.blinkt.openvpn"
    compileSdk = 37
    ndkVersion = "30.0.14904198"
    buildFeatures {
        aidl = true
        buildConfig = true
    }
    defaultConfig {
        minSdk = 23
        externalNativeBuild { cmake { } }
        // Телефоны и планшеты — процессоры ARM; x86 (эмуляторы, редкие планшеты) не собираем — вдвое быстрее
        ndk { abiFilters += listOf("armeabi-v7a", "arm64-v8a") }
    }
    externalNativeBuild {
        cmake { path = File("${projectDir}/src/main/cpp/CMakeLists.txt") }
    }
    sourceSets {
        getByName("main") { assets.directories.add("build/ovpnassets") }
    }
    flavorDimensions += listOf("implementation", "ovpnimpl")
    productFlavors {
        create("skeleton") { dimension = "implementation" }
        create("ovpn2") {
            dimension = "ovpnimpl"
            buildConfigField("boolean", "openvpn3", "false")
        }
    }
    compileOptions {
        targetCompatibility = JavaVersion.VERSION_17
        sourceCompatibility = JavaVersion.VERSION_17
    }
    lint { abortOnError = false }
}

abstract class GenerateSwigTask : Exec() {
    @get:OutputDirectory
    abstract val outputDir: DirectoryProperty
}

fun registerGenSwigTask(variantName: String, variantDirName: String): TaskProvider<GenerateSwigTask> {
    val baseDir = layout.buildDirectory.dir("generated/source/ovpn3swig/${variantDirName}")
    return tasks.register<GenerateSwigTask>("generateOpenVPN3Swig${variantName}") {
        val genDir = baseDir.get().asFile.resolve("net/openvpn/ovpn3")
        outputDir.set(baseDir)
        doFirst { mkdir(genDir) }
        commandLine(listOf("swig", "-outdir", genDir.absolutePath, "-outcurrentdir", "-c++", "-java",
            "-package", "net.openvpn.ovpn3", "-Isrc/main/cpp/openvpn3/client", "-Isrc/main/cpp/openvpn3/",
            "-DOPENVPN_PLATFORM_ANDROID", "-o", "${genDir}/ovpncli_wrap.cxx", "-oh", "${genDir}/ovpncli_wrap.h",
            "src/main/cpp/openvpn3/client/ovpncli.i"))
        inputs.files("src/main/cpp/openvpn3/client/ovpncli.i")
    }
}

androidComponents {
    onVariants(selector().all()) { variant ->
        val execTask = registerGenSwigTask(variant.name, variant.name.replace("-", "/"))
        variant.sources.java?.addGeneratedSourceDirectory(execTask, GenerateSwigTask::outputDir)
    }
}

dependencies {
    implementation("androidx.annotation:annotation:1.10.0")
    implementation("androidx.core:core:1.19.0")
}
