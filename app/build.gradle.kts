plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.meharfinance.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.meharfinance.app"
        minSdk = 26
        targetSdk = 34
        versionCode = 54
        versionName = "2.9.38"
    }

    // The web app in /public is the single source: the website and the APK always match.
    sourceSets {
        getByName("main") { assets.srcDir("../public") }
    }

    // A fixed key, so every new APK installs over the previous one without uninstalling.
    signingConfigs {
        getByName("debug") {
            storeFile = file("mehar-debug.keystore")
            storePassword = "android"
            keyAlias = "androiddebugkey"
            keyPassword = "android"
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    // Reads text from a bill photo on the phone (the model comes through Google Play services).
    implementation("com.google.android.gms:play-services-mlkit-text-recognition:19.0.1")
}
