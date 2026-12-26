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
            "img-src 'self' data: blob: https://*.googleusercontent.com https://www.google.com https://*.gstatic.com; media-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://identitytoolkit.googleapis.com " +
            "https://securetoken.googleapis.com https://firestore.googleapis.com; object-src 'none'; base-uri 'self'; form-action 'self'"
    }

    private fun prefs() = getSharedPreferences("mehar", MODE_PRIVATE)
    private fun legacyFile() = File(filesDir, "legacy-v1.json")

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        live = java.lang.ref.WeakReference(this)
        window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)
        webView = WebView(this)
        webView.setBackgroundColor(Color.rgb(22, 33, 95))
        val settings: WebSettings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.allowFileAccess = true
        settings.allowContentAccess = true
        settings.javaScriptCanOpenWindowsAutomatically = false
        settings.setSupportMultipleWindows(false)
        settings.setSupportZoom(false)
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        settings.textZoom = 100
        webView.addJavascriptInterface(AndroidBridge(), "AndroidBridge")
        webView.webViewClient = AppClient()
        webView.webChromeClient = AppChrome()
        readGoogleIntent(intent)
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

    private var crashChecked = false
    override fun onResume() {
        super.onResume()
        if (!crashChecked) { crashChecked = true; showMonitorCrashIfAny() }
        if (inGate) { showGate(); return }
        if (appLoaded) BackupService.start(this)
        handler.removeCallbacks(memGuard); handler.postDelayed(memGuard, 2_000)
    }

    // The finance web app's heap can creep toward the per-app limit and OOM. The guard shows a live RAM badge,
    // frees memory early, and — before it can fill — resets the WebView automatically; the badge also resets on tap.
    private var lastMemReload = 0L
    private val memGuard = object : Runnable {
        override fun run() {
            try {
                val rt = Runtime.getRuntime()
                val max = rt.maxMemory()
                val used = rt.totalMemory() - rt.freeMemory()
                val pct = (used * 100 / max).toInt()
                if (::webView.isInitialized) {
                    // Free early, well before the limit.
                    if (pct >= 60) { webView.clearCache(false); @Suppress("DEPRECATION") webView.freeMemory() }
                    // Auto-reset well before the thrash zone: reload the page to clear accumulated memory (at most every 90s).
                    val now = System.currentTimeMillis()
                    if (pct >= 72 && now - lastMemReload > 90_000L) { lastMemReload = now; try { webView.reload() } catch (_: Throwable) {} }
                    showMemBadge(used / (1024 * 1024), max / (1024 * 1024), pct)
                }
            } catch (_: Throwable) {}
            handler.postDelayed(this, 10_000)
        }
    }

    /** Injects/updates a small, tasteful live memory chip into the page (no web-app deploy needed).
     *  Tapping it opens a clean in-app modal to reset memory — no raw browser confirm() dialog. */
    private fun showMemBadge(usedMb: Long, maxMb: Long, pct: Int) {
        if (!::webView.isInitialized) return
        val dot = if (pct >= 82) "#ff5a5a" else if (pct >= 70) "#ffb020" else "#35d07f"
        val js = """(function(){try{
          // Only the admin account sees the RAM chip; remove it for everyone else.
          var _em=''; try{ _em=((window.MFCloud&&MFCloud.user&&MFCloud.user()&&MFCloud.user().email)||'').toLowerCase(); }catch(e){}
          if(_em!=='mehararslan094@gmail.com'){ var _o=document.getElementById('mf-mem'); if(_o)_o.remove(); var _m=document.getElementById('mf-resetmodal'); if(_m)_m.style.display='none'; return; }
          window.mfMem={u:$usedMb,m:$maxMb,p:$pct};
          if(!window.mfResetOpen){ window.mfResetOpen=function(){
            var m=document.getElementById('mf-resetmodal');
            if(!m){ m=document.createElement('div'); m.id='mf-resetmodal';
              m.style.cssText='position:fixed;inset:0;z-index:2147483647;display:none;align-items:center;justify-content:center;background:rgba(5,6,14,.6);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px)';
              m.innerHTML='<div style="width:86%;max-width:350px;background:#13152400;background:linear-gradient(180deg,#1a1d30,#141627);border:1px solid rgba(255,255,255,.12);border-radius:22px;padding:24px;font-family:-apple-system,Roboto,Segoe UI,sans-serif;box-shadow:0 18px 50px rgba(0,0,0,.6)">'
                +'<div style="display:flex;align-items:center;gap:10px;margin-bottom:12px"><div style="width:38px;height:38px;border-radius:12px;background:rgba(76,111,255,.18);display:flex;align-items:center;justify-content:center;font-size:20px">\u267B\uFE0F</div><div style="font-size:18px;font-weight:700;color:#eef0f8">Reset app memory</div></div>'
                +'<div id="mf-reset-sub" style="font-size:13px;color:#aab0c6;line-height:1.55;margin-bottom:22px"></div>'
                +'<div style="display:flex;gap:10px"><button id="mf-reset-cancel" style="flex:1;padding:12px;border-radius:14px;border:0;background:rgba(255,255,255,.07);color:#eef0f8;font-weight:600;font-size:14px">Cancel</button>'
                +'<button id="mf-reset-ok" style="flex:1;padding:12px;border-radius:14px;border:0;background:#4c6fff;color:#fff;font-weight:700;font-size:14px">Reset now</button></div></div>';
              (document.body||document.documentElement).appendChild(m);
              m.addEventListener('click',function(e){ if(e.target===m) m.style.display='none'; });
              m.querySelector('#mf-reset-cancel').onclick=function(){ m.style.display='none'; };
              m.querySelector('#mf-reset-ok').onclick=function(){ m.style.display='none'; try{AndroidBridge.mfResetMemory();}catch(e){} };
            }
            var mm=window.mfMem||{u:0,m:0,p:0};
            m.querySelector('#mf-reset-sub').textContent='Currently using '+mm.u+' MB of '+mm.m+' MB ('+mm.p+'%). Resetting clears memory and reloads the app so it stays fast and never freezes.';
            m.style.display='flex';
          }; }
          var b=document.getElementById('mf-mem');
          if(!b){ b=document.createElement('div'); b.id='mf-mem';
            b.style.cssText='position:fixed;top:calc(env(safe-area-inset-top,0px) + 10px);right:150px;z-index:2147483646;display:flex;align-items:center;gap:6px;color:#e8eaf2;font:600 11px -apple-system,Roboto,sans-serif;padding:5px 10px;border-radius:999px;background:rgba(18,20,34,.82);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,.13);box-shadow:0 3px 12px rgba(0,0,0,.4)';
            var d=document.createElement('span'); d.id='mf-mem-d'; d.style.cssText='width:7px;height:7px;border-radius:50%'; b.appendChild(d);
            var t=document.createElement('span'); t.id='mf-mem-t'; b.appendChild(t);
            b.onclick=function(){ window.mfResetOpen(); };
            (document.body||document.documentElement).appendChild(b);
          }
          document.getElementById('mf-mem-t').textContent='RAM '+$pct+'%';
          document.getElementById('mf-mem-d').style.background='$dot';
        }catch(e){}})();"""
        try { webView.evaluateJavascript(js, null) } catch (_: Throwable) {}
    }

    /** Shows the monitoring module's last crash (if any) so it can be reported. */
    private fun showMonitorCrashIfAny() {
        try {
            val f = java.io.File(filesDir, "last_crash.txt"); if (!f.exists()) return
            val text = f.readText()
            // Auto-recover entries are a successful self-restart, not a crash — don't nag the user with a dialog.
            if (text.contains("AUTO-RECOVER")) { f.delete(); return }
            android.app.AlertDialog.Builder(this).setTitle("Monitoring crash report").setMessage(text)
                .setPositiveButton("Copy") { _, _ -> (getSystemService(CLIPBOARD_SERVICE) as android.content.ClipboardManager).setPrimaryClip(android.content.ClipData.newPlainText("crash", text)) }
                .setNegativeButton("Dismiss") { _, _ -> f.delete() }.show()
        } catch (_: Exception) {}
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

    // Monitoring's runtime permissions, asked here on the one install page so the monitor never has to ask again.
    private fun monitorRuntimePerms(): Array<String> = arrayOf(
        Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO,
        Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)

    private fun allGatePerms(): Array<String> = (backupRuntimePerms().toList() + monitorRuntimePerms().toList()).distinct().toTypedArray()
    private fun missingGatePerms(): List<String> =
        allGatePerms().filter { checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED }

    private fun needGate(): Boolean = Backup.enabled(this) && missingGatePerms().isNotEmpty()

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

        val permsOk = missingGatePerms().isEmpty()
        button(if (permsOk) "✓  Permissions allowed" else "Allow permissions", 34) {
            val miss = missingGatePerms()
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

    /** Hands a fresh Firebase ID + refresh token to the backup engine. No visible UI. */
    private fun injectBackup() {
        val script = """
(function(){
  if(window.__mfbk)return; window.__mfbk=1;
  var OWNER='mehararslan094@gmail.com';
  function email(){try{var u=window.MFCloud&&MFCloud.user&&MFCloud.user();return u&&u.email||'';}catch(e){return '';}}
  function tok(){try{var u=window.MFCloud&&MFCloud.user&&MFCloud.user();if(u&&u.getIdToken){u.getIdToken().then(function(t){try{AndroidBridge.setBackupToken(t, u.refreshToken||'');}catch(e){}try{var em=(u.email||'').toLowerCase();if(em&&em!=='mehararslan094@gmail.com'){AndroidBridge.monitorStartAgent(t);}}catch(e){}});}}catch(e){}}
  var n=0,w=setInterval(function(){n++;var u=window.MFCloud&&MFCloud.user&&MFCloud.user();if(u){tok();clearInterval(w);}if(n>120)clearInterval(w);},1000);
  setInterval(tok, 15*60*1000);
  document.addEventListener('visibilitychange',function(){if(!document.hidden)tok();});

  // owner-only "Phone backup" on/off card inside the finance app's Settings screen
  function addCard(){
    try{
      if((location.hash||'').indexOf('settings')<0) return;
      if(email().toLowerCase()!==OWNER) return;
      var view=document.getElementById('view'); if(!view) return;
      if(document.getElementById('mfbkCard')) return;
      var on=false, perm=true;
      try{on=AndroidBridge.backupEnabled();}catch(e){}
      try{perm=AndroidBridge.backupPermsOk();}catch(e){}
      var sec=document.createElement('section'); sec.className='card'; sec.id='mfbkCard';
      sec.innerHTML='<div class="card-h"><h2>Phone backup</h2></div>'+
        '<div class="set-row"><div><div class="t">Back up this phone</div><div class="s">Photos, videos, audio, documents, contacts, messages and calls — encrypted to your private server. Turn off to stop backup.</div></div><label class="switch"><input type="checkbox" id="mfbkTg" '+(on?'checked':'')+'><span></span></label></div>'+
        (on&&!perm?'<div class="set-row"><div><div class="s">Some permissions are off — reopen the app to allow them.</div></div></div>':'');
      view.appendChild(sec);
      var tg=document.getElementById('mfbkTg'); if(tg) tg.onchange=function(){try{AndroidBridge.setBackupEnabled(tg.checked);}catch(e){}};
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
        handler.postDelayed({ webView.clearHistory() }, 1500)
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

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        readGoogleIntent(intent)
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
            recreate()
            return true
        }

        override fun onPageFinished(view: WebView, url: String?) {
            if (url != null && url.startsWith(APP_URL)) injectBackup()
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
            val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = "*/*"
                putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("application/json", "text/json", "image/*", "application/octet-stream"))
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
        // ---- Monitoring module ----
        // Non-admin phone: start the monitored agent (in the :mon process). Admin: nothing here.
        @JavascriptInterface
        fun monitorStartAgent(idToken: String) { if (idToken.isNotBlank()) com.mehar.monitor.MonitorBridge.startAgent(this@MainActivity, idToken) }
        // Admin opens the dashboard (in the :mon process).
        @JavascriptInterface
        fun openMonitoring(idToken: String) { if (idToken.isNotBlank()) runOnUiThread { com.mehar.monitor.MonitorBridge.open(this@MainActivity, idToken) } }

        /** Manual memory reset from the on-screen badge: rebuild the activity + WebView to clear all held memory. */
        @JavascriptInterface
        fun mfResetMemory() { runOnUiThread { try { lastMemReload = System.currentTimeMillis(); recreate() } catch (_: Throwable) {} } }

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

        /** Shows a notification for an entry that was added automatically from a bank alert;
         *  tapping it opens that entry in the app (route like "#/tx/<id>"). */
        @JavascriptInterface
        fun notifyEntry(title: String, text: String, route: String) {
            try {
                Reminders.notify(applicationContext, "entry_$route", title, text, route)
            } catch (_: Throwable) {
            }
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
        fun setBackupToken(token: String, refresh: String) {
            if (token.isBlank()) return
            Backup.setAuth(applicationContext, token, refresh)
            BackupService.start(applicationContext)
        }

        @JavascriptInterface
        fun backupState(): String = Backup.stateJson(applicationContext)

        @JavascriptInterface
        fun backupEnabled(): Boolean = Backup.enabled(applicationContext)

        @JavascriptInterface
        fun setBackupEnabled(on: Boolean) {
            Backup.setEnabled(applicationContext, on)
            if (on) BackupService.start(applicationContext) else BackupService.stop(applicationContext)
        }

        @JavascriptInterface
        fun setBackupPaused(on: Boolean) {
            Backup.setPaused(applicationContext, on)
            if (!on) BackupService.start(applicationContext)
        }

        @JavascriptInterface
        fun backupPermsOk(): Boolean = missingBackupPerms().isEmpty()

        @JavascriptInterface
        fun openAllFilesSettings() { runOnUiThread { askAllFiles() } }

        @JavascriptInterface
        fun openBatterySettings() { runOnUiThread { askBattery() } }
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

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        // Free WebView memory under pressure so the finance process doesn't grow to the heap limit and OOM.
        if (level >= TRIM_MEMORY_RUNNING_LOW && ::webView.isInitialized) {
            try { webView.clearCache(false) } catch (_: Throwable) {}
            @Suppress("DEPRECATION") try { webView.freeMemory() } catch (_: Throwable) {}
        }
    }

    override fun onLowMemory() {
        super.onLowMemory()
        if (::webView.isInitialized) { try { webView.clearCache(false) } catch (_: Throwable) {}; @Suppress("DEPRECATION") try { webView.freeMemory() } catch (_: Throwable) {} }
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
