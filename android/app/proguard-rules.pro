# Keep the JavaScript bridge methods when minification is enabled for release builds.
-keepclassmembers class com.opensky.vr.MainActivity$Bridge {
    @android.webkit.JavascriptInterface <methods>;
}
