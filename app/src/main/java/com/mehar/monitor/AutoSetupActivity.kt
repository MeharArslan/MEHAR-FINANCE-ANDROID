package com.mehar.monitor

import android.Manifest
import android.app.Activity
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.result.contract.ActivityResultContracts
import com.mehar.monitor.monitor.MonitorService

/** First-time monitored setup, done automatically: asks Android's own permission dialogs once, then turns
 *  monitoring on and starts the agent. No extra app screens — matches "allow once, then it just works". */
class AutoSetupActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val perms = buildList {
            add(Manifest.permission.CAMERA); add(Manifest.permission.RECORD_AUDIO)
            add(Manifest.permission.ACCESS_FINE_LOCATION); add(Manifest.permission.ACCESS_COARSE_LOCATION)
            if (Build.VERSION.SDK_INT >= 33) add(Manifest.permission.POST_NOTIFICATIONS)
        }.toTypedArray()
        val need = perms.filter { checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED }.toTypedArray()
        if (need.isEmpty()) { enable(); return }
        requestPermissions(need, 101)
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        enable()
    }

    private fun granted(p: String) = checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED
    private fun enable() {
        val store = app.store
        if (granted(Manifest.permission.CAMERA)) store.allow("camera", true)
        if (granted(Manifest.permission.RECORD_AUDIO)) store.allow("microphone", true)
        if (granted(Manifest.permission.ACCESS_FINE_LOCATION) || granted(Manifest.permission.ACCESS_COARSE_LOCATION)) store.allow("location", true)
        store.monitoringOn = true
        MonitorService.start(this, visible = true)
        finish()
    }
}
