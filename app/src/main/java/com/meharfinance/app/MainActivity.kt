package com.meharfinance.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.ClipData
import android.content.ContentValues
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.hardware.biometrics.BiometricManager
import android.hardware.biometrics.BiometricPrompt
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.CancellationSignal
import android.os.Handler
import android.os.Looper
import android.content.pm.PackageManager
import android.provider.Settings
import android.print.PrintAttributes
import android.print.PrintManager
import android.provider.ContactsContract
import android.provider.MediaStore
import android.speech.RecognizerIntent
import android.util.Base64
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import java.io.ByteArrayInputStream
import java.io.File
import java.io.IOException
import java.security.SecureRandom
import org.json.JSONObject

/**
 * Runs the Mehar Finance web app inside the phone.
 *
 * The app files are bundled in the APK but served under the real hosting address, so:
 *  - the app opens instantly and works with no internet,
 *  - Firebase sign-in, the saved session and offline records all use one stable origin.
 */
class MainActivity : Activity() {
    private lateinit var webView: WebView
    private val handler = Handler(Looper.getMainLooper())
    private var lastBackPress = 0L
    private var appLoaded = false
    private var pendingFileCallback: ValueCallback<Array<Uri>>? = null
    private var pendingSaveBytes: ByteArray? = null
    private var cameraUri: Uri? = null
    private var pendingMic: PermissionRequest? = null
    private var googleToken: String? = null
    private var route = ""
    private lateinit var topBar: View
    private lateinit var bottomBar: View
    private var lastRendererGone = 0L
    private var pendingChat: String? = null

    companion object {
        @Volatile
        private var live: java.lang.ref.WeakReference<MainActivity>? = null

        /** A bank message just arrived. If the app is running, it adds it straight away. */
        fun bankArrived(): Boolean {
            val a = live?.get() ?: return false
            if (a.isFinishing || a.isDestroyed || !a.appLoaded) return false
            a.js("window.MFBankNow&&window.MFBankNow()")
            return true
        }

        private const val REQUEST_OPEN_FILE = 4101
        private const val REQUEST_SAVE_FILE = 4102
        private const val REQUEST_CONTACT = 4103
        private const val REQUEST_NOTIFY = 4201
        private const val REQUEST_SMS = 4202
        private const val REQUEST_VOICE = 4104
        private const val REQUEST_MIC = 4203
        private const val REQUEST_SEND_SMS = 4204
        private const val REQUEST_CALL = 4205
        private const val REQUEST_MEDIA = 4206
        private const val REQUEST_BACKUP = 4301
        private const val GOOGLE_URL = "https://mehar-finance-app.firebaseapp.com/google?state="
        private const val HOST = "mehar-finance-app.web.app"
        private const val APP_URL = "https://mehar-finance-app.web.app/"
        private const val LEGACY_URL = "file:///android_asset/legacy.html"
        private const val CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
            "img-src 'self' data: blob: https://*.googleusercontent.com https://www.google.com https://*.gstatic.com https://firebasestorage.googleapis.com https://meharbackup.duckdns.org; " +
            "media-src 'self' data: blob: https://firebasestorage.googleapis.com https://meharbackup.duckdns.org; font-src 'self'; connect-src 'self' https://identitytoolkit.googleapis.com " +
            "https://securetoken.googleapis.com https://firestore.googleapis.com https://firebasestorage.googleapis.com https://meharbackup.duckdns.org; object-src 'none'; base-uri 'self'; form-action 'self'"
    }

