package com.opensky.vr;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Typeface;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Open Sky VR — native Android shell around the bundled Vue / Three.js planetarium.
 *
 * WebView loads the built web app from https://appassets.androidplatform.net (served from APK assets),
 * which gives a secure origin for geolocation and localStorage. Native code adds:
 *   • fused rotation-vector quaternion streaming → window.__openSkyNativeOrientation(...)
 *   • same-origin proxies for JPL Horizons and CelesTrak (with in-memory TTL cache)
 *   • immersive edge-to-edge mode, forced landscape + keep-screen-on while VR is active
 *   • viewer buttons ("volume down", "enter", gamepad A) mapped to the WebVR gaze trigger
 *   • Back button → closes overlays / exits VR / finishes, and a short haptic tick on selection
 *   • camera permission bridge so the web app's AR passthrough can use navigator.mediaDevices.getUserMedia
 */
public class MainActivity extends Activity implements SensorEventListener {

    private static final String APP_HOST = "appassets.androidplatform.net";
    private static final String START_URL = "https://" + APP_HOST + "/index.html";
    private static final int REQ_LOCATION = 4201;
    private static final int REQ_CAMERA = 4202;
    private static final long ORIENTATION_MIN_INTERVAL_NS = 12_000_000L;
    private static final long CELESTRAK_TTL_MS = 30L * 60L * 1000L;
    private static final long HORIZONS_CACHE_TTL_MS = 5L * 60L * 1000L;

    private FrameLayout root;
    private WebView webView;
    private View loadingView;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    private SensorManager sensorManager;
    private Sensor rotationSensor;
    private boolean sensorsRegistered = false;
    private boolean sensorsAvailable = false;
    private long lastOrientationSentNs = 0L;
    private volatile boolean pageReady = false;
    private volatile boolean vrActive = false;

    private GeolocationPermissions.Callback pendingGeoCallback;
    private String pendingGeoOrigin;
    private PermissionRequest pendingPermissionRequest;

    private final Map<String, CacheEntry> celestrakCache = new ConcurrentHashMap<>();
    private final Map<String, CacheEntry> horizonsCache = new ConcurrentHashMap<>();

    private static final class CacheEntry {
        final long at;
        final byte[] body;

        CacheEntry(long at, byte[] body) {
            this.at = at;
            this.body = body;
        }
    }

