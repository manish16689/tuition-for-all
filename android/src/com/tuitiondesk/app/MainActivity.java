package com.tuitiondesk.app;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.AssetManager;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.MimeTypeMap;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Collections;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * TuitionDesk native Android WebView shell.
 * Serves bundled assets from https://appassets.tuitiondesk.app/ so localStorage,
 * IndexedDB, and Web Crypto (SHA-256 PIN hashing) run under a secure origin 100% offline.
 */
public class MainActivity extends Activity {
    private static final String APP_HOST = "appassets.tuitiondesk.app";
    private static final String START_URL = "https://" + APP_HOST + "/index.html";
    private static final String AUTH_SCHEME = "tuitiondesk";
    private static final String AUTH_HOST = "auth";
    private static final String AUTH_PREFS = "td_native_auth";
    private static final String KEY_AUTH_STATE = "pending_state";
    private static final String ALLOWED_AUTH_ORIGIN = "https://tuitiondesk-273294328138.asia-east1.run.app";
    private static final String ALLOWED_AUTH_ORIGIN_ALT = "https://manish16689.github.io/tuition-for-all";
    private static final int FILE_CHOOSER_REQ = 1042;

    private FrameLayout rootLayout;
    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private ConnectivityManager connectivityManager;
    private ConnectivityManager.NetworkCallback networkCallback;
    private boolean pageReady = false;
    private volatile String pendingIdToken = null;

    @Override
    @SuppressWarnings("SetJavaScriptEnabled")
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        rootLayout = new FrameLayout(this);
        rootLayout.setBackgroundColor(Color.WHITE);

