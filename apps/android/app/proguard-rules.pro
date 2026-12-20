-keepclassmembers class com.grandmasterstudio.app.MainActivity$AndroidBridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes JavascriptInterface
-keep class androidx.core.content.FileProvider { *; }

# Compile-only annotations referenced by Tink (transitive dependency of androidx.security:security-crypto)
-dontwarn com.google.errorprone.annotations.**
-dontwarn javax.annotation.**