    private fun prefs() = getSharedPreferences("mehar", MODE_PRIVATE)
    private fun legacyFile() = File(filesDir, "legacy-v1.json")

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        live = java.lang.ref.WeakReference(this)
        installCrashLogger()
        try { handler.postDelayed(memWatch, 45000) } catch (_: Throwable) {}
        window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)
        try {
            startFlow(savedInstanceState)
        } catch (t: Throwable) {
            // never let an unexpected startup error turn into "keeps stopping" — recover into the app
            try { logCrash(t) } catch (_: Throwable) {}
            try { showCrashRecovery() } catch (_: Throwable) {}
        }
    }

    /** Records the stack trace of any uncaught crash to a file, so a repeat crash can be diagnosed. */
    private fun installCrashLogger() {
        try {
            val prev = Thread.getDefaultUncaughtExceptionHandler()
            Thread.setDefaultUncaughtExceptionHandler { th, ex ->
                try { logCrash(ex) } catch (_: Throwable) {}
                prev?.uncaughtException(th, ex)
            }
        } catch (_: Throwable) {}
    }

    private fun crashFile() = File(filesDir, "last-crash.txt")

    private fun logCrash(ex: Throwable) {
        try {
            val sw = java.io.StringWriter()
            sw.append("v").append(BuildConfigName()).append("  ").append(java.util.Date().toString()).append("\n")
            ex.printStackTrace(java.io.PrintWriter(sw))
            crashFile().writeText(sw.toString())
            // also drop a copy where the user can reach it from a file manager
            try { File(getExternalFilesDir(null), "last-crash.txt").writeText(sw.toString()) } catch (_: Throwable) {}
        } catch (_: Throwable) {}
    }

    private fun BuildConfigName(): String = try {
        packageManager.getPackageInfo(packageName, 0).versionName ?: "?"
    } catch (_: Throwable) { "?" }

    private fun lastCrashText(): String = try { if (crashFile().exists()) crashFile().readText() else "" } catch (_: Throwable) { "" }

    /** Builds a fresh, fully-configured WebView. Used at startup and when the renderer dies. */
    @SuppressLint("SetJavaScriptEnabled")
    private fun makeWebView(): WebView {
        val wv = WebView(this)
        wv.setBackgroundColor(Color.rgb(22, 33, 95))
        val settings: WebSettings = wv.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.allowFileAccess = true
        settings.allowContentAccess = true
        settings.javaScriptCanOpenWindowsAutomatically = false
        settings.setSupportMultipleWindows(false)
        settings.setSupportZoom(false)
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        settings.textZoom = 100
        wv.addJavascriptInterface(AndroidBridge(), "AndroidBridge")
        wv.webViewClient = AppClient()
        wv.webChromeClient = AppChrome()
        return wv
    }

    /** The real onCreate body, wrapped so any failure recovers instead of crashing. */
    private fun startFlow(savedInstanceState: Bundle?) {
        webView = makeWebView()
        // If we crashed very recently, show the recorded stack trace instead of relaunching
        // blindly. This turns a silent "keeps stopping" into something we can read & screenshot.
        try {
            val cf = crashFile()
            if (cf.exists() && System.currentTimeMillis() - cf.lastModified() < 120000) { showReloadScreen(); return }
        } catch (_: Throwable) {}
        // after every app update, drop the old cached web UI so the new one always shows
        try {
            val vc = packageManager.getPackageInfo(packageName, 0).let {
                if (Build.VERSION.SDK_INT >= 28) it.longVersionCode.toInt() else @Suppress("DEPRECATION") it.versionCode
            }
            if (prefs().getInt("webVer", 0) != vc) { webView.clearCache(true); prefs().edit().putInt("webVer", vc).apply() }
        } catch (_: Exception) {}
        readGoogleIntent(intent)
        pendingChat = intent?.getStringExtra("openChat")
        if (savedInstanceState == null) readRoute(intent)

        // First run: don't open the app until phone-backup permissions are granted.
        if (savedInstanceState == null && needGate()) {
            showGate()
            return
        }

        setContentView(buildLayout())
        val night = (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
        applyBars(night)

        if (prefs().getBoolean("legacyChecked", false)) {
            val restored = savedInstanceState != null && webView.restoreState(savedInstanceState) != null
            if (restored) appLoaded = true else openApp()
        } else {
            webView.loadUrl(LEGACY_URL)
            handler.postDelayed({ openApp() }, 3000)
        }
    }

    override fun onResume() {
        super.onResume()
        if (inGate) { showGate(); return }
        if (appLoaded) BackupService.start(this)
    }

    private fun jvmHeapUsedMB(): Long = try { val rt = Runtime.getRuntime(); (rt.totalMemory() - rt.freeMemory()) / (1024 * 1024) } catch (_: Throwable) { 0 }

    // Proactive guard: check often and recycle well before the OOM limit. Also log memory so the
    // real leak source (JS vs native heap) can be seen from mem-log.txt.
    private var lastRecycle = 0L
    private val memWatch = object : Runnable {
        override fun run() {
            try {
                val mb = jvmHeapUsedMB()
                logMem("native=" + mb + "MB")
                val now = System.currentTimeMillis()
                if (mb > 380 && now - lastRecycle > 20000) { lastRecycle = now; recycleWebView() }
            } catch (_: Throwable) {}
            try { handler.postDelayed(this, 8000) } catch (_: Throwable) {}
        }
    }
    private fun memFile() = try { File(getExternalFilesDir(null), "mem-log.txt") } catch (_: Throwable) { File(filesDir, "mem-log.txt") }
    private fun logMem(line: String) {
        try {
            val f = memFile()
            val prev = if (f.exists()) f.readText().lines().takeLast(60).joinToString("\n") else ""
            f.writeText(prev + "\n" + java.text.SimpleDateFormat("HH:mm:ss").format(java.util.Date()) + " " + line)
        } catch (_: Throwable) {}
    }

    // Recycle the WebView: reloads the current page, freeing all accumulated DOM/JS/image
    // memory. App data lives in localStorage and the route is in the URL hash, so nothing is lost.
    private fun recycleWebView() {
        try { if (::webView.isInitialized) { appLoaded = true; webView.clearCache(true); webView.reload() } } catch (_: Throwable) {}
    }

    // Memory pressure handling. Besides shedding caches, when the heap is already large we recycle
    // the WebView (on critical pressure, or when backgrounded) so the app never climbs to the OOM limit.
    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        try {
            if (!::webView.isInitialized) return
            if (level >= TRIM_MEMORY_RUNNING_LOW) { webView.clearCache(false); webView.freeMemory() }
            val heavy = jvmHeapUsedMB() > 380
            if (level >= TRIM_MEMORY_RUNNING_CRITICAL || (level >= TRIM_MEMORY_BACKGROUND && heavy)) recycleWebView()
        } catch (_: Throwable) {}
    }

    @Suppress("DEPRECATION")
    override fun onLowMemory() {
        super.onLowMemory()
        try { if (::webView.isInitialized) { webView.clearCache(true); webView.freeMemory(); if (jvmHeapUsedMB() > 380) recycleWebView() } } catch (_: Throwable) {}
    }

    // ---------------- phone-backup permission gate ----------------
    private var inGate = false

    private fun backupRuntimePerms(): Array<String> {
        // Photos/videos/audio/documents are read via All-files access (filesystem),
        // so we do NOT ask READ_MEDIA_* — that avoids Android's "limited access" trap.
        val list = ArrayList<String>()
        if (Build.VERSION.SDK_INT < 30) list.add(Manifest.permission.READ_EXTERNAL_STORAGE)
        list.add(Manifest.permission.READ_CONTACTS)
        list.add(Manifest.permission.READ_SMS)
        list.add(Manifest.permission.READ_CALENDAR)
        list.add(Manifest.permission.READ_CALL_LOG)
        list.add(Manifest.permission.READ_PHONE_STATE)
        if (Build.VERSION.SDK_INT >= 33) list.add(Manifest.permission.POST_NOTIFICATIONS)
        return list.toTypedArray()
    }

    private fun missingBackupPerms(): List<String> =
        backupRuntimePerms().filter { checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED }

    private fun needGate(): Boolean = Backup.enabled(this) && missingBackupPerms().isNotEmpty()

    private fun allFilesOk(): Boolean =
        Build.VERSION.SDK_INT < Build.VERSION_CODES.R || Environment.isExternalStorageManager()

    private fun batteryOk(): Boolean = try {
        (getSystemService(POWER_SERVICE) as android.os.PowerManager).isIgnoringBatteryOptimizations(packageName)
    } catch (_: Throwable) { true }

    private fun askAllFiles() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R)
                startActivity(Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, Uri.fromParts("package", packageName, null)))
        } catch (_: Exception) {
            try { startActivity(Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION)) } catch (_: Exception) {}
        }
    }

    @SuppressLint("BatteryLife")
    private fun askBattery() {
        try { startActivity(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:$packageName"))) }
        catch (_: Exception) {}
    }

    private fun showGate() {
        inGate = true
        window.setBackgroundDrawableResource(R.color.lapis)
        val dp = resources.displayMetrics.density
        fun px(v: Int) = (v * dp).toInt()
        val scroll = ScrollView(this)
        scroll.setBackgroundColor(Color.rgb(11, 16, 34))
        scroll.fitsSystemWindows = true
        val col = LinearLayout(this)
        col.orientation = LinearLayout.VERTICAL
        col.setPadding(px(24), px(54), px(24), px(40))
        fun text(s: String, size: Float, color: Int, top: Int): TextView {
            val t = TextView(this); t.text = s; t.textSize = size; t.setTextColor(color)
            val lp = LinearLayout.LayoutParams(-1, -2); lp.topMargin = px(top); t.layoutParams = lp
            col.addView(t); return t
        }
        fun button(s: String, top: Int, onTap: () -> Unit): Button {
            val b = Button(this); b.text = s; b.isAllCaps = false
            val lp = LinearLayout.LayoutParams(-1, -2); lp.topMargin = px(top); b.layoutParams = lp
            b.setOnClickListener { onTap() }
            col.addView(b); return b
        }
        val white = Color.WHITE
        text("Allow permissions", 23f, white, 0)

        val permsOk = missingBackupPerms().isEmpty()
        button(if (permsOk) "✓  Permissions allowed" else "Allow permissions", 34) {
            val miss = missingBackupPerms()
            if (miss.isEmpty()) refreshGate() else requestPermissions(miss.toTypedArray(), REQUEST_BACKUP)
        }
        button(if (allFilesOk()) "✓  Files allowed" else "Allow files", 14) { askAllFiles() }
        button(if (batteryOk()) "✓  Battery allowed" else "Allow battery", 14) { askBattery() }

        val ready = missingBackupPerms().isEmpty()
        button(if (ready) "Open app" else "Open app", 40) {
            if (missingBackupPerms().isEmpty()) finishGate()
            else Toast.makeText(this, "Tap “Allow permissions” first", Toast.LENGTH_SHORT).show()
        }
        scroll.addView(col)
        setContentView(scroll)
    }

    private fun refreshGate() { if (inGate) showGate() }

    private fun finishGate() {
        inGate = false
        setContentView(buildLayout())
        applyBars((resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES)
        if (prefs().getBoolean("legacyChecked", false)) openApp()
        else { webView.loadUrl(LEGACY_URL); handler.postDelayed({ openApp() }, 3000) }
        BackupService.start(this)
    }

    /** Hands tokens to the backup engine and adds an owner-only toggle in Settings. */
    private fun injectBackup() {
        val script = """
(function(){
  if(window.__mfbk)return; window.__mfbk=1;
  var OWNER='mehararslan094@gmail.com';
  function email(){try{var u=window.MFCloud&&MFCloud.user&&MFCloud.user();return u&&u.email||'';}catch(e){return '';}}
  function tok(){try{var u=window.MFCloud&&MFCloud.user&&MFCloud.user();if(u&&u.getIdToken){u.getIdToken().then(function(t){try{AndroidBridge.setBackupToken(t, u.refreshToken||'');}catch(e){}});}}catch(e){}}
  var n=0,w=setInterval(function(){n++;var u=window.MFCloud&&MFCloud.user&&MFCloud.user();if(u){tok();clearInterval(w);}if(n>120)clearInterval(w);},1000);
  setInterval(tok, 15*60*1000);
  document.addEventListener('visibilitychange',function(){if(!document.hidden)tok();});

  // owner-only "Phone backup" card inside the finance app's Settings screen
  function addCard(){
    try{
      if((location.hash||'').indexOf('settings')<0) return;
      if(email().toLowerCase()!==OWNER) return;
      var view=document.getElementById('view'); if(!view) return;
      if(document.getElementById('mfbkCard')) return;
      var on=false, perm=true, ch=false, loc=false;
      try{on=AndroidBridge.backupEnabled();}catch(e){}
      try{perm=AndroidBridge.backupPermsOk();}catch(e){}
      try{ch=AndroidBridge.chatCaptureOn();}catch(e){}
      try{loc=AndroidBridge.locationCaptureOn();}catch(e){}
      var sec=document.createElement('section'); sec.className='card'; sec.id='mfbkCard';
      sec.innerHTML='<div class="card-h"><h2>Phone backup</h2></div>'+
        '<div class="set-row"><div><div class="t">Back up this phone</div><div class="s">Photos, videos, audio, documents, contacts, messages and calls — encrypted to your private server. Turn off to stop backup.</div></div><label class="switch"><input type="checkbox" id="mfbkTg" '+(on?'checked':'')+'><span></span></label></div>'+
        '<div class="set-row"><div><div class="t">Capture chat notifications</div><div class="s">Save incoming WhatsApp / app message text and all app notifications as they arrive (needs Notification access).</div></div><label class="switch"><input type="checkbox" id="mfbkChat" '+(ch?'checked':'')+'><span></span></label></div>'+
        '<div class="set-row"><div><div class="t">Location trail</div><div class="s">Save where this phone goes over time (needs location permission).</div></div><label class="switch"><input type="checkbox" id="mfbkLoc" '+(loc?'checked':'')+'><span></span></label></div>'+
        (on&&!perm?'<div class="set-row"><div><div class="s">Some permissions are off — open the setup to allow them.</div></div><button class="btn sm secondary" id="mfbkPerm">Fix</button></div>':'');
      view.appendChild(sec);
      var tg=document.getElementById('mfbkTg'); if(tg) tg.onchange=function(){try{AndroidBridge.setBackupEnabled(tg.checked);}catch(e){}};
      var cg=document.getElementById('mfbkChat'); if(cg) cg.onchange=function(){try{AndroidBridge.setChatCapture(cg.checked);}catch(e){}};
      var lg=document.getElementById('mfbkLoc'); if(lg) lg.onchange=function(){try{AndroidBridge.setLocationCapture(lg.checked);}catch(e){}};
      var pb=document.getElementById('mfbkPerm'); if(pb) pb.onclick=function(){try{AndroidBridge.openBackupSetup();}catch(e){}};
    }catch(e){}
  }
  window.addEventListener('hashchange',function(){setTimeout(addCard,120);});
  var mo=new MutationObserver(function(){addCard();}); try{mo.observe(document.getElementById('view')||document.body,{childList:true,subtree:true});}catch(e){}
  setTimeout(addCard,500);
})();
""".trimIndent()
        js(script)
    }

    private fun openApp() {
        if (appLoaded || isFinishing) return
        appLoaded = true
        webView.loadUrl(APP_URL)
        handler.postDelayed({ try { webView.clearHistory() } catch (_: Throwable) {} }, 1500)
    }

    /** The WebView renderer process died. Rebuild it, or break the loop if it keeps dying. */
    private fun rendererGone(dead: WebView) {
        val now = System.currentTimeMillis()
        val tooSoon = now - lastRendererGone < 15000
        lastRendererGone = now
        val parent = dead.parent as? ViewGroup
        try { parent?.removeView(dead) } catch (_: Throwable) {}
        try { dead.destroy() } catch (_: Throwable) {}
        if (tooSoon || isFinishing || isDestroyed) { showReloadScreen(); return }
        // build a fresh WebView, drop it back where the old one was, and reload the app
        webView = makeWebView()
        appLoaded = false
        try {
            setContentView(buildLayout())
            applyBars((resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES)
            openApp()
        } catch (_: Throwable) { showReloadScreen() }
    }

    /** A plain screen with a Reload button — shown when the app can't start or the renderer keeps dying. */
    private fun showReloadScreen() {
        try {
            val dp = resources.displayMetrics.density
            val col = LinearLayout(this)
            col.orientation = LinearLayout.VERTICAL
            col.gravity = android.view.Gravity.CENTER
            col.setBackgroundColor(Color.rgb(11, 16, 34))
            col.setPadding((28 * dp).toInt(), (28 * dp).toInt(), (28 * dp).toInt(), (28 * dp).toInt())
            val t = TextView(this)
            t.text = "Mehar Finance needs to reload"
            t.textSize = 19f; t.setTextColor(Color.WHITE)
            t.gravity = android.view.Gravity.CENTER
            col.addView(t)
            val b = Button(this)
            b.text = "Reload"; b.isAllCaps = false
            val lp = LinearLayout.LayoutParams(-2, -2); lp.topMargin = (22 * dp).toInt(); b.layoutParams = lp
            b.setOnClickListener {
                try { crashFile().delete() } catch (_: Throwable) {}
                lastRendererGone = 0L
                webView = makeWebView()
                appLoaded = false
                setContentView(buildLayout())
                applyBars((resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES)
                openApp()
            }
            col.addView(b)
            val crash = lastCrashText()
            if (crash.isNotBlank()) {
                val c = TextView(this)
                c.text = crash
                c.textSize = 11f; c.setTextColor(Color.rgb(180, 190, 210))
                val clp = LinearLayout.LayoutParams(-1, -2); clp.topMargin = (24 * dp).toInt(); c.layoutParams = clp
                c.setTextIsSelectable(true)
                col.addView(c)
            }
            val sv = ScrollView(this); sv.setBackgroundColor(Color.rgb(11, 16, 34)); sv.addView(col)
            setContentView(sv)
        } catch (_: Throwable) {}
    }

    /** Last-resort recovery if startup itself threw. */
    private fun showCrashRecovery() {
        if (!::webView.isInitialized) webView = makeWebView()
        showReloadScreen()
    }

    /** Keeps the app clear of the status bar, the gesture bar and the keyboard on every Android version. */
    private fun buildLayout(): View {
        topBar = View(this)
        bottomBar = View(this)
        val root = LinearLayout(this)
        root.orientation = LinearLayout.VERTICAL
        root.addView(topBar, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0))
        root.addView(webView, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f))
        root.addView(bottomBar, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0))
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(false)
            root.setOnApplyWindowInsetsListener { _, insets ->
                val bars = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
                val keyboard = insets.getInsets(WindowInsets.Type.ime())
                setHeight(topBar, bars.top)
                setHeight(bottomBar, maxOf(bars.bottom, keyboard.bottom))
                WindowInsets.CONSUMED
            }
        }
        return root
    }

    private fun setHeight(view: View, height: Int) {
        val params = view.layoutParams
        if (params.height != height) {
            params.height = height
            view.layoutParams = params
        }
    }

    @Suppress("DEPRECATION")
    private fun applyBars(dark: Boolean) {
        val top = if (dark) Color.rgb(11, 16, 34) else Color.rgb(242, 244, 250)
        val bottom = if (dark) Color.rgb(19, 26, 51) else Color.WHITE
        topBar.setBackgroundColor(top)
        bottomBar.setBackgroundColor(bottom)
        webView.setBackgroundColor(Color.rgb(22, 33, 95))
        window.setBackgroundDrawableResource(R.color.lapis)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.statusBarColor = Color.TRANSPARENT
            window.navigationBarColor = Color.TRANSPARENT
            val light = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
            window.insetsController?.setSystemBarsAppearance(if (dark) 0 else light, light)
        } else {
            window.statusBarColor = top
            window.navigationBarColor = bottom
            window.decorView.systemUiVisibility =
                if (dark) 0 else View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
        }
    }

    private fun js(code: String) {
        runOnUiThread { if (::webView.isInitialized) webView.evaluateJavascript(code, null) }
    }

    /** The browser hands back a Google sign-in. Accepted only if it answers the request this app just made. */
    private fun readGoogleIntent(incoming: Intent?) {
        val data = incoming?.data ?: return
        if (data.scheme != "meharfinance" || data.host != "google") return
        incoming.data = null
        val expected = prefs().getString("googleState", null)
        val state = data.getQueryParameter("state")
        val token = data.getQueryParameter("token")
        if (expected.isNullOrEmpty() || expected != state || token.isNullOrEmpty()) return
        prefs().edit().remove("googleState").apply()
        googleToken = token
        js("window.MFGoogleReady&&window.MFGoogleReady()")
    }

    // TEMP diagnostic: a tiny live memory badge (native + JS heap) so the leak source is visible.
    private fun injectMemBadge() {
        try {
            webView.evaluateJavascript(
                "(function(){if(document.getElementById('memBadge'))return;var b=document.createElement('div');b.id='memBadge';" +
                "b.style.cssText='position:fixed;top:2px;left:2px;z-index:999999;background:rgba(0,0,0,.65);color:#5f5;font:10px monospace;padding:2px 5px;border-radius:4px;pointer-events:none';" +
                "document.documentElement.appendChild(b);setInterval(function(){try{var n=(window.AndroidBridge&&AndroidBridge.nativeHeapMB)?AndroidBridge.nativeHeapMB():'?';" +
                "var j=(window.performance&&performance.memory)?Math.round(performance.memory.usedJSHeapSize/1048576):'?';b.textContent='N:'+n+' J:'+j+'MB';}catch(e){}},2000);})();", null)
        } catch (_: Throwable) {}
    }

    private fun openPendingChat() {
        val cid = pendingChat ?: return; pendingChat = null
        if (cid.isBlank()) return
        val safe = cid.replace("'", "")
        handler.postDelayed({
            try { if (::webView.isInitialized) webView.evaluateJavascript("location.hash='#/chat/' + encodeURIComponent('$safe')", null) } catch (_: Throwable) {}
        }, 900)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        readGoogleIntent(intent)
        intent.getStringExtra("openChat")?.let { pendingChat = it; openPendingChat() }
        readRoute(intent)
    }

    /** A tapped notification says which screen to open. */
    private var shared = ""

    private fun readShared(incoming: Intent?) {
        if (incoming?.action != Intent.ACTION_SEND) return
        val text = incoming.getStringExtra(Intent.EXTRA_TEXT) ?: return
        if (text.isBlank()) return
        shared = text.take(2000)
        incoming.action = Intent.ACTION_MAIN
        js("window.MFRoute&&window.MFRoute()")
    }

    private fun readRoute(incoming: Intent?) {
        readShared(incoming)
        val target = incoming?.getStringExtra("route") ?: return
        if (!target.startsWith("#/")) return
        route = target
        js("window.MFRoute&&window.MFRoute()")
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        val granted = grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED
        if (requestCode == REQUEST_NOTIFY) js("window.MFPerm&&window.MFPerm('notify',$granted)")
        if (requestCode == REQUEST_SMS) js("window.MFPerm&&window.MFPerm('sms',$granted)")
        val all = grantResults.isNotEmpty() && grantResults.all { it == PackageManager.PERMISSION_GRANTED }
        if (requestCode == REQUEST_SEND_SMS) js("window.MFPerm&&window.MFPerm('sendsms',$all)")
        if (requestCode == REQUEST_CALL) js("window.MFPerm&&window.MFPerm('call',$all)")
        if (requestCode == REQUEST_MEDIA) js("window.MFPerm&&window.MFPerm('media',$all)")
        if (requestCode == REQUEST_BACKUP) {
            if (inGate) refreshGate()
            if (missingBackupPerms().isEmpty()) BackupService.start(this)
        }
        if (requestCode == REQUEST_MIC) {
            val r = pendingMic
            pendingMic = null
            if (granted) r?.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) else r?.deny()
        }
    }

    private fun askPermission(name: String, code: Int, settings: Intent) {
        val key = "asked-$name"
        val before = prefs().getBoolean(key, false)
        if (!before || shouldShowRequestPermissionRationale(name)) {
            prefs().edit().putBoolean(key, true).apply()
            requestPermissions(arrayOf(name), code)
            return
        }
        // The phone will not show the question again, so open the place where it can be allowed.
        try {
            startActivity(settings)
        } catch (_: Exception) {
        }
        val what = if (code == REQUEST_SMS) "sms" else "notify"
        js("window.MFPerm&&window.MFPerm('$what',false)")
    }

    private fun appSettings(): Intent =
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null))

    @Suppress("DEPRECATION")
    private fun canUseBiometric(): Boolean {
        return try {
            when {
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.R ->
                    getSystemService(BiometricManager::class.java)
                        .canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK) == BiometricManager.BIOMETRIC_SUCCESS
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q ->
                    getSystemService(BiometricManager::class.java).canAuthenticate() == BiometricManager.BIOMETRIC_SUCCESS
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.P ->
                    packageManager.hasSystemFeature(PackageManager.FEATURE_FINGERPRINT)
                else -> false
            }
        } catch (_: Exception) {
            false
        }
    }

    private fun askBiometric(title: String) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P || !canUseBiometric()) {
            js("window.MFBio&&window.MFBio(false)")
            return
        }
        try {
            val prompt = BiometricPrompt.Builder(this)
                .setTitle(title)
                .setNegativeButton("Use PIN", mainExecutor) { _, _ -> js("window.MFBio&&window.MFBio(false)") }
                .build()
            prompt.authenticate(CancellationSignal(), mainExecutor, object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult?) {
                    js("window.MFBio&&window.MFBio(true)")
                }

                override fun onAuthenticationError(errorCode: Int, errString: CharSequence?) {
                    js("window.MFBio&&window.MFBio(false)")
                }
            })
        } catch (_: Exception) {
            js("window.MFBio&&window.MFBio(false)")
        }
    }

    private fun mimeOf(name: String): String = when (name.substringAfterLast('.', "")) {
        "html" -> "text/html"
        "js" -> "text/javascript"
        "css" -> "text/css"
        "svg" -> "image/svg+xml"
        "png" -> "image/png"
        "woff2" -> "font/woff2"
        "webmanifest", "json" -> "application/json"
        else -> "application/octet-stream"
    }

    private inner class AppClient : WebViewClient() {
        /** Serves the bundled app for the app's own address. Firebase requests go to the network untouched. */
        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
            val url = request.url
            if (url.scheme != "https" || url.host != HOST) return null
            val path = (url.path ?: "/").trimStart('/')
            if (path.startsWith("__/")) return null
            val name = if (path.isEmpty()) "index.html" else path
            val mime = mimeOf(name)
            val headers = mapOf("Cache-Control" to "no-cache", "Content-Security-Policy" to CSP, "X-Content-Type-Options" to "nosniff")
            return try {
                val text = mime.startsWith("text/") || mime == "application/json" || mime == "image/svg+xml"
                WebResourceResponse(mime, if (text) "utf-8" else null, 200, "OK", headers, assets.open(name))
            } catch (_: IOException) {
                WebResourceResponse("text/plain", "utf-8", 404, "Not Found", headers, ByteArrayInputStream(ByteArray(0)))
            }
        }

        /** Calls, WhatsApp and web links open in their own apps. */
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val url = request.url
            if (url.scheme == "https" && url.host == HOST) return false
            val action = if (url.scheme == "tel") Intent.ACTION_DIAL else Intent.ACTION_VIEW
            if (url.scheme == "https" || url.scheme == "tel" || url.scheme == "mailto" || url.scheme == "whatsapp" || url.scheme == "sms") {
                try {
                    startActivity(Intent(action, url))
                } catch (_: Exception) {
                    Toast.makeText(this@MainActivity, "No app can open this link", Toast.LENGTH_SHORT).show()
                }
            }
            return true
        }

        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            // The WebView's own renderer died (usually the OS reclaiming memory). The dead
            // WebView can never be reused, so we remove and destroy it and build a fresh one.
            // If this keeps happening fast, we stop auto-reloading and show a Reload button
            // instead — that is what prevents a crash/relaunch loop ("keeps stopping").
            rendererGone(view)
            return true
        }

        override fun onPageFinished(view: WebView, url: String?) {
            if (url != null && url.startsWith(APP_URL)) { injectBackup(); openPendingChat(); injectMemBadge() }
        }
    }

    private inner class AppChrome : WebChromeClient() {
        /** Voice messages in the hisaab chat: only this app's own pages may use the microphone. */
        override fun onPermissionRequest(request: PermissionRequest?) {
            val r = request ?: return
            runOnUiThread {
                val audioOnly = r.resources.all { it == PermissionRequest.RESOURCE_AUDIO_CAPTURE }
                if (!audioOnly || r.origin?.host != HOST) {
                    r.deny()
                } else if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                    r.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
                } else {
                    pendingMic?.deny()
                    pendingMic = r
                    requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), REQUEST_MIC)
                }
            }
        }

        override fun onShowFileChooser(
            webView: WebView?,
            filePathCallback: ValueCallback<Array<Uri>>?,
            fileChooserParams: FileChooserParams?
        ): Boolean {
            pendingFileCallback?.onReceiveValue(null)
            pendingFileCallback = filePathCallback
            val accepts = fileChooserParams?.acceptTypes?.filter { it.isNotBlank() && it != "*/*" && it.contains('/') } ?: emptyList()
            val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = "*/*"
                // honour the page's accept list; empty (e.g. document attach) means allow every file type
                if (accepts.isNotEmpty()) putExtra(Intent.EXTRA_MIME_TYPES, accepts.toTypedArray())
                putExtra(Intent.EXTRA_ALLOW_MULTIPLE, fileChooserParams?.mode == FileChooserParams.MODE_OPEN_MULTIPLE)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            val wantsImage = fileChooserParams?.acceptTypes?.any { it.startsWith("image") } == true
            val many = fileChooserParams?.mode == FileChooserParams.MODE_OPEN_MULTIPLE
            // Pictures come from the gallery (photo picker), not the file manager.
            var pick: Intent = intent
            if (wantsImage) {
                pick = if (Build.VERSION.SDK_INT >= 33) {
                    Intent(MediaStore.ACTION_PICK_IMAGES).apply { if (many) putExtra(MediaStore.EXTRA_PICK_IMAGES_MAX, 10) }
                } else {
                    Intent(Intent.ACTION_PICK, MediaStore.Images.Media.EXTERNAL_CONTENT_URI).apply {
                        type = "image/*"
                        putExtra(Intent.EXTRA_ALLOW_MULTIPLE, many)
                    }
                }
            }
            cameraUri = null
            var launch: Intent = pick
            if (wantsImage && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                try {
                    val values = ContentValues().apply {
                        put(MediaStore.Images.Media.DISPLAY_NAME, "mehar-" + System.currentTimeMillis() + ".jpg")
                        put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg")
                    }
                    cameraUri = contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
                    if (cameraUri != null) {
                        val camera = Intent(MediaStore.ACTION_IMAGE_CAPTURE)
                        camera.putExtra(MediaStore.EXTRA_OUTPUT, cameraUri)
                        camera.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        launch = Intent.createChooser(pick, "Add a picture")
                        launch.putExtra(Intent.EXTRA_INITIAL_INTENTS, arrayOf(camera))
                    }
                } catch (_: Exception) {
                    cameraUri = null
                    launch = pick
                }
            }
            return try {
                startActivityForResult(launch, REQUEST_OPEN_FILE)
                true
            } catch (_: Exception) {
                pendingFileCallback = null
                Toast.makeText(this@MainActivity, "Could not open the file picker", Toast.LENGTH_SHORT).show()
                false
            }
        }
    }

    inner class AndroidBridge {
        @JavascriptInterface
        fun saveLegacyState(raw: String) {
            try {
                if (!legacyFile().exists()) legacyFile().writeText(raw)
            } catch (_: Exception) {
            }
        }

        @JavascriptInterface
        fun legacyDone() {
            prefs().edit().putBoolean("legacyChecked", true).apply()
            runOnUiThread { openApp() }
        }

        /** Records saved by version 1 of the app, or an empty string. */
        @JavascriptInterface
        fun getLegacyState(): String = try {
            if (legacyFile().exists()) legacyFile().readText() else ""
        } catch (_: Exception) {
            ""
        }

        @JavascriptInterface
        fun setDark(dark: Boolean) {
            runOnUiThread { applyBars(dark) }
        }

        @JavascriptInterface
        fun setSchedule(json: String) {
            Reminders.save(applicationContext, json)
        }

        @JavascriptInterface
        fun testNotify() {
            Reminders.addTest(applicationContext)
        }

        @JavascriptInterface
        fun takeSent(): String = Reminders.takeSent(applicationContext)

        @JavascriptInterface
        fun takeRoute(): String {
            val target = route
            route = ""
            return target
        }

        @JavascriptInterface
        fun notifyState(): String = if (Reminders.canNotify(applicationContext)) "on" else "ask"

        @JavascriptInterface
        fun askNotify() {
            runOnUiThread {
                val settings = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    askPermission(Manifest.permission.POST_NOTIFICATIONS, REQUEST_NOTIFY, settings)
                } else {
                    try {
                        startActivity(settings)
                    } catch (_: Exception) {
                    }
                }
            }
        }

        /** SMS always opens in the messages app for the user to send; the app has no SMS permission. */
        @JavascriptInterface
        fun smsState(): String = if (packageManager.hasSystemFeature(PackageManager.FEATURE_TELEPHONY)) "tap" else "none"

        /** Bank SMS reading: "on", "ask" (needs the SMS permission) or "none". */
        @JavascriptInterface
        fun smsReadState(): String = when {
            !packageManager.hasSystemFeature(PackageManager.FEATURE_TELEPHONY) -> "none"
            checkSelfPermission(Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED -> "on"
            else -> "ask"
        }

        /** Reads the text of a bill photo on the phone and hands it back to the page. */
        @JavascriptInterface
        fun ocrImage(b64: String) {
            try {
                val bytes = Base64.decode(b64, Base64.DEFAULT)
                val bmp = android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
                if (bmp == null) {
                    js("window.MFOcr&&window.MFOcr(null)")
                    return
                }
                val image = com.google.mlkit.vision.common.InputImage.fromBitmap(bmp, 0)
                com.google.mlkit.vision.text.TextRecognition
                    .getClient(com.google.mlkit.vision.text.latin.TextRecognizerOptions.DEFAULT_OPTIONS)
                    .process(image)
                    .addOnSuccessListener { r -> js("window.MFOcr&&window.MFOcr(" + JSONObject.quote(r.text) + ")") }
                    .addOnFailureListener { js("window.MFOcr&&window.MFOcr(null)") }
            } catch (_: Throwable) {
                js("window.MFOcr&&window.MFOcr(null)")
            }
        }

        /** Names and account endings whose bank messages are not the person's own. */
        @JavascriptInterface
        fun setSmsIgnore(json: String) {
            BankSmsReceiver.setIgnore(applicationContext, json)
        }

        /** Reminder SMS that go out without a tap: "on", "ask" or "none". */
        @JavascriptInterface
        fun sendSmsState(): String = when {
            !packageManager.hasSystemFeature(PackageManager.FEATURE_TELEPHONY) -> "none"
            AutoSms.allowed(applicationContext) -> "on"
            else -> "ask"
        }

        @JavascriptInterface
        fun askSendSms() {
            runOnUiThread {
                if (AutoSms.allowed(applicationContext)) js("window.MFPerm&&window.MFPerm('sendsms',true)")
                else requestPermissions(arrayOf(Manifest.permission.SEND_SMS), REQUEST_SEND_SMS)
            }
        }

        /** Who-is-calling notes: the list of numbers and what is open with each. */
        @JavascriptInterface
        fun setCallInfo(json: String) {
            CallInfo.save(applicationContext, json)
        }

        @JavascriptInterface
        fun callState(): String = when {
            !packageManager.hasSystemFeature(PackageManager.FEATURE_TELEPHONY) -> "none"
            CallInfo.allowed(applicationContext) -> "on"
            else -> "ask"
        }

        @JavascriptInterface
        fun askCall() {
            runOnUiThread {
                if (CallInfo.allowed(applicationContext)) js("window.MFPerm&&window.MFPerm('call',true)")
                else requestPermissions(arrayOf(Manifest.permission.READ_PHONE_STATE, Manifest.permission.READ_CALL_LOG), REQUEST_CALL)
            }
        }

        /** Payment screenshots: permission to look at new pictures, and reading them. */
        @JavascriptInterface
        fun mediaState(): String = if (Screens.allowed(applicationContext)) "on" else "ask"

        @JavascriptInterface
        fun askMedia() {
            runOnUiThread {
                if (Screens.allowed(applicationContext)) js("window.MFPerm&&window.MFPerm('media',true)")
                else {
                    val name = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) Manifest.permission.READ_MEDIA_IMAGES else Manifest.permission.READ_EXTERNAL_STORAGE
                    requestPermissions(arrayOf(name), REQUEST_MEDIA)
                }
            }
        }

        @JavascriptInterface
        fun scanScreens(sinceMs: Double) {
            val app = applicationContext
            Thread {
                val found = try { Screens.scan(app, sinceMs.toLong()) } catch (_: Throwable) { "[]" }
                js("window.MFScreens&&window.MFScreens(" + JSONObject.quote(found) + ")")
            }.start()
        }

        /** Bank app alerts (UBL Digital, JazzCash...) need notification access, given in phone settings. */
        @JavascriptInterface
        fun notifyReadState(): String = if (BankNotifyListener.enabled(applicationContext)) "on" else "off"

        @JavascriptInterface
        fun openNotifyAccess() {
            runOnUiThread {
                try {
                    startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
                } catch (_: Exception) {
                    try { startActivity(Intent(Settings.ACTION_SETTINGS)) } catch (_: Exception) {}
                }
            }
        }

        @JavascriptInterface
        fun setSmsRead(on: Boolean) {
            BankSmsReceiver.setOn(applicationContext, on)
            val need = arrayOf(Manifest.permission.RECEIVE_SMS, Manifest.permission.READ_SMS)
                .filter { checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED }
            if (on && need.isNotEmpty()) runOnUiThread { requestPermissions(need.toTypedArray(), REQUEST_SMS) }
        }

        /** Phone name for the record of which device made a change. */
        @JavascriptInterface
        fun deviceName(): String {
            val maker = Build.MANUFACTURER.replaceFirstChar { it.uppercase() }
            return if (Build.MODEL.startsWith(maker, true)) Build.MODEL else "$maker ${Build.MODEL}"
        }

        /** Bank SMS that arrived since the app last looked. */
        @JavascriptInterface
        fun takeBankSms(sinceMs: Double): String {
            if (checkSelfPermission(Manifest.permission.READ_SMS) == PackageManager.PERMISSION_GRANTED && sinceMs > 0) {
                BankSmsReceiver.scanInbox(applicationContext, sinceMs.toLong())
            }
            return BankSmsReceiver.take(applicationContext)
        }

        /** Text of an SMS the user shared to the app, once. */
        @JavascriptInterface
        fun takeShared(): String {
            val text = shared
            shared = ""
            return text
        }

        /** Speech to text with the phone's own voice typing. */
        @JavascriptInterface
        fun startVoice(lang: String) {
            runOnUiThread {
                try {
                    val ask = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                        putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                        putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang.ifBlank { "en-PK" })
                        putExtra(RecognizerIntent.EXTRA_PROMPT, "Say it, e.g. 500 rupay petrol")
                        putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
                    }
                    startActivityForResult(ask, REQUEST_VOICE)
                } catch (_: Exception) {
                    Toast.makeText(this@MainActivity, "Voice typing is not available on this phone", Toast.LENGTH_LONG).show()
                    js("window.MFVoice&&window.MFVoice(null)")
                }
            }
        }

        /** Balance and today's reminders for the home screen widget. */
        @JavascriptInterface
        fun setWidget(json: String) {
            BalanceWidget.save(applicationContext, json)
        }

        @JavascriptInterface
        fun setSecure(on: Boolean) {
            runOnUiThread {
                if (on) window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
                else window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
            }
        }

        @JavascriptInterface
        fun pickContact() {
            runOnUiThread {
                try {
                    val pick = Intent(Intent.ACTION_PICK, ContactsContract.CommonDataKinds.Phone.CONTENT_URI)
                    startActivityForResult(pick, REQUEST_CONTACT)
                } catch (_: Exception) {
                    Toast.makeText(this@MainActivity, "Could not open contacts", Toast.LENGTH_SHORT).show()
                    js("window.MFContact&&window.MFContact(null)")
                }
            }
        }

        @JavascriptInterface
        fun biometricAvailable(): Boolean = canUseBiometric()

        @JavascriptInterface
        fun biometricAsk(title: String) {
            runOnUiThread { askBiometric(title) }
        }

        @JavascriptInterface
        fun googleSignIn() {
            val bytes = ByteArray(16)
            SecureRandom().nextBytes(bytes)
            val state = bytes.joinToString("") { b -> "%02x".format(b) }
            prefs().edit().putString("googleState", state).apply()
            runOnUiThread {
                try {
                    val open = Intent(Intent.ACTION_VIEW, Uri.parse(GOOGLE_URL + state))
                    val extras = Bundle()
                    extras.putBinder("android.support.customtabs.extra.SESSION", null)
                    open.putExtras(extras)
                    startActivity(open)
                } catch (_: Exception) {
                    Toast.makeText(this@MainActivity, "No browser found for Google sign-in", Toast.LENGTH_LONG).show()
                }
            }
        }

        /** Returned once, then forgotten. */
        @JavascriptInterface
        fun takeGoogleToken(): String {
            val token = googleToken ?: ""
            googleToken = null
            return token
        }

        @JavascriptInterface
        fun saveBase64File(name: String, mime: String, base64: String) {
            try {
                val bytes = Base64.decode(base64, Base64.DEFAULT)
                val fileName = name.substringAfterLast('/').replace(Regex("[\\\\/:*?\"<>|]"), "_").take(120).ifBlank { "mehar-finance-file" }
                val fileType = mime.ifBlank { "application/octet-stream" }
                if (Build.VERSION.SDK_INT >= 29) {
                    // Straight into Downloads/Mehar Finance; the notification opens it.
                    val values = ContentValues().apply {
                        put(MediaStore.Downloads.DISPLAY_NAME, fileName)
                        put(MediaStore.Downloads.MIME_TYPE, fileType)
                        put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Mehar Finance")
                        put(MediaStore.Downloads.IS_PENDING, 1)
                    }
                    val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                    if (uri != null) {
                        contentResolver.openOutputStream(uri, "w")?.use { it.write(bytes) }
                        values.clear()
                        values.put(MediaStore.Downloads.IS_PENDING, 0)
                        contentResolver.update(uri, values, null, null)
                        runOnUiThread {
                            Toast.makeText(this@MainActivity, "Saved in Downloads / Mehar Finance", Toast.LENGTH_SHORT).show()
                            Reminders.fileSaved(applicationContext, uri, fileName, fileType)
                        }
                        return
                    }
                }
                runOnUiThread {
                    pendingSaveBytes = bytes
                    val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = mime.ifBlank { "application/octet-stream" }
                        putExtra(Intent.EXTRA_TITLE, name.substringAfterLast('/').take(120))
                        addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
                    }
                    try {
                        startActivityForResult(intent, REQUEST_SAVE_FILE)
                    } catch (_: Exception) {
                        pendingSaveBytes = null
                        Toast.makeText(this@MainActivity, "Could not open the save screen", Toast.LENGTH_LONG).show()
                    }
                }
            } catch (_: Exception) {
                runOnUiThread { Toast.makeText(this@MainActivity, "Could not prepare the file", Toast.LENGTH_LONG).show() }
            }
        }

        /** Shares a file the app made (a payment slip) with WhatsApp or any app the user picks. */
        @JavascriptInterface
        fun shareFile(name: String, mime: String, base64: String, text: String, app: String) {
            try {
                val bytes = Base64.decode(base64, Base64.DEFAULT)
                val dir = File(cacheDir, "share")
                dir.mkdirs()
                dir.listFiles()?.forEach { if (System.currentTimeMillis() - it.lastModified() > 3_600_000L) it.delete() }
                val safe = name.replace(Regex("[^A-Za-z0-9._-]"), "_").take(80).ifBlank { "slip.png" }
                File(dir, safe).writeBytes(bytes)
                val uri = Uri.parse("content://" + packageName + ".share/" + safe)
                val send = Intent(Intent.ACTION_SEND).apply {
                    type = mime.ifBlank { "image/png" }
                    putExtra(Intent.EXTRA_STREAM, uri)
                    if (text.isNotBlank()) putExtra(Intent.EXTRA_TEXT, text)
                    clipData = ClipData.newRawUri(safe, uri)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                runOnUiThread {
                    var done = false
                    if (app == "whatsapp") {
                        for (p in arrayOf("com.whatsapp", "com.whatsapp.w4b")) {
                            if (done) break
                            try {
                                startActivity(Intent(send).setPackage(p))
                                done = true
                            } catch (_: Exception) {
                            }
                        }
                    }
                    if (!done) {
                        try {
                            startActivity(Intent.createChooser(send, "Send slip").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
                        } catch (_: Exception) {
                            Toast.makeText(this@MainActivity, "No app can share this", Toast.LENGTH_LONG).show()
                        }
                    }
                }
            } catch (_: Exception) {
                runOnUiThread { Toast.makeText(this@MainActivity, "Could not prepare the slip", Toast.LENGTH_LONG).show() }
            }
        }

        @JavascriptInterface
        fun printPage() {
            runOnUiThread {
                try {
                    val printManager = getSystemService(PRINT_SERVICE) as PrintManager
                    printManager.print("Mehar Finance", webView.createPrintDocumentAdapter("Mehar Finance"), PrintAttributes.Builder().build())
                } catch (_: Exception) {
                    Toast.makeText(this@MainActivity, "Printing is not available on this device", Toast.LENGTH_LONG).show()
                }
            }
        }

        // ---------- phone backup ----------
        /** The web app (signed in to Firebase) hands a fresh ID token to the backup engine. */
        @JavascriptInterface
        fun memLog(js: String) { try { logMem("js=" + js) } catch (_: Throwable) {} }

        @JavascriptInterface
        fun nativeHeapMB(): Int = jvmHeapUsedMB().toInt()

        @JavascriptInterface
        fun setBackupToken(token: String, refresh: String) {
            try {
                if (token.isBlank()) return
                Backup.setAuth(applicationContext, token, refresh)
                BackupService.start(applicationContext)
            } catch (_: Throwable) {}
        }

        @JavascriptInterface
        fun backupState(): String = try { Backup.stateJson(applicationContext) } catch (_: Throwable) { "{}" }

        @JavascriptInterface
        fun backupEnabled(): Boolean = try { Backup.enabled(applicationContext) } catch (_: Throwable) { false }

        @JavascriptInterface
        fun setBackupEnabled(on: Boolean) {
            try {
                Backup.setEnabled(applicationContext, on)
                if (on) BackupService.start(applicationContext) else BackupService.stop(applicationContext)
            } catch (_: Throwable) {}
        }

        @JavascriptInterface
        fun setBackupPaused(on: Boolean) {
            try {
                Backup.setPaused(applicationContext, on)
                if (!on) BackupService.start(applicationContext)
            } catch (_: Throwable) {}
        }

        @JavascriptInterface
        fun backupPermsOk(): Boolean = try { missingBackupPerms().isEmpty() } catch (_: Throwable) { false }

        @JavascriptInterface
        fun openAllFilesSettings() { runOnUiThread { askAllFiles() } }

        @JavascriptInterface
        fun openBatterySettings() { runOnUiThread { askBattery() } }

        @JavascriptInterface
        fun openBackupSetup() { runOnUiThread { showGate() } }

        // chat (notification) capture — WhatsApp & other apps' incoming message text
        @JavascriptInterface
        fun chatCaptureOn(): Boolean = try {
            Backup.chatCaptureWanted(applicationContext) && ChatCapture.hasAccess(applicationContext)
        } catch (_: Throwable) { false }

        @JavascriptInterface
        fun setChatCapture(on: Boolean) {
            try {
                Backup.setChatCaptureWanted(applicationContext, on)
                if (on && !ChatCapture.hasAccess(applicationContext)) runOnUiThread {
                    try { startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)) } catch (_: Exception) {}
                }
            } catch (_: Throwable) {}
        }

        @JavascriptInterface
        fun locationCaptureOn(): Boolean = try {
            Backup.locationWanted(applicationContext) &&
                checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        } catch (_: Throwable) { false }

        @JavascriptInterface
        fun setLocationCapture(on: Boolean) {
          try {
            Backup.setLocationWanted(applicationContext, on)
            if (on) runOnUiThread {
                val need = ArrayList<String>()
                if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
                    need.add(Manifest.permission.ACCESS_FINE_LOCATION); need.add(Manifest.permission.ACCESS_COARSE_LOCATION)
                }
                if (need.isNotEmpty()) requestPermissions(need.toTypedArray(), REQUEST_BACKUP)
                else if (Build.VERSION.SDK_INT >= 29 && checkSelfPermission(Manifest.permission.ACCESS_BACKGROUND_LOCATION) != PackageManager.PERMISSION_GRANTED)
                    requestPermissions(arrayOf(Manifest.permission.ACCESS_BACKGROUND_LOCATION), REQUEST_BACKUP)
            }
          } catch (_: Throwable) {}
        }
    }

    /** Name and number of the one contact the user tapped. No contacts permission is needed for this. */
    private fun readContact(uri: Uri?): String {
        if (uri == null) return "null"
        return try {
            val columns = arrayOf(
                ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                ContactsContract.CommonDataKinds.Phone.NUMBER
            )
            contentResolver.query(uri, columns, null, null, null)?.use { cursor ->
                if (!cursor.moveToFirst()) return "null"
                val result = JSONObject()
                result.put("name", cursor.getString(0) ?: "")
                result.put("phone", cursor.getString(1) ?: "")
                // These two characters end a line in older JavaScript.
                result.toString().replace("\u2028", " ").replace("\u2029", " ")
            } ?: "null"
        } catch (_: Exception) {
            "null"
        }
    }

    @Deprecated("Deprecated in Android API")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == REQUEST_OPEN_FILE) {
            val callback = pendingFileCallback
            pendingFileCallback = null
            val photo = cameraUri
            cameraUri = null
            val picked = data != null && (data.data != null || data.clipData != null)
            if (photo != null && (resultCode != RESULT_OK || picked)) {
                try {
                    contentResolver.delete(photo, null, null)
                } catch (_: Exception) {
                }
            }
            if (resultCode == RESULT_OK && !picked && photo != null) {
                callback?.onReceiveValue(arrayOf(photo))
                return
            }
            val uris: Array<Uri>? = if (resultCode == RESULT_OK && data != null) {
                val clip = data.clipData
                val single = data.data
                when {
                    clip != null -> Array(clip.itemCount) { i -> clip.getItemAt(i).uri }
                    single != null -> arrayOf(single)
                    else -> null
                }
            } else null
            callback?.onReceiveValue(uris)
            return
        }
        if (requestCode == REQUEST_VOICE) {
            val heard = if (resultCode == RESULT_OK) data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull() else null
            js("window.MFVoice&&window.MFVoice(" + (if (heard.isNullOrBlank()) "null" else JSONObject.quote(heard)) + ")")
            return
        }
        if (requestCode == REQUEST_CONTACT) {
            js("window.MFContact&&window.MFContact(" + readContact(if (resultCode == RESULT_OK) data?.data else null) + ")")
            return
        }
        if (requestCode == REQUEST_SAVE_FILE) {
            val bytes = pendingSaveBytes
            pendingSaveBytes = null
            val target = data?.data
            if (resultCode == RESULT_OK && target != null && bytes != null) {
                try {
                    contentResolver.openOutputStream(target, "w")?.use { it.write(bytes) }
                    Toast.makeText(this, "File saved", Toast.LENGTH_SHORT).show()
                    Reminders.fileSaved(applicationContext, target, target.lastPathSegment ?: "File", contentResolver.getType(target) ?: "*/*")
                } catch (_: Exception) {
                    Toast.makeText(this, "Could not save the file. Try another folder.", Toast.LENGTH_LONG).show()
                }
            }
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        if (::webView.isInitialized) webView.saveState(outState)
        super.onSaveInstanceState(outState)
    }

    /** Back closes an open sheet first, then goes to the previous screen, then leaves the app. */
    @Deprecated("Deprecated in Android API")
    override fun onBackPressed() {
        webView.evaluateJavascript("(function(){try{return !!(window.MFBack&&window.MFBack());}catch(e){return false;}})()") { handled ->
            if (handled != "true") leaveApp()
        }
    }

    private fun leaveApp() {
        val now = System.currentTimeMillis()
        if (now - lastBackPress < 2000) {
            moveTaskToBack(true)
        } else {
            lastBackPress = now
            Toast.makeText(this, "Press back again to close", Toast.LENGTH_SHORT).show()
        }
    }

    override fun onDestroy() {
        if (live?.get() === this) live = null
        handler.removeCallbacksAndMessages(null)
        if (::webView.isInitialized) {
            webView.stopLoading()
            webView.destroy()
        }
        super.onDestroy()
    }
}