        webView = new WebView(this);
        rootLayout.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
        ));
        setContentView(rootLayout);

        // Edge-to-edge / cutout / gesture bar padding
        rootLayout.setOnApplyWindowInsetsListener((v, insets) -> {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                android.graphics.Insets sys = insets.getInsets(
                        WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime()
                );
                v.setPadding(sys.left, sys.top, sys.right, sys.bottom);
                return WindowInsets.CONSUMED;
            } else {
                v.setPadding(
                        insets.getSystemWindowInsetLeft(),
                        insets.getSystemWindowInsetTop(),
                        insets.getSystemWindowInsetRight(),
                        insets.getSystemWindowInsetBottom()
                );
                return insets.consumeSystemWindowInsets();
            }
        });

        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setDatabaseEnabled(true);
        ws.setAllowFileAccess(false);
        ws.setAllowContentAccess(true);
        ws.setLoadWithOverviewMode(false);
        ws.setUseWideViewPort(true);
        ws.setSupportZoom(false);
        ws.setMediaPlaybackRequiresUserGesture(false);
        ws.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);

        webView.addJavascriptInterface(new TuitionNativeBridge(), "TuitionNative");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (APP_HOST.equalsIgnoreCase(url.getHost())) {
                    return serveBundledAsset(url.getPath());
                }
                return super.shouldInterceptRequest(view, request);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                String host = url.getHost();
                if (APP_HOST.equalsIgnoreCase(host)) {
                    return false;
                }
                openExternalUri(url);
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                pageReady = true;
                notifyWebNetwork(isConnectedNow());
                deliverPendingAuthIfReady();
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                try {
                    Intent intent = params.createIntent();
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    startActivityForResult(intent, FILE_CHOOSER_REQ);
                    return true;
                } catch (Exception e) {
                    filePathCallback = null;
                    try {
                        Intent fallback = new Intent(Intent.ACTION_GET_CONTENT);
                        fallback.addCategory(Intent.CATEGORY_OPENABLE);
                        fallback.setType("*/*");
                        filePathCallback = callback;
                        startActivityForResult(Intent.createChooser(fallback, "Select file"), FILE_CHOOSER_REQ);
                        return true;
                    } catch (Exception ex) {
                        filePathCallback = null;
                        Toast.makeText(MainActivity.this, "No file picker found", Toast.LENGTH_SHORT).show();
                        return false;
                    }
                }
            }
        });

        webView.setDownloadListener((url, userAgent, contentDisposition, mimeType, contentLength) -> {
            if (url != null && (url.startsWith("http://") || url.startsWith("https://"))) {
                openExternalUri(Uri.parse(url));
            }
        });

        applySystemBars("#F8F9FA", false);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                    this::handleBackAction
            );
        }

        handleAuthIntent(getIntent());

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(START_URL);
        }

        registerNetworkWatcher();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleAuthIntent(intent);
    }

    private void handleAuthIntent(Intent intent) {
        if (intent == null || intent.getData() == null) return;
        Uri data = intent.getData();
        if (!AUTH_SCHEME.equalsIgnoreCase(data.getScheme()) || !AUTH_HOST.equalsIgnoreCase(data.getHost())) {
            return;
        }
        String returnedState = data.getQueryParameter("state");
        String idToken = data.getQueryParameter("id_token");
        SharedPreferences prefs = getSharedPreferences(AUTH_PREFS, MODE_PRIVATE);
        String expectedState = prefs.getString(KEY_AUTH_STATE, null);
        // Single-use nonce: clear immediately before processing
        prefs.edit().remove(KEY_AUTH_STATE).apply();

        if (expectedState == null || returnedState == null
                || !MessageDigest.isEqual(
                        expectedState.getBytes(StandardCharsets.UTF_8),
                        returnedState.getBytes(StandardCharsets.UTF_8))) {
            Toast.makeText(this, "Sign-in session expired. Please try again.", Toast.LENGTH_LONG).show();
            return;
        }
        if (idToken == null || idToken.length() > 8192
                || !idToken.matches("^[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+$")) {
            Toast.makeText(this, "Invalid Google sign-in token. Please try again.", Toast.LENGTH_LONG).show();
            return;
        }
        // Clear intent data so rotation or resume doesn't replay it
        intent.setData(null);
        pendingIdToken = idToken;
        Toast.makeText(this, "Completing Google Sign-In…", Toast.LENGTH_SHORT).show();
        deliverPendingAuthIfReady();
    }

    private void deliverPendingAuthIfReady() {
        final String token = pendingIdToken;
        if (!pageReady || webView == null || token == null) return;
        runOnUiThread(() -> {
            String js = "(function(){try{if(window.__tdCompleteNativeAuth){window.__tdCompleteNativeAuth("
                    + JSONObject.quote(token)
                    + ");return true;}return false;}catch(e){return false;}})();";
            webView.evaluateJavascript(js, res -> {
                if ("true".equals(res)) {
                    pendingIdToken = null;
                }
            });
        });
    }

    private static String generateNonceHex() {
        byte[] buf = new byte[32];
        new SecureRandom().nextBytes(buf);
        StringBuilder sb = new StringBuilder(64);
        for (byte b : buf) {
            sb.append(String.format(Locale.ROOT, "%02x", b));
        }
        return sb.toString();
    }

    private boolean isConnectedNow() {
        if (connectivityManager == null) {
            connectivityManager = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        }
        if (connectivityManager == null) return false;
        Network active = connectivityManager.getActiveNetwork();
        if (active == null) return false;
        NetworkCapabilities caps = connectivityManager.getNetworkCapabilities(active);
        return caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
    }

    private void notifyWebNetwork(boolean online) {
        if (!pageReady || webView == null) return;
        runOnUiThread(() -> webView.evaluateJavascript(
                "(function(){try{if(window.__tdOnNetworkChange)window.__tdOnNetworkChange(" + (online ? "true" : "false") + ");}catch(e){}})();",
                null
        ));
    }

    private void registerNetworkWatcher() {
        try {
            connectivityManager = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            if (connectivityManager == null) return;
            networkCallback = new ConnectivityManager.NetworkCallback() {
                @Override
                public void onAvailable(Network network) {
                    notifyWebNetwork(true);
                }

                @Override
                public void onCapabilitiesChanged(Network network, NetworkCapabilities caps) {
                    boolean hasNet = caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
                    if (hasNet) notifyWebNetwork(true);
                }

                @Override
                public void onLost(Network network) {
                    notifyWebNetwork(isConnectedNow());
                }
            };
            NetworkRequest req = new NetworkRequest.Builder()
                    .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                    .build();
            connectivityManager.registerNetworkCallback(req, networkCallback);
        } catch (Exception ignored) {}
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (pageReady) notifyWebNetwork(isConnectedNow());
    }

    @Override
    protected void onDestroy() {
        if (connectivityManager != null && networkCallback != null) {
            try { connectivityManager.unregisterNetworkCallback(networkCallback); } catch (Exception ignored) {}
            networkCallback = null;
        }
        super.onDestroy();
    }

    private WebResourceResponse serveBundledAsset(String rawPath) {
        String path = (rawPath == null || rawPath.isEmpty() || "/".equals(rawPath)) ? "index.html" : rawPath;
        if (path.startsWith("/")) path = path.substring(1);
        if (path.contains("..")) {
            return notFound();
        }
        try {
            AssetManager am = getAssets();
            InputStream is = am.open("www/" + path);
            String mime = guessMime(path);
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "no-store");
            return new WebResourceResponse(mime, "UTF-8", 200, "OK", headers, is);
        } catch (IOException e) {
            return notFound();
        }
    }

    private WebResourceResponse notFound() {
        return new WebResourceResponse(
                "text/plain", "UTF-8", 404, "Not Found",
                Collections.emptyMap(),
                new ByteArrayInputStream("Not found".getBytes())
        );
    }

    private String guessMime(String path) {
        String p = path.toLowerCase(Locale.ROOT);
        if (p.endsWith(".html") || p.endsWith(".htm")) return "text/html";
        if (p.endsWith(".js")) return "application/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
        if (p.endsWith(".webp")) return "image/webp";
        int dot = p.lastIndexOf('.');
        if (dot >= 0 && dot < p.length() - 1) {
            String ext = p.substring(dot + 1);
            String mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
            if (mime != null) return mime;
        }
        return "application/octet-stream";
    }

    private void openExternalUri(Uri uri) {
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
        } catch (Exception e) {
            Toast.makeText(this, "Could not open link", Toast.LENGTH_SHORT).show();
        }
    }

    @SuppressWarnings("deprecation")
    private void applySystemBars(String hex, boolean isDark) {
        int color;
        try {
            color = Color.parseColor(hex);
        } catch (Exception e) {
            color = isDark ? Color.parseColor("#090d16") : Color.WHITE;
        }
        rootLayout.setBackgroundColor(color);
        Window win = getWindow();
        if (win == null) return;
        win.setStatusBarColor(color);
        win.setNavigationBarColor(color);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController ctrl = win.getInsetsController();
            if (ctrl != null) {
                int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                        | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                ctrl.setSystemBarsAppearance(isDark ? 0 : mask, mask);
            }
        } else {
            int flags = win.getDecorView().getSystemUiVisibility();
            if (isDark) {
                flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    flags &= ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                }
            } else {
                flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                }
            }
            win.getDecorView().setSystemUiVisibility(flags);
        }
    }

    private void handleBackAction() {
        webView.evaluateJavascript(
                "(function(){try{return Boolean(window.__tdHandleBack&&window.__tdHandleBack());}catch(e){return false;}})();",
                value -> {
                    if ("true".equals(value)) return;
                    if (webView.canGoBack()) webView.goBack();
                    else finish();
                }
        );
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        handleBackAction();
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        webView.saveState(outState);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == FILE_CHOOSER_REQ && filePathCallback != null) {
            Uri[] results = null;
            if (resultCode == RESULT_OK && data != null) {
                if (data.getClipData() != null && data.getClipData().getItemCount() > 0) {
                    int n = data.getClipData().getItemCount();
                    results = new Uri[n];
                    for (int i = 0; i < n; i++) results[i] = data.getClipData().getItemAt(i).getUri();
                } else if (data.getData() != null) {
                    results = new Uri[]{data.getData()};
                }
            }
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
        }
    }

    private static String safeName(String raw) {
        String s = (raw == null || raw.trim().isEmpty()) ? "tuitiondesk_file" : raw.trim();
        return s.replaceAll("[^a-zA-Z0-9._-]", "_");
    }

    private class TuitionNativeBridge {
        @JavascriptInterface
        public void startNativeGoogleSignIn(String baseUrl) {
            String target = ALLOWED_AUTH_ORIGIN;
            if (baseUrl != null && (baseUrl.startsWith(ALLOWED_AUTH_ORIGIN) || baseUrl.startsWith(ALLOWED_AUTH_ORIGIN_ALT))) {
                target = baseUrl;
            }
            String state = generateNonceHex();
            getSharedPreferences(AUTH_PREFS, MODE_PRIVATE)
                    .edit()
                    .putString(KEY_AUTH_STATE, state)
                    .apply();
            final String authUrl = target + (target.contains("?") ? "&" : "?")
                    + "native_auth=1&state=" + Uri.encode(state);
            runOnUiThread(() -> openExternalUri(Uri.parse(authUrl)));
        }

        @JavascriptInterface
        public String consumePendingNativeAuth() {
            String token = pendingIdToken;
            pendingIdToken = null;
            return token;
        }

        @JavascriptInterface
        public void openExternal(String url) {
            if (url == null || (!url.startsWith("https://") && !url.startsWith("http://"))) return;
            runOnUiThread(() -> openExternalUri(Uri.parse(url)));
        }

        @JavascriptInterface
        public void setThemeColor(String hex, boolean isDark) {
            runOnUiThread(() -> applySystemBars(hex, isDark));
        }

        @JavascriptInterface
        public void saveFile(String filename, String mimeType, String base64Data) {
            final String name = safeName(filename);
            final String mime = (mimeType == null || mimeType.isEmpty()) ? "application/octet-stream" : mimeType;
            try {
                byte[] bytes = Base64.decode(base64Data, Base64.DEFAULT);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues cv = new ContentValues();
                    cv.put(MediaStore.Downloads.DISPLAY_NAME, name);
                    cv.put(MediaStore.Downloads.MIME_TYPE, mime);
                    cv.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/TuitionDesk");
                    ContentResolver cr = getContentResolver();
                    Uri uri = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                    if (uri == null) throw new IOException("Insert failed");
                    try (OutputStream os = cr.openOutputStream(uri)) {
                        if (os == null) throw new IOException("Open failed");
                        os.write(bytes);
                    }
                } else {
                    File dlDir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "TuitionDesk");
                    if (!dlDir.exists()) dlDir.mkdirs();
                    File out = new File(dlDir, name);
                    try (FileOutputStream fos = new FileOutputStream(out)) {
                        fos.write(bytes);
                    }
                }
                runOnUiThread(() -> Toast.makeText(MainActivity.this, "Saved to Downloads/TuitionDesk/" + name, Toast.LENGTH_LONG).show());
            } catch (Exception e) {
                runOnUiThread(() -> Toast.makeText(MainActivity.this, "Save failed: " + e.getMessage(), Toast.LENGTH_LONG).show());
            }
        }

        @JavascriptInterface
        public void shareFile(String filename, String mimeType, String base64Data, String text) {
            final String name = safeName(filename);
            final String mime = (mimeType == null || mimeType.isEmpty()) ? "image/png" : mimeType;
            try {
                byte[] bytes = Base64.decode(base64Data, Base64.DEFAULT);
                File sharedDir = new File(getCacheDir(), "shared");
                if (!sharedDir.exists()) sharedDir.mkdirs();
                File out = new File(sharedDir, name);
                try (FileOutputStream fos = new FileOutputStream(out)) {
                    fos.write(bytes);
                }
                Uri contentUri = Uri.parse("content://" + SharedFileProvider.AUTHORITY + "/" + Uri.encode(name));
                runOnUiThread(() -> {
                    Intent send = new Intent(Intent.ACTION_SEND);
                    send.setType(mime);
                    send.putExtra(Intent.EXTRA_STREAM, contentUri);
                    if (text != null && !text.isEmpty()) {
                        send.putExtra(Intent.EXTRA_TEXT, text);
                    }
                    send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(Intent.createChooser(send, "Share via"));
                });
            } catch (Exception e) {
                runOnUiThread(() -> Toast.makeText(MainActivity.this, "Share failed: " + e.getMessage(), Toast.LENGTH_SHORT).show());
            }
        }
    }
}
