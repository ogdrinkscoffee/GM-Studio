import java.net.URI

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("com.google.devtools.ksp")
}

val resolvedVersionCode = (project.findProperty("appVersionCode") as String?)?.toIntOrNull() ?: 2
val resolvedVersionName = (project.findProperty("appVersionName") as String?)?.takeIf { it.isNotBlank() } ?: "1.1.0"
val resolvedGithubRepo = (
    (project.findProperty("githubRepo") as String?)?.takeIf { it.isNotBlank() }
        ?: System.getenv("GITHUB_REPOSITORY")?.takeIf { it.isNotBlank() }
        ?: "ogdrinkscoffee/GM-Studio"
    ).replace("\"", "")
val resolvedNativeFingerprint = (
    (project.findProperty("nativeFingerprint") as String?)?.takeIf { it.isNotBlank() }
        ?: System.getenv("NATIVE_FINGERPRINT")?.takeIf { it.isNotBlank() }
        ?: ""
    ).trim().lowercase().replace("\"", "")
val resolvedWebAppUrl = (
    (project.findProperty("webAppUrl") as String?)?.takeIf { it.isNotBlank() }
        ?: System.getenv("VITE_WEB_APP_URL")?.takeIf { it.isNotBlank() }
        ?: System.getenv("WEB_APP_URL")?.takeIf { it.isNotBlank() }
        ?: "https://ais-pre-juhglasbie3ax5ryqh7h6s-528486795455.europe-west1.run.app"
    ).trimEnd('/').replace("\"", "")
val resolvedWebAppHost = try {
    (URI(resolvedWebAppUrl).host ?: "").lowercase().replace("\"", "")
} catch (_: Exception) {
    ""
}
val devWebAppHost = (
    (project.findProperty("devWebAppHost") as String?)?.takeIf { it.isNotBlank() }
        ?: "ais-dev-juhglasbie3ax5ryqh7h6s-528486795455.europe-west1.run.app"
    ).replace("\"", "")
val preWebAppHost = (
    (project.findProperty("preWebAppHost") as String?)?.takeIf { it.isNotBlank() }
        ?: "ais-pre-juhglasbie3ax5ryqh7h6s-528486795455.europe-west1.run.app"
    ).replace("\"", "")

val releaseKeystorePath = (project.findProperty("releaseKeystorePath") as String?)?.takeIf { it.isNotBlank() }
    ?: System.getenv("ANDROID_KEYSTORE_PATH")?.takeIf { it.isNotBlank() }
val releaseKeystorePassword = (project.findProperty("releaseKeystorePassword") as String?)?.takeIf { it.isNotBlank() }
    ?: System.getenv("ANDROID_KEYSTORE_PASSWORD")?.takeIf { it.isNotBlank() }
val releaseKeyAlias = (project.findProperty("releaseKeyAlias") as String?)?.takeIf { it.isNotBlank() }
    ?: System.getenv("ANDROID_KEY_ALIAS")?.takeIf { it.isNotBlank() }
val releaseKeyPassword = (project.findProperty("releaseKeyPassword") as String?)?.takeIf { it.isNotBlank() }
    ?: System.getenv("ANDROID_KEY_PASSWORD")?.takeIf { it.isNotBlank() }
    ?: releaseKeystorePassword
val requireReleaseSigning = (project.findProperty("requireReleaseSigning") as String?)?.toBoolean() ?: false
val hasReleaseSigning = listOf(
    releaseKeystorePath,
    releaseKeystorePassword,
    releaseKeyAlias,
    releaseKeyPassword
).all { !it.isNullOrBlank() }

if (requireReleaseSigning) {
    if (!hasReleaseSigning) {
        throw GradleException(
            "Missing release keystore configuration (ANDROID_KEYSTORE_PATH / ANDROID_KEYSTORE_PASSWORD / ANDROID_KEY_ALIAS). " +
                "Refusing to build an unsigned or debug-signed release APK."
        )
    }
    if (!file(releaseKeystorePath!!).isFile) {
        throw GradleException(
            "Release keystore file not found at '$releaseKeystorePath'. Refusing to build an unsigned or debug-signed release APK."
        )
    }
}

android {
    namespace = "com.grandmasterstudio.app"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.grandmasterstudio.app"
        minSdk = 26
        targetSdk = 36
        versionCode = resolvedVersionCode
        versionName = resolvedVersionName

        buildConfigField(
            "String",
            "UPDATE_MANIFEST_URL",
            "\"https://github.com/$resolvedGithubRepo/releases/latest/download/apk-version.json\""
        )
        buildConfigField(
            "String",
            "GITHUB_RELEASES_API_URL",
            "\"https://api.github.com/repos/$resolvedGithubRepo/releases/latest\""
        )
        buildConfigField(
            "String",
            "GITHUB_RELEASES_LIST_API_URL",
            "\"https://api.github.com/repos/$resolvedGithubRepo/releases?per_page=1\""
        )
        buildConfigField(
            "String",
            "WEB_UPDATE_MANIFEST_URL",
            "\"$resolvedWebAppUrl/api/apk/version\""
        )
        buildConfigField(
            "String",
            "WEB_APP_HOST",
            "\"$resolvedWebAppHost\""
        )
        buildConfigField(
            "String",
            "DEV_WEB_APP_HOST",
            "\"$devWebAppHost\""
        )
        buildConfigField(
            "String",
            "PRE_WEB_APP_HOST",
            "\"$preWebAppHost\""
        )
        buildConfigField(
            "String",
            "NATIVE_FINGERPRINT",
            "\"$resolvedNativeFingerprint\""
        )
    }

    buildFeatures {
        buildConfig = true
    }

    signingConfigs {
        if (hasReleaseSigning) {
            create("release") {
                storeFile = file(releaseKeystorePath!!)
                storePassword = releaseKeystorePassword
                keyAlias = releaseKeyAlias
                keyPassword = releaseKeyPassword
                enableV2Signing = true
                enableV3Signing = true
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            if (hasReleaseSigning) {
                signingConfig = signingConfigs.getByName("release")
            }
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    splits {
        abi {
            isEnable = true
            reset()
            include("arm64-v8a")
            isUniversalApk = false
        }
    }

    packaging {
        jniLibs {
            // Uncompressed native libraries enable 16KB page-size alignment on Android 15+.
            useLegacyPackaging = false
        }
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }

    androidResources {
        noCompress += listOf("bin", "sqlite")
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("androidx.browser:browser:1.8.0")

    // Room local database & EncryptedSharedPreferences session storage
    val roomVersion = "2.6.1"
    implementation("androidx.room:room-runtime:$roomVersion")
    implementation("androidx.room:room-ktx:$roomVersion")
    ksp("androidx.room:room-compiler:$roomVersion")
    implementation("androidx.security:security-crypto:1.1.0-alpha06")

    // Streaming Zstd decompression for full Lichess puzzle DB DLC (.sqlite.zst)
    implementation("com.github.luben:zstd-jni:1.5.6-9@aar")
}