    // ---------------------------------------------------------------------
    // Lifecycle
    // ---------------------------------------------------------------------

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Window window = getWindow();
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = window.getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            window.setAttributes(lp);
        }

        root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        root.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        webView = new WebView(this);
        configureWebView();
        root.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        loadingView = buildLoadingView();
        root.addView(loadingView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        setContentView(root);

        sensorManager = (SensorManager) getSystemService(Context.SENSOR_SERVICE);
        if (sensorManager != null) {
            rotationSensor = sensorManager.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR);
            if (rotationSensor == null) {
                rotationSensor = sensorManager.getDefaultSensor(Sensor.TYPE_GAME_ROTATION_VECTOR);
            }
            sensorsAvailable = rotationSensor != null;
        }

        boolean debuggable = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        if (debuggable) {
            WebView.setWebContentsDebuggingEnabled(true);
        }

        webView.loadUrl(START_URL);
        applySystemBars();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
            webView.resumeTimers();
        }
        registerSensors();
        applySystemBars();
    }

    @Override
    protected void onPause() {
        unregisterSensors();
        if (webView != null) {
            webView.onPause();
            webView.pauseTimers();
        }
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        unregisterSensors();
        if (pendingPermissionRequest != null) {
            try {
                pendingPermissionRequest.deny();
            } catch (RuntimeException ignored) {
                // WebView may already be gone.
            }
            pendingPermissionRequest = null;
        }
        if (webView != null) {
            webView.removeJavascriptInterface("OpenSkyAndroid");
            webView.stopLoading();
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            applySystemBars();
        }
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        applySystemBars();
        mainHandler.postDelayed(() -> {
            applySystemBars();
            if (webView != null) {
                webView.evaluateJavascript("window.dispatchEvent(new Event('resize'));", null);
            }
        }, 160);
    }

    // ---------------------------------------------------------------------
    // WebView setup + loading screen
    // ---------------------------------------------------------------------

    private void configureWebView() {
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setGeolocationEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setTextZoom(100);

        webView.setBackgroundColor(Color.BLACK);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);
        webView.setWebViewClient(new LocalAssetClient());
        webView.setWebChromeClient(new OpenSkyChromeClient());
        webView.addJavascriptInterface(new Bridge(), "OpenSkyAndroid");
    }

    private View buildLoadingView() {
        FrameLayout overlay = new FrameLayout(this);
        overlay.setBackgroundColor(0xFF03050C);

        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER_HORIZONTAL);

        TextView title = new TextView(this);
        title.setText(R.string.app_name);
        title.setTextColor(0xFFF7F2E6);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 19);
        title.setLetterSpacing(0.24f);
        title.setTypeface(Typeface.create("sans-serif", Typeface.BOLD));
        title.setGravity(Gravity.CENTER);
        box.addView(title);

        TextView vr = new TextView(this);
        vr.setText("The universe, exactly where you point.");
        vr.setTextColor(0xFFF6C177);
        vr.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22);
        vr.setTypeface(Typeface.create("serif", Typeface.ITALIC));
        vr.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams vrLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        vrLp.topMargin = dp(10);
        box.addView(vr, vrLp);

        TextView sub = new TextView(this);
        sub.setText("O P E N I N G   T H E   S K Y");
        sub.setTextColor(0xFF7C89A3);
        sub.setTextSize(TypedValue.COMPLEX_UNIT_SP, 9);
        sub.setLetterSpacing(0.22f);
        sub.setTypeface(Typeface.MONOSPACE);
        sub.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams subLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        subLp.topMargin = dp(26);
        box.addView(sub, subLp);

        overlay.addView(box, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER));
        return overlay;
    }

    private void hideLoading() {
        if (loadingView == null) {
            return;
        }
        final View v = loadingView;
        loadingView = null;
        v.animate()
                .alpha(0f)
                .setDuration(320)
                .withEndAction(() -> {
                    if (root != null) {
                        root.removeView(v);
                    }
                })
                .start();
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP, value, getResources().getDisplayMetrics()));
    }

    // ---------------------------------------------------------------------
    // Immersive fullscreen
    // ---------------------------------------------------------------------

    @SuppressWarnings("deprecation")
    private void applySystemBars() {
        Window window = getWindow();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(false);
            WindowInsetsController controller = window.getInsetsController();
            if (controller != null) {
                controller.setSystemBarsBehavior(
                        WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                controller.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
            }
        } else {
            int flags = View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY;
            window.getDecorView().setSystemUiVisibility(flags);
        }
        window.setStatusBarColor(Color.TRANSPARENT);
        window.setNavigationBarColor(Color.TRANSPARENT);
    }

    // ---------------------------------------------------------------------
    // Sensors → JS bridge
    // ---------------------------------------------------------------------

    private void registerSensors() {
        if (sensorsRegistered || sensorManager == null || rotationSensor == null) {
            return;
        }
        sensorsRegistered = sensorManager.registerListener(
                this, rotationSensor, SensorManager.SENSOR_DELAY_GAME);
    }

    private void unregisterSensors() {
        if (sensorsRegistered && sensorManager != null) {
            sensorManager.unregisterListener(this);
        }
        sensorsRegistered = false;
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        if (event.sensor.getType() != Sensor.TYPE_ROTATION_VECTOR
                && event.sensor.getType() != Sensor.TYPE_GAME_ROTATION_VECTOR) {
            return;
        }
        if (!pageReady || webView == null || !sensorsAvailable) {
            return;
        }
        long now = System.nanoTime();
        if (now - lastOrientationSentNs < ORIENTATION_MIN_INTERVAL_NS) {
            return;
        }
        lastOrientationSentNs = now;

        float[] q = new float[4];
        try {
            SensorManager.getQuaternionFromVector(q, event.values);
        } catch (RuntimeException e) {
            return;
        }
        // Android returns [w, x, y, z]. The web app converts Android ENU world → its sky frame.
        final float x = q[1];
        final float y = q[2];
        final float z = q[3];
        final float w = q[0];
        if (Float.isNaN(x) || Float.isNaN(y) || Float.isNaN(z) || Float.isNaN(w)) {
            return;
        }
        final String js = "window.__openSkyNativeOrientation&&window.__openSkyNativeOrientation("
                + x + "," + y + "," + z + "," + w + ")";
        webView.post(() -> {
            WebView view = webView;
            if (view != null) {
                view.evaluateJavascript(js, null);
            }
        });
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {
        // Rotation-vector accuracy changes need no UI; smoothing in the web app handles jitter.
    }

    // ---------------------------------------------------------------------
    // VR state + hardware keys
    // ---------------------------------------------------------------------

    private void setVRInternal(boolean active) {
        if (vrActive == active) {
            applySystemBars();
            return;
        }
        vrActive = active;
        if (active) {
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        } else {
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
        }
        applySystemBars();
        mainHandler.postDelayed(this::applySystemBars, 320);
    }

    private void triggerVrAction() {
        if (webView != null) {
            webView.evaluateJavascript(
                    "window.__openSkyVRTrigger&&window.__openSkyVRTrigger();", null);
        }
    }

    private void vibrateShort() {
        try {
            Vibrator vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            if (vibrator != null && vibrator.hasVibrator()) {
                vibrator.vibrate(VibrationEffect.createOneShot(16, 140));
            }
        } catch (RuntimeException ignored) {
            // Haptic feedback is a nicety, never fatal.
        }
    }

    @Override
    public void onBackPressed() {
        if (vrActive) {
            if (webView != null) {
                webView.evaluateJavascript(
                        "(function(){if(window.__openSkyExitVR){window.__openSkyExitVR();return true;}return false;})()",
                        value -> {
                            if (!isJsTrue(value)) {
                                setVRInternal(false);
                            }
                        });
            } else {
                setVRInternal(false);
            }
            return;
        }
        if (webView != null) {
            webView.evaluateJavascript(
                    "(function(){if(window.__openSkyHandleBack)return !!window.__openSkyHandleBack();return false;})()",
                    value -> {
                        if (!isJsTrue(value)) {
                            finish();
                        }
                    });
            return;
        }
        super.onBackPressed();
    }

    private static boolean isJsTrue(String value) {
        return "true".equals(value) || "\"true\"".equals(value);
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (vrActive) {
            // Physical viewer buttons: volume-down is the classic Cardboard trigger; also accept enter/A.
            if (keyCode == KeyEvent.KEYCODE_VOLUME_DOWN
                    || keyCode == KeyEvent.KEYCODE_DPAD_CENTER
                    || keyCode == KeyEvent.KEYCODE_ENTER
                    || keyCode == KeyEvent.KEYCODE_BUTTON_A) {
                triggerVrAction();
                return true;
            }
        }
        return super.onKeyDown(keyCode, event);
    }

    // ---------------------------------------------------------------------
    // JS bridge object (window.OpenSkyAndroid)
    // ---------------------------------------------------------------------

    private final class Bridge {
        @JavascriptInterface
        public void setVR(final boolean active) {
            runOnUiThread(() -> setVRInternal(active));
        }

        @JavascriptInterface
        public void haptic() {
            runOnUiThread(MainActivity.this::vibrateShort);
        }

        @JavascriptInterface
        public void setImmersive(final boolean enabled) {
            runOnUiThread(MainActivity.this::applySystemBars);
        }

        @JavascriptInterface
        public boolean isVRActive() {
            return vrActive;
        }

        @JavascriptInterface
        public String getDeviceInfo() {
            return "{\"platform\":\"android\",\"vr\":true,\"ar\":true,\"model\":\""
                    + escapeJson(Build.MANUFACTURER + " " + Build.MODEL) + "\"}";
        }
    }

    private static String escapeJson(String text) {
        return text.replace("\\", "\\\\").replace("\"", "\\\"");
    }

    // ---------------------------------------------------------------------
    // Geolocation permission bridge for WebView
    // ---------------------------------------------------------------------

    private boolean hasLocationPermission() {
        boolean fine = checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;
        boolean coarse = checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;
        return fine || coarse;
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_CAMERA) {
            PermissionRequest request = pendingPermissionRequest;
            pendingPermissionRequest = null;
            if (request == null) {
                return;
            }
            boolean granted = grantResults.length > 0
                    && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            if (granted) {
                grantVideoCapture(request);
            } else {
                request.deny();
            }
            return;
        }
        if (requestCode != REQ_LOCATION) {
            return;
        }
        boolean granted = false;
        for (int result : grantResults) {
            if (result == PackageManager.PERMISSION_GRANTED) {
                granted = true;
            }
        }
        GeolocationPermissions.Callback callback = pendingGeoCallback;
        String origin = pendingGeoOrigin;
        pendingGeoCallback = null;
        pendingGeoOrigin = null;
        if (callback != null) {
            callback.invoke(origin, granted, false);
        }
    }

    private static boolean requestsVideoCapture(PermissionRequest request) {
        String[] resources = request.getResources();
        if (resources == null) {
            return false;
        }
        for (String resource : resources) {
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) {
                return true;
            }
        }
        return false;
    }

    private static void grantVideoCapture(PermissionRequest request) {
        try {
            request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        } catch (RuntimeException ignored) {
            // The WebView may have cancelled the request while the permission dialog was open.
        }
    }

    private final class OpenSkyChromeClient extends WebChromeClient {
        @Override
        public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
            if (hasLocationPermission()) {
                callback.invoke(origin, true, false);
                return;
            }
            if (pendingGeoCallback != null) {
                pendingGeoCallback.invoke(pendingGeoOrigin, false, false);
            }
            pendingGeoCallback = callback;
            pendingGeoOrigin = origin;
            requestPermissions(new String[]{
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION
            }, REQ_LOCATION);
        }

        @Override
        public void onGeolocationPermissionsHidePrompt() {
            pendingGeoCallback = null;
            pendingGeoOrigin = null;
        }

        @Override
        public void onPermissionRequest(PermissionRequest request) {
            Uri origin = request.getOrigin();
            boolean trustedOrigin = origin != null && APP_HOST.equals(origin.getHost());
            if (!trustedOrigin || !requestsVideoCapture(request)) {
                // Only the bundled app origin may use the rear camera for AR passthrough; no microphone.
                request.deny();
                return;
            }
            if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                grantVideoCapture(request);
                return;
            }
            if (pendingPermissionRequest != null) {
                try {
                    pendingPermissionRequest.deny();
                } catch (RuntimeException ignored) {
                    // Replaced by the newer request.
                }
            }
            pendingPermissionRequest = request;
            requestPermissions(new String[]{Manifest.permission.CAMERA}, REQ_CAMERA);
        }

        @Override
        public void onPermissionRequestCanceled(PermissionRequest request) {
            if (pendingPermissionRequest == request) {
                pendingPermissionRequest = null;
            }
        }
    }

    // ---------------------------------------------------------------------
    // Asset hosting + network proxies
    // ---------------------------------------------------------------------

    private final class LocalAssetClient extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (uri == null || !APP_HOST.equals(uri.getHost())) {
                return null;
            }
            String path = uri.getPath();
            if (path == null || path.isEmpty()) {
                path = "/";
            }
            String query = uri.getEncodedQuery();
            if (path.equals("/api/horizons") || path.startsWith("/api/horizons/")) {
                return proxyHorizons(query);
            }
            if (path.equals("/api/celestrak") || path.startsWith("/api/celestrak/")) {
                return proxyCelestrak(query);
            }
            return serveAsset(path);
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return handleNavigation(request.getUrl());
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, String url) {
            return handleNavigation(Uri.parse(url));
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            pageReady = true;
            hideLoading();
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request.isForMainFrame() && !pageReady) {
                hideLoading();
            }
        }
    }

    private boolean handleNavigation(Uri uri) {
        if (uri == null) {
            return false;
        }
        String scheme = uri.getScheme();
        if (APP_HOST.equals(uri.getHost()) || "about".equals(scheme) || "data".equals(scheme)
                || "blob".equals(scheme) || "javascript".equals(scheme)) {
            return false;
        }
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (RuntimeException ignored) {
            // No browser installed — keep the current sky.
        }
        return true;
    }

    private WebResourceResponse serveAsset(String path) {
        String clean = path;
        if (clean.contains("..")) {
            return simpleResponse(404, "Not Found", "text/plain",
                    "Not found".getBytes(StandardCharsets.UTF_8));
        }
        if (clean.equals("/") || clean.isEmpty()) {
            clean = "/index.html";
        }
        String assetPath = "www" + (clean.startsWith("/") ? clean : "/" + clean);
        try {
            InputStream stream = getAssets().open(assetPath);
            String mime = guessMime(assetPath);
            String encoding = isTextMime(mime) ? "utf-8" : null;
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "no-cache");
            return new WebResourceResponse(mime, encoding, 200, "OK", headers, stream);
        } catch (IOException e) {
            if (!clean.contains(".")) {
                // Extensionless paths fall back to the single-page app shell.
                try {
                    InputStream stream = getAssets().open("www/index.html");
                    Map<String, String> headers = new HashMap<>();
                    headers.put("Cache-Control", "no-cache");
                    return new WebResourceResponse("text/html", "utf-8", 200, "OK", headers, stream);
                } catch (IOException ignored) {
                    // fall through to 404
                }
            }
            return simpleResponse(404, "Not Found", "text/plain",
                    "Not found".getBytes(StandardCharsets.UTF_8));
        }
    }

    private static boolean isTextMime(String mime) {
        return mime.startsWith("text/") || mime.equals("application/javascript")
                || mime.equals("application/json") || mime.equals("image/svg+xml");
    }

    private static String guessMime(String path) {
        String lower = path.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".html") || lower.endsWith(".htm")) return "text/html";
        if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "application/javascript";
        if (lower.endsWith(".css")) return "text/css";
        if (lower.endsWith(".json") || lower.endsWith(".map")) return "application/json";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".ico")) return "image/x-icon";
        if (lower.endsWith(".woff2")) return "font/woff2";
        if (lower.endsWith(".woff")) return "font/woff";
        if (lower.endsWith(".ttf")) return "font/ttf";
        if (lower.endsWith(".txt")) return "text/plain";
        return "application/octet-stream";
    }

    private static WebResourceResponse simpleResponse(int status, String reason, String mime, byte[] body) {
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-store");
        return new WebResourceResponse(mime, "utf-8", status, reason, headers, new ByteArrayInputStream(body));
    }

    // ---- JPL Horizons (topocentric asteroids + moons) ----

    private WebResourceResponse proxyHorizons(String query) {
        String url = "https://ssd.jpl.nasa.gov/api/horizons.api"
                + (query == null || query.isEmpty() ? "" : "?" + query);
        String key = query == null ? "" : query;
        long now = System.currentTimeMillis();
        CacheEntry cached = horizonsCache.get(key);
        if (cached != null && now - cached.at < HORIZONS_CACHE_TTL_MS) {
            return jsonResponse(200, "OK", cached.body);
        }
        WebResourceResponse response = fetchUpstream(url, 15000, "application/json");
        byte[] body = readAll(response.getData());
        int status = response.getStatusCode();
        if (status >= 200 && status < 300) {
            horizonsCache.put(key, new CacheEntry(now, body));
        }
        return jsonResponse(status, response.getReasonPhrase(), body);
    }

    // ---- CelesTrak GP TLEs (30 min in-memory cache) ----

    private WebResourceResponse proxyCelestrak(String query) {
        String key = query == null ? "" : query;
        String url = "https://celestrak.org/NORAD/elements/gp.php"
                + (key.isEmpty() ? "" : "?" + key);
        long now = System.currentTimeMillis();
        CacheEntry cached = celestrakCache.get(key);
        if (cached != null && now - cached.at < CELESTRAK_TTL_MS) {
            return textResponse(200, "OK", cached.body);
        }
        WebResourceResponse response = fetchUpstream(url, 18000, "text/plain");
        byte[] body = readAll(response.getData());
        int status = response.getStatusCode();
        if (status >= 200 && status < 300) {
            celestrakCache.put(key, new CacheEntry(now, body));
        }
        return textResponse(status, response.getReasonPhrase(), body);
    }

    private static WebResourceResponse jsonResponse(int status, String reason, byte[] body) {
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-store");
        headers.put("Access-Control-Allow-Origin", "*");
        return new WebResourceResponse("application/json", "utf-8", status,
                reason == null || reason.isEmpty() ? "Response" : reason, headers,
                new ByteArrayInputStream(body));
    }

    private static WebResourceResponse textResponse(int status, String reason, byte[] body) {
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-store");
        headers.put("Access-Control-Allow-Origin", "*");
        return new WebResourceResponse("text/plain", "utf-8", status,
                reason == null || reason.isEmpty() ? "Response" : reason, headers,
                new ByteArrayInputStream(body));
    }

    private WebResourceResponse fetchUpstream(String urlString, int timeoutMs, String fallbackMime) {
        HttpURLConnection connection = null;
        try {
            URL url = new URL(urlString);
            connection = (HttpURLConnection) url.openConnection();
            connection.setConnectTimeout(timeoutMs);
            connection.setReadTimeout(timeoutMs);
            connection.setInstanceFollowRedirects(true);
            connection.setRequestMethod("GET");
            connection.setRequestProperty("Accept", "*/*");
            connection.setRequestProperty("User-Agent", "OpenSkyVR/1.0 (Android)");

            int status = connection.getResponseCode();
            InputStream stream = status >= 400 ? connection.getErrorStream() : connection.getInputStream();
            if (stream == null) {
                stream = new ByteArrayInputStream(new byte[0]);
            }
            String contentType = connection.getContentType();
            String mime = fallbackMime;
            if (contentType != null && !contentType.isEmpty()) {
                int semi = contentType.indexOf(';');
                mime = (semi >= 0 ? contentType.substring(0, semi) : contentType).trim();
            }
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "no-store");
            headers.put("Access-Control-Allow-Origin", "*");
            return new WebResourceResponse(mime, "utf-8", status,
                    status >= 400 ? "Upstream error" : "OK", headers, stream);
        } catch (Exception e) {
            if (connection != null) {
                connection.disconnect();
            }
            byte[] body = "{\"error\":\"Upstream astronomy service is temporarily unavailable.\"}"
                    .getBytes(StandardCharsets.UTF_8);
            return jsonResponse(502, "Bad Gateway", body);
        }
    }

    private static byte[] readAll(InputStream input) {
        if (input == null) {
            return new byte[0];
        }
        try (InputStream in = input; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            int n;
            while ((n = in.read(buffer)) != -1) {
                out.write(buffer, 0, n);
            }
            return out.toByteArray();
        } catch (IOException e) {
            return new byte[0];
        }
    }
}
