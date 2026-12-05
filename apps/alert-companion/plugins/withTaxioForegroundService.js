const fs = require('fs')
const path = require('path')
const { withAndroidManifest, withDangerousMod } = require('expo/config-plugins')

const WORKMANAGER_R8_RULES = `
# Expo SDK 58 / AGP 9: WorkManager + Room instantiate these reflectively.
-keep class * extends androidx.room.RoomDatabase { <init>(); }
-keep class * extends androidx.work.InputMerger { <init>(); }
`.trim()

const KOTLIN_FILES = {
  'TaxioAlertGate.kt': `package be.taxio.operator

// Both push and the watch fallback deliver the same ride; silence only that ride
// on this phone until its original offer window has passed.
object TaxioAlertGate {
  private val mutedUntil = mutableMapOf<String, Long>()

  fun tripKey(bookingId: String, rescueRequestId: String): String? =
    when {
      rescueRequestId.isNotBlank() -> "rescue:" + rescueRequestId
      bookingId.isNotBlank() -> "booking:" + bookingId
      else -> null
    }

  @Synchronized
  fun mute(key: String, expiresAtMs: Long, now: Long = System.currentTimeMillis()) {
    mutedUntil.entries.removeAll { it.value <= now }
    // A small grace period covers stale responses already in flight.
    mutedUntil[key] = maxOf(mutedUntil[key] ?: 0L, now + 30_000L, expiresAtMs + 5000L)
  }

  @Synchronized
  fun isMuted(key: String?, now: Long = System.currentTimeMillis()): Boolean =
    key != null && (mutedUntil[key] ?: 0L) > now
}
`,

  'TaxioPayload.kt': `package be.taxio.operator

import android.content.Intent
import org.json.JSONObject

data class TaxioPayload(
  val title: String,
  val body: String,
  val bookingId: String,
  val rescueRequestId: String,
  val rescueOpportunityId: String,
  val eventType: String,
  val expiresAtMs: Long,
  val deepLink: String,
  val statusUrl: String
) {
  fun writeTo(intent: Intent) {
    intent.putExtra("title", title)
    intent.putExtra("body", body)
    intent.putExtra("booking_id", bookingId)
    intent.putExtra("rescue_request_id", rescueRequestId)
    intent.putExtra("rescue_opportunity_id", rescueOpportunityId)
    intent.putExtra("event_type", eventType)
    intent.putExtra("expires_at_ms", expiresAtMs)
    intent.putExtra("deep_link", deepLink)
    intent.putExtra("status_url", statusUrl)
  }

  companion object {
    private fun parseObject(raw: String?): JSONObject? {
      if (raw.isNullOrBlank()) return null
      return try {
        val parsed = JSONObject(raw)
        if (parsed.optString("taxio_native_alert") == "1") parsed else null
      } catch (_: Exception) {
        null
      }
    }

    fun fromRemoteData(data: Map<String, String>): TaxioPayload? {
      var json: JSONObject? = null

      if (data["taxio_native_alert"] == "1") {
        json = JSONObject()
        data.forEach { (key, value) -> json.put(key, value) }
      }

      if (json == null) {
        json =
          parseObject(data["body"]) ?:
          parseObject(data["dataString"]) ?:
          parseObject(data["data"]) ?:
          parseObject(data["message"])
      }

      if (json == null) return null

      val expiresAtMs = json.optString("expires_at_ms").toLongOrNull() ?: 0L
      if (expiresAtMs <= System.currentTimeMillis()) return null

      return TaxioPayload(
        title = json.optString("title", "🚕 TAXIO TRIP"),
        body = json.optString("body", "Action required — open TAXIO now."),
        bookingId = json.optString("booking_id", ""),
        rescueRequestId = json.optString("rescue_request_id", ""),
        rescueOpportunityId = json.optString("rescue_opportunity_id", ""),
        eventType = json.optString("event_type", ""),
        expiresAtMs = expiresAtMs,
        deepLink = json.optString("deep_link", "https://www.taxio.be/dashboard/company"),
        statusUrl = json.optString("status_url", "")
      )
    }
  }
}
`,

  'TaxioFirebaseMessagingService.kt': `package be.taxio.operator

import android.content.Intent
import android.util.Log
import androidx.core.content.ContextCompat
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

class TaxioFirebaseMessagingService : FirebaseMessagingService() {
  override fun onMessageReceived(remoteMessage: RemoteMessage) {
    if (!TaxioWatchService.isEnabled(this)) return
    val payload = TaxioPayload.fromRemoteData(remoteMessage.data) ?: return

    val requestId = payload.bookingId.ifBlank {
      payload.rescueOpportunityId.ifBlank { "unknown" }
    }

    if (TaxioAlertGate.isMuted(TaxioAlertGate.tripKey(payload.bookingId, payload.rescueRequestId))) return

    Log.i(TAG, "[TAXIO-NATIVE] PUSH_RECEIVED request=" + requestId)

    val intent = Intent(this, TaxioAlertService::class.java)
    payload.writeTo(intent)

    try {
      ContextCompat.startForegroundService(this, intent)
      Log.i(TAG, "[TAXIO-NATIVE] FGS_START_REQUESTED request=" + requestId)
    } catch (error: Exception) {
      Log.e(TAG, "[TAXIO-NATIVE] FGS_START_FAILED request=" + requestId, error)
    }
  }

  override fun onNewToken(token: String) {
    super.onNewToken(token)
    // Never log the token itself.
    Log.i(TAG, "[TAXIO-NATIVE] FCM_TOKEN_REFRESHED")
  }

  companion object {
    private const val TAG = "TaxioNative"
  }
}
`,

  'TaxioAlertService.kt': `package be.taxio.operator

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.SystemClock
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import android.provider.Settings
import android.util.Log
import androidx.core.app.NotificationCompat
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.TimeUnit

class TaxioAlertService : Service() {
  private var poller: ScheduledExecutorService? = null
  private val handler = Handler(Looper.getMainLooper())
  private var expiryRunnable: Runnable? = null
  private var activeRequestId: String = "unknown"
  private var activeKey: String? = null
  private var alertStartId: Int? = null
  private var startedAtElapsedMs = 0L
  private var lastSystemChimeAtElapsedMs = 0L
  private var activeExpiryMs = 0L
  private var activeNotification: android.app.Notification? = null
  private var offerPlayer: MediaPlayer? = null
  private var confirmationTimeout: Runnable? = null
  private var offerVibrator: Vibrator? = null
  private var localSoundFailed = false

  override fun onCreate() {
    super.onCreate()
    runningService = this
    ensureChannel(this)
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent == null) {
      stopSelf()
      return START_NOT_STICKY
    }

    val expiresAtMs = intent.getLongExtra("expires_at_ms", 0L)
    val title = intent.getStringExtra("title") ?: "🚕 TAXIO TRIP"
    val body = intent.getStringExtra("body") ?: "Action required — open TAXIO now."
    val statusUrl = intent.getStringExtra("status_url") ?: ""
    val bookingId = intent.getStringExtra("booking_id") ?: ""
    val rescueRequestId = intent.getStringExtra("rescue_request_id") ?: ""
    val rescueOpportunityId = intent.getStringExtra("rescue_opportunity_id") ?: ""
    val key = TaxioAlertGate.tripKey(bookingId, rescueRequestId)
      ?: intent.getStringExtra("watch_key")
    if (!TaxioWatchService.isEnabled(this) || expiresAtMs <= System.currentTimeMillis() || TaxioAlertGate.isMuted(key)) {
      // A stale request can reach the service between the sender's check and
      // onStartCommand. Do not interrupt a different alert already ringing.
      if (alertStartId == null) {
        startForeground(NOTIFICATION_ID, buildNotification("TAXIO", "", silent = true))
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf(startId)
      }
      return START_NOT_STICKY
    }

    if (key != null && key == activeKey && alertStartId != null) return START_NOT_STICKY
    if (alertStartId != null) stopForeground(STOP_FOREGROUND_REMOVE)

    stopAlertResources()
    activeRequestId = bookingId.ifBlank { rescueOpportunityId.ifBlank { "test" } }
    activeKey = key
    alertStartId = startId

    val notification = buildNotification(title, body)
    startForeground(NOTIFICATION_ID, notification)
    startedAtElapsedMs = SystemClock.elapsedRealtime()
    lastSystemChimeAtElapsedMs = startedAtElapsedMs
    activeExpiryMs = expiresAtMs
    activeNotification = notification
    TaxioTripOverlay.show(this, rescueRequestId.isNotBlank(), expiresAtMs)
    Log.i(TAG, "[TAXIO-NATIVE] FGS_STARTED request=" + activeRequestId)

    val remainingMs = (expiresAtMs - System.currentTimeMillis()).coerceAtLeast(1L)
    expiryRunnable = Runnable { if (alertStartId == startId) finishAlert("expired") }
    handler.postDelayed(expiryRunnable!!, remainingMs)

    if (statusUrl.isNotBlank()) {
      startStatusPolling(statusUrl, startId)
    }

    return START_NOT_STICKY
  }

  private fun buildNotification(title: String, body: String, silent: Boolean = false): android.app.Notification {
    val tapIntent = Intent(this, MainActivity::class.java).apply {
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    }
    val tapPendingIntent = PendingIntent.getActivity(
      this,
      2201,
      tapIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val builder = NotificationCompat.Builder(this, CHANNEL_ID)
      .setSmallIcon(applicationInfo.icon)
      .setContentTitle(title)
      .setContentText(body)
      .setStyle(NotificationCompat.BigTextStyle().bigText(body))
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setCategory(NotificationCompat.CATEGORY_EVENT)
      .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
      .setOngoing(true)
      .setContentIntent(tapPendingIntent)

    if (silent) return builder.setSilent(true).build()

    val publicAlert = NotificationCompat.Builder(this, CHANNEL_ID)
      .setSmallIcon(applicationInfo.icon)
      .setContentTitle("TAXIO")
      .setContentText("New trip offer")
      .setContentIntent(tapPendingIntent)
      .build()
    builder
      .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
      .setPublicVersion(publicAlert)
      .addAction(0, "Open TAXIO", tapPendingIntent)
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
      builder.setSound(alertSound(this)).setVibrate(ALERT_VIBRATION)
    }
    return builder.build()
  }

  private fun startStatusPolling(statusUrl: String, runningStartId: Int) {
    poller = Executors.newSingleThreadScheduledExecutor()
    poller?.scheduleAtFixedRate({
      try {
        val connection = URL(statusUrl).openConnection() as HttpURLConnection
        connection.requestMethod = "GET"
        connection.connectTimeout = 1800
        connection.readTimeout = 1800
        connection.setRequestProperty("Accept", "application/json")

        val code = connection.responseCode
        if (code in 200..299) {
          val body = connection.inputStream.bufferedReader().use { it.readText() }
          val json = JSONObject(body)
          if (!json.optBoolean("active", true)) {
            handler.post { if (alertStartId == runningStartId) finishAlert(json.optString("state", "inactive")) }
          } else if (json.optBoolean("active", false)) {
            handler.post { if (alertStartId == runningStartId) continueIfPending() }
          }
        }
        connection.disconnect()
      } catch (_: Exception) {
        // Network loss must never silence an actionable request.
        // Local expires_at remains the hard stop.
      }
    }, 800, 2000, TimeUnit.MILLISECONDS)
  }

  // Every renewal comes from a fresh server confirmation of this exact offer.
  // The hard deadline and the shorter freshness watchdog both stop local effects.
  private fun continueIfPending() {
    val notification = activeNotification ?: return
    val manager = getSystemService(NotificationManager::class.java)
    if (!offerEffectsAllowed(manager)) {
      stopOfferEffects()
      return
    }
    val now = SystemClock.elapsedRealtime()
    if (now - startedAtElapsedMs < INITIAL_CHIME_MS) return

    if (!localSoundFailed && canPlayLocalOffer(manager)) {
      if (now - lastSystemChimeAtElapsedMs < INITIAL_CHIME_MS) return
      if (offerPlayer != null || startOfferLoop(manager)) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            manager.getNotificationChannel(CHANNEL_ID)?.shouldVibrate() != true) {
          stopOfferVibration()
        }
        renewConfirmationTimeout()
        return
      }
    }
    stopOfferEffects()
    if (now - lastSystemChimeAtElapsedMs < SYSTEM_REPEAT_MS) return
    lastSystemChimeAtElapsedMs = now
    try {
      // DND and driver-selected sounds or vibration are handled by Android here.
      manager.notify(NOTIFICATION_ID, notification)
      Log.i(TAG, "[TAXIO-NATIVE] OFFER_REMINDER_SYSTEM request=" + activeRequestId)
    } catch (_: SecurityException) {
      // The driver can revoke notifications between the check and delivery.
    }
  }

  private fun offerEffectsAllowed(manager: NotificationManager): Boolean =
    alertStartId != null && activeExpiryMs > System.currentTimeMillis() &&
      TaxioWatchService.isEnabled(this) && !TaxioAlertGate.isMuted(activeKey) &&
      manager.areNotificationsEnabled() &&
      manager.activeNotifications.any { it.id == NOTIFICATION_ID }

  private fun canPlayLocalOffer(manager: NotificationManager): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
    val channel = manager.getNotificationChannel(CHANNEL_ID) ?: return false
    val audio = getSystemService(AudioManager::class.java)
    // Only the default bundled sound loops locally, on notification volume.
    // In DND or with a custom/silent channel, defer entirely to Android.
    return manager.currentInterruptionFilter == NotificationManager.INTERRUPTION_FILTER_ALL &&
      channel.importance >= NotificationManager.IMPORTANCE_DEFAULT &&
      channel.sound == alertSound(this) &&
      audio.ringerMode == AudioManager.RINGER_MODE_NORMAL &&
      audio.mode == AudioManager.MODE_NORMAL &&
      audio.getStreamVolume(AudioManager.STREAM_NOTIFICATION) > 0
  }

  private fun renewConfirmationTimeout() {
    confirmationTimeout?.let { handler.removeCallbacks(it) }
    val timeout = Runnable { stopOfferEffects() }
    confirmationTimeout = timeout
    handler.postDelayed(timeout, CONFIRMATION_TIMEOUT_MS)
  }

  private fun startOfferLoop(manager: NotificationManager): Boolean {
    val startId = alertStartId
    val player = MediaPlayer()
    offerPlayer = player
    try {
      player.setAudioAttributes(offerAudioAttributes())
      player.setDataSource(this, alertSound(this))
      player.isLooping = true
      player.setOnPreparedListener {
        if (offerPlayer === it) {
          if (alertStartId != startId || !offerEffectsAllowed(manager) || !canPlayLocalOffer(manager)) {
            stopOfferEffects()
          } else {
            try {
              it.start()
              startOfferVibration(manager)
              Log.i(TAG, "[TAXIO-NATIVE] OFFER_LOOP_STARTED request=" + activeRequestId)
            } catch (_: IllegalStateException) {
              localSoundFailed = true
              stopOfferEffects()
            }
          }
        }
      }
      player.setOnErrorListener { failed, _, _ ->
        if (offerPlayer === failed) {
          localSoundFailed = true
          stopOfferEffects()
        }
        true
      }
      player.prepareAsync()
      return true
    } catch (_: Exception) {
      localSoundFailed = true
      stopOfferEffects()
      return false
    }
  }

  @Suppress("DEPRECATION")
  private fun startOfferVibration(manager: NotificationManager) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val channel = manager.getNotificationChannel(CHANNEL_ID) ?: return
    if (!channel.shouldVibrate()) return
    val vibrator = getSystemService(Vibrator::class.java) ?: return
    if (!vibrator.hasVibrator()) return
    val effect = VibrationEffect.createWaveform(OFFER_VIBRATION, 0)
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        vibrator.vibrate(effect, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_NOTIFICATION))
      } else {
        vibrator.vibrate(effect, offerAudioAttributes())
      }
      offerVibrator = vibrator
    } catch (_: SecurityException) {
      // Audio remains available if vibration is disallowed.
    }
  }

  private fun stopOfferEffects() {
    confirmationTimeout?.let { handler.removeCallbacks(it) }
    confirmationTimeout = null
    val player = offerPlayer
    offerPlayer = null
    player?.release()
    stopOfferVibration()
  }

  private fun stopOfferVibration() {
    val vibrator = offerVibrator
    offerVibrator = null
    vibrator?.cancel()
  }

  private fun finishAlert(reason: String) {
    Log.i(TAG, "[TAXIO-NATIVE] ALERT_STOPPED request=" + activeRequestId + " reason=" + reason)
    stopAlertResources()
    activeKey = null
    alertStartId = null
    stopForeground(STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  private fun stopAlertResources() {
    activeNotification = null
    localSoundFailed = false
    stopOfferEffects()
    TaxioTripOverlay.hide()
    expiryRunnable?.let { handler.removeCallbacks(it) }
    expiryRunnable = null

    poller?.shutdownNow()
    poller = null
  }

  override fun onDestroy() {
    if (runningService === this) runningService = null
    stopAlertResources()
    try {
      val manager = getSystemService(NotificationManager::class.java)
      manager.cancel(NOTIFICATION_ID)
    } catch (_: Exception) {
    }
    super.onDestroy()
  }

  override fun onBind(intent: Intent?): IBinder? = null

  companion object {
    private const val TAG = "TaxioNative"
    // Android preserves old channel settings; the old channel was intentionally silent.
    private const val CHANNEL_ID = "taxio-incoming-trips-v2"
    private const val INITIAL_CHIME_MS = 2500L
    private const val SYSTEM_REPEAT_MS = 5000L
    private const val CONFIRMATION_TIMEOUT_MS = 8000L
    private val ALERT_VIBRATION = longArrayOf(0, 400, 180, 400, 180, 700)
    private val OFFER_VIBRATION = longArrayOf(0, 400, 180, 400, 180, 700, 900)

    private fun offerAudioAttributes() = AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_NOTIFICATION_EVENT)
      .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
      .build()
    private const val NOTIFICATION_ID = 49049
    // Service callbacks and scoped stop requests are serialized on the UI looper.
    private var runningService: TaxioAlertService? = null

    private fun alertSound(context: Context): Uri =
      Uri.parse("android.resource://" + context.packageName + "/raw/taxio_incoming_trip")

    private fun ensureChannel(context: Context) {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
      val manager = context.getSystemService(NotificationManager::class.java)
      if (manager.getNotificationChannel(CHANNEL_ID) != null) return
      val channel = NotificationChannel(
        CHANNEL_ID, "Incoming taxi trips", NotificationManager.IMPORTANCE_HIGH
      ).apply {
        description = "Time-sensitive direct bookings and Rescue offers"
        setSound(alertSound(context), offerAudioAttributes())
        vibrationPattern = ALERT_VIBRATION
        enableVibration(true)
        lockscreenVisibility = android.app.Notification.VISIBILITY_PRIVATE
      }
      manager.createNotificationChannel(channel)
    }

    fun openTripAlertSettings(activity: android.app.Activity) {
      val details = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + activity.packageName))
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
        activity.startActivity(details)
        return
      }
      ensureChannel(activity)
      try {
        activity.startActivity(Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS).apply {
          putExtra(Settings.EXTRA_APP_PACKAGE, activity.packageName)
          putExtra(Settings.EXTRA_CHANNEL_ID, CHANNEL_ID)
        })
      } catch (_: android.content.ActivityNotFoundException) {
        activity.startActivity(details)
      }
    }

    fun overlayAllowedInCurrentMode(context: Context): Boolean {
      val manager = context.getSystemService(NotificationManager::class.java)
      return when (manager.currentInterruptionFilter) {
        NotificationManager.INTERRUPTION_FILTER_ALL -> true
        NotificationManager.INTERRUPTION_FILTER_PRIORITY ->
          Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            manager.getNotificationChannel(CHANNEL_ID)?.canBypassDnd() == true
        else -> false
      }
    }

    fun confirmMatching(key: String) {
      Handler(Looper.getMainLooper()).post {
        val service = runningService
        if (service != null && service.activeKey == key) service.continueIfPending()
      }
    }

    fun stopMatching(key: String, reason: String) {
      Handler(Looper.getMainLooper()).post {
        val service = runningService
        if (service != null && service.activeKey == key) service.finishAlert(reason)
      }
    }
  }
}
`,

  'TaxioWatchService.kt': `package be.taxio.operator

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.nio.charset.StandardCharsets
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.TimeUnit

class TaxioWatchService : Service() {
  private var poller: ScheduledExecutorService? = null
  private var wakeLock: PowerManager.WakeLock? = null
  @Volatile private var running = false
  @Volatile private var watchToken: String = ""
  private var activeAlertKey: String? = null
  private var activeTripKey: String? = null

  override fun onCreate() {
    super.onCreate()
    ensureChannel()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    watchToken = readToken(this)
    startForeground(WATCH_NOTIFICATION_ID, buildWatchNotification())
    if (watchToken.isBlank() || !isEnabled(this)) {
      stopForeground(STOP_FOREGROUND_REMOVE)
      stopSelf()
      return START_NOT_STICKY
    }

    running = true
    acquireWakeLock()
    startPolling()
    Log.i(TAG, "[TAXIO-WATCH] WATCH_STARTED")

    return START_STICKY
  }

  private fun ensureChannel() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = getSystemService(NotificationManager::class.java)
    val channel = NotificationChannel(
      WATCH_CHANNEL_ID,
      "TAXIO trip monitoring",
      NotificationManager.IMPORTANCE_LOW
    ).apply {
      description = "Keeps TAXIO trip monitoring active while the driver is connected."
      setSound(null, null)
      enableVibration(false)
      lockscreenVisibility = android.app.Notification.VISIBILITY_PRIVATE
    }
    manager.createNotificationChannel(channel)
  }

  private fun buildWatchNotification(): android.app.Notification {
    val launchIntent = packageManager.getLaunchIntentForPackage(packageName)
      ?: Intent(this, MainActivity::class.java)
    launchIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)

    val pending = PendingIntent.getActivity(
      this,
      49048,
      launchIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    return NotificationCompat.Builder(this, WATCH_CHANNEL_ID)
      .setSmallIcon(applicationInfo.icon)
      .setContentTitle("TAXIO alerts active")
      .setContentText("Monitoring Company A and Rescue requests")
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setContentIntent(pending)
      .build()
  }

  private fun acquireWakeLock() {
    if (wakeLock?.isHeld == true) return
    val pm = getSystemService(POWER_SERVICE) as PowerManager
    wakeLock = pm.newWakeLock(
      PowerManager.PARTIAL_WAKE_LOCK,
      packageName + ":taxio-watch"
    ).apply {
      setReferenceCounted(false)
      acquire()
    }
  }

  private fun startPolling() {
    if (poller != null) return

    val executor = Executors.newSingleThreadScheduledExecutor()
    poller = executor
    var failures = 0
    fun schedule(delaySeconds: Long) {
      if (!running || executor.isShutdown) return
      try {
        executor.schedule(Runnable {
          if (running && isEnabled(this)) {
            var ringing = false
            try {
              ringing = pollOnce()
              failures = 0
            } catch (error: Exception) {
              failures = (failures + 1).coerceAtMost(3)
              Log.w(TAG, "[TAXIO-WATCH] POLL_ERROR " + error.javaClass.simpleName)
            }
            schedule(nextPollSeconds(ringing, failures))
          } else if (running) {
            schedule(nextPollSeconds(false, 0))
          }
        }, delaySeconds, TimeUnit.SECONDS)
      } catch (_: java.util.concurrent.RejectedExecutionException) {
        // A pause or sign-out shut down the executor while this poll completed.
      }
    }
    schedule(0)
  }

  private fun pollOnce(): Boolean {
    val polledToken = watchToken
    val encoded = URLEncoder.encode(polledToken, StandardCharsets.UTF_8.toString())
    val url = URL("https://www.taxio.be/api/native-alert-poll?token=" + encoded)
    val connection = url.openConnection() as HttpURLConnection
    connection.requestMethod = "GET"
    connection.connectTimeout = 2200
    connection.readTimeout = 2200
    connection.setRequestProperty("Accept", "application/json")
    connection.setRequestProperty("Cache-Control", "no-store")

    val raw = try {
      val code = connection.responseCode
      if (code !in 200..299) throw java.io.IOException("HTTP " + code)
      connection.inputStream.bufferedReader().use { it.readText() }
    } finally {
      connection.disconnect()
    }

    val root = JSONObject(raw)
    if (!running || !isEnabled(this) || polledToken != readToken(this)) return false
    if (!root.optBoolean("active", false)) {
      clearActiveAlert()
      return false
    }

    val alert = root.optJSONObject("alert") ?: return false
    val key = alert.optString("key", "")
    if (key.isBlank()) return false

    val tripKey = TaxioAlertGate.tripKey(alert.optString("booking_id"), alert.optString("rescue_request_id")) ?: key
    if (alert.optLong("expires_at_ms", 0L) <= System.currentTimeMillis() || TaxioAlertGate.isMuted(tripKey)) return false
    if (key == activeAlertKey) {
      TaxioAlertService.confirmMatching(tripKey)
      return true
    }

    val alertIntent = Intent(this, TaxioAlertService::class.java).apply {
      putExtra("title", alert.optString("title", "🚕 TAXIO TRIP"))
      putExtra("body", alert.optString("body", "Action required — open TAXIO now."))
      putExtra("booking_id", alert.optString("booking_id", ""))
      putExtra("rescue_request_id", alert.optString("rescue_request_id", ""))
      putExtra("rescue_opportunity_id", alert.optString("rescue_opportunity_id", ""))
      putExtra("event_type", alert.optString("event_type", ""))
      putExtra("expires_at_ms", alert.optLong("expires_at_ms", 0L))
      putExtra("deep_link", alert.optString("deep_link", "https://www.taxio.be/dashboard/company"))
      putExtra("status_url", "")
      putExtra("watch_key", key)
    }

    ContextCompat.startForegroundService(this, alertIntent)
    activeAlertKey = key
    activeTripKey = tripKey
    Log.i(TAG, "[TAXIO-WATCH] ALERT_STARTED key=" + key)
    return true
  }

  private fun clearActiveAlert() {
    if (activeAlertKey == null) return
    activeTripKey?.let { TaxioAlertService.stopMatching(it, "watch_inactive") }
    Log.i(TAG, "[TAXIO-WATCH] ALERT_CLEARED key=" + activeAlertKey)
    activeAlertKey = null
    activeTripKey = null
  }

  override fun onDestroy() {
    running = false
    poller?.shutdownNow()
    poller = null
    clearActiveAlert()

    try {
      wakeLock?.let { if (it.isHeld) it.release() }
    } catch (_: Exception) {
    }
    wakeLock = null

    super.onDestroy()
  }

  override fun onBind(intent: Intent?): IBinder? = null

  companion object {
    private const val TAG = "TaxioWatch"
    private const val WATCH_CHANNEL_ID = "taxio-watch-v1"
    private const val WATCH_NOTIFICATION_ID = 49048
    private const val PREFS = "taxio-watch"
    private const val KEY_TOKEN = "watch-token"
    private const val KEY_ENABLED = "background-alerts-enabled"

    fun isEnabled(context: Context): Boolean =
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(KEY_ENABLED, true)

    fun setEnabled(context: Context, enabled: Boolean) {
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(KEY_ENABLED, enabled).apply()
    }

    fun readToken(context: Context): String =
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_TOKEN, "").orEmpty()

    fun writeToken(context: Context, token: String?) {
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY_TOKEN, token).apply()
    }

    internal fun nextPollSeconds(ringing: Boolean, failures: Int): Long =
      when (failures) {
        0 -> if (ringing) 3L else 4L
        1 -> 6L
        2 -> 12L
        else -> 24L
      }
  }
}
`,

  'TaxioPagerModule.kt': `package be.taxio.operator

import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager
import com.facebook.react.ReactPackage

class TaxioPagerModule(
  private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {
  override fun getName(): String = "TaxioPager"

  @ReactMethod
  fun openTripAlertSettings(promise: Promise) {
    val activity = reactContext.currentActivity
    if (activity == null) {
      promise.reject("TAXIO_ALERT_SETTINGS", "Open TAXIO to change your alert settings.")
      return
    }
    activity.runOnUiThread {
      try {
        TaxioAlertService.openTripAlertSettings(activity)
        promise.resolve(null)
      } catch (error: Exception) {
        promise.reject("TAXIO_ALERT_SETTINGS", error)
      }
    }
  }

  @ReactMethod
  fun getTripOverlayEnabled(promise: Promise) {
    promise.resolve(TaxioTripOverlay.enabled(reactContext))
  }

  @ReactMethod
  fun setTripOverlayEnabled(enabled: Boolean, promise: Promise) {
    val activity = reactContext.currentActivity
    if (activity == null) {
      promise.reject("TAXIO_OVERLAY", "Open TAXIO to change trip pop-ups.")
      return
    }
    activity.runOnUiThread {
      try {
        TaxioTripOverlay.setEnabled(reactContext, enabled)
        if (enabled && !Settings.canDrawOverlays(reactContext)) {
          activity.startActivity(Intent(
            Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
            Uri.parse("package:" + reactContext.packageName)
          ))
        }
        promise.resolve(TaxioTripOverlay.enabled(reactContext))
      } catch (error: Exception) {
        TaxioTripOverlay.setEnabled(reactContext, false)
        promise.reject("TAXIO_OVERLAY", error)
      }
    }
  }

  @ReactMethod
  fun startWatch(token: String) {
    val cleaned = token.trim()
    if (cleaned.isBlank()) return

    TaxioWatchService.writeToken(reactContext, cleaned)
    if (TaxioWatchService.isEnabled(reactContext)) resumeWatch()
  }

  private fun resumeWatch() {
    ContextCompat.startForegroundService(reactContext, Intent(reactContext, TaxioWatchService::class.java))
  }

  @ReactMethod
  fun getBackgroundAlertsEnabled(promise: Promise) {
    promise.resolve(TaxioWatchService.isEnabled(reactContext))
  }

  @ReactMethod
  fun setBackgroundAlertsEnabled(enabled: Boolean, promise: Promise) {
    if (enabled && TaxioWatchService.readToken(reactContext).isBlank()) {
      promise.reject("TAXIO_NO_WATCH", "Sign in again before resuming background alerts.")
      return
    }
    val previous = TaxioWatchService.isEnabled(reactContext)
    TaxioWatchService.setEnabled(reactContext, enabled)
    try {
      if (enabled) resumeWatch() else stopAlertServices()
      promise.resolve(enabled)
    } catch (error: Exception) {
      TaxioWatchService.setEnabled(reactContext, previous)
      promise.reject("TAXIO_WATCH", error)
    }
  }

  @ReactMethod
  fun silenceOffer(kind: String, id: String, expiresAtMs: Double) {
    if (id.isBlank() || !expiresAtMs.isFinite() || (kind != "booking" && kind != "rescue")) return
    val key = kind + ":" + id
    TaxioAlertGate.mute(key, expiresAtMs.toLong())
    TaxioAlertService.stopMatching(key, "driver_responded")
  }

  @ReactMethod
  fun stopWatch() {
    TaxioWatchService.writeToken(reactContext, null)
    stopAlertServices()
  }

  private fun stopAlertServices() {
    reactContext.stopService(Intent(reactContext, TaxioWatchService::class.java))
    reactContext.stopService(Intent(reactContext, TaxioAlertService::class.java))
  }
}

class TaxioPagerPackage : ReactPackage {
  override fun createNativeModules(
    reactContext: ReactApplicationContext
  ): List<NativeModule> = listOf(TaxioPagerModule(reactContext))

  override fun createViewManagers(
    reactContext: ReactApplicationContext
  ): List<ViewManager<*, *>> = emptyList()
}
`,

  'TaxioOpenPwaActivity.kt': `package be.taxio.operator

import android.app.Activity
import android.app.AlertDialog
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle

class TaxioOpenPwaActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    stopService(Intent(this, TaxioAlertService::class.java))

    val dashboard = Uri.parse("https://www.taxio.be/dashboard/company")
    val requested = intent.getStringExtra("deep_link")?.let(Uri::parse)
    val target = requested?.takeIf {
      it.scheme == dashboard.scheme && it.encodedAuthority == dashboard.encodedAuthority &&
        it.encodedPath == dashboard.encodedPath
    } ?: dashboard

    val openTrip = Intent(Intent.ACTION_VIEW, target).apply {
      addCategory(Intent.CATEGORY_BROWSABLE)
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    // Resolve the actual trip URL to a Chrome-installed web app. A home-screen
    // shortcut that only opens a browser does not have a WebAPK package.
    val webApk = packageManager.queryIntentActivities(openTrip, PackageManager.MATCH_DEFAULT_ONLY)
      .firstOrNull { it.activityInfo.packageName.startsWith("org.chromium.webapk.") }
    if (webApk != null) {
      openTrip.setPackage(webApk.activityInfo.packageName)
      try {
        startActivity(openTrip)
        finish()
        return
      } catch (_: ActivityNotFoundException) {
        // The PWA may have been removed between resolving and opening it.
      }
    }

    AlertDialog.Builder(this)
      .setTitle("Install the TAXIO dashboard")
      .setMessage("Open www.taxio.be/dashboard/company in Chrome and choose Install app. Open TAXIO once from its home-screen icon and sign in, then tap your next trip alert.")
      .setPositiveButton(android.R.string.ok) { _, _ -> finish() }
      .setOnCancelListener { finish() }
      .show()
  }
}
`,
}

function ensurePermission(manifest, permissionName) {
  const permissions = manifest['uses-permission'] || (manifest['uses-permission'] = [])
  if (!permissions.some((item) => item?.$?.['android:name'] === permissionName)) {
    permissions.push({ $: { 'android:name': permissionName } })
  }
}

function withTaxioNativeSources(config) {
  return withDangerousMod(config, [
    'android',
    async (config) => {
      const androidRoot = config.modRequest.platformProjectRoot
      const sourceDir = path.join(androidRoot, 'app', 'src', 'main', 'java', 'be', 'taxio', 'operator')
      fs.mkdirSync(sourceDir, { recursive: true })

      for (const [name, content] of Object.entries(KOTLIN_FILES)) {
        fs.writeFileSync(path.join(sourceDir, name), content, 'utf8')
      }

      fs.copyFileSync(path.resolve(__dirname, 'android/TaxioTripOverlay.kt'), path.join(sourceDir, 'TaxioTripOverlay.kt'))
      const mainActivity = path.join(sourceDir, 'MainActivity.kt')
      let activitySource = fs.readFileSync(mainActivity, 'utf8')
      if (!activitySource.includes('TaxioTripOverlay.setAppVisible')) {
        const marker = /class MainActivity\s*:\s*ReactActivity\(\)\s*\{/
        if (!marker.test(activitySource)) throw new Error('Could not locate MainActivity class for TAXIO offer overlay')
        activitySource = activitySource.replace(marker, (match) => match + `
  override fun onResume() {
    super.onResume()
    TaxioTripOverlay.setAppVisible(true)
  }

  override fun onPause() {
    TaxioTripOverlay.setAppVisible(false)
    super.onPause()
  }
`)
        fs.writeFileSync(mainActivity, activitySource, 'utf8')
      }

      const rawRes = path.join(androidRoot, 'app', 'src', 'main', 'res', 'raw')
      fs.mkdirSync(rawRes, { recursive: true })
      fs.copyFileSync(path.resolve(__dirname, '../assets/taxio_incoming_trip.ogg'), path.join(rawRes, 'taxio_incoming_trip.ogg'))

      const mainApplication = path.join(sourceDir, 'MainApplication.kt')
      let mainSource = fs.readFileSync(mainApplication, 'utf8')
      if (!mainSource.includes('TaxioPagerPackage()')) {
        const marker = 'PackageList(this).packages.apply {'
        if (!mainSource.includes(marker)) {
          throw new Error('Could not locate React Native package list in MainApplication.kt')
        }
        mainSource = mainSource.replace(
          marker,
          marker + '\n          add(TaxioPagerPackage())'
        )
        fs.writeFileSync(mainApplication, mainSource, 'utf8')
      }

      const appBuild = path.join(androidRoot, 'app', 'build.gradle')
      let gradle = fs.readFileSync(appBuild, 'utf8')
      const firebaseMessagingDependency = "implementation 'com.google.firebase:firebase-messaging:25.0.1'"
      if (!gradle.includes(firebaseMessagingDependency)) {
        gradle = gradle.replace(
          /dependencies\s*\{/,
          `dependencies {\n    ${firebaseMessagingDependency}`
        )
        fs.writeFileSync(appBuild, gradle, 'utf8')
      }

      const proguard = path.join(androidRoot, 'app', 'proguard-rules.pro')
      let existing = fs.existsSync(proguard) ? fs.readFileSync(proguard, 'utf8') : ''
      if (!existing.includes('-keep class * extends androidx.room.RoomDatabase { <init>(); }')) {
        existing = `${existing.trimEnd()}\n\n${WORKMANAGER_R8_RULES}\n`
      }
      if (!existing.includes('-keep class be.taxio.operator.TaxioFirebaseMessagingService')) {
        existing += `
# TAXIO native pager services are instantiated by Android/FCM.
-keep class be.taxio.operator.TaxioFirebaseMessagingService { *; }
-keep class be.taxio.operator.TaxioAlertService { *; }
-keep class be.taxio.operator.TaxioWatchService { *; }
-keep class be.taxio.operator.TaxioPagerModule { *; }
-keep class be.taxio.operator.TaxioPagerPackage { *; }
-keep class be.taxio.operator.TaxioOpenPwaActivity { *; }
`
      }
      fs.writeFileSync(proguard, existing, 'utf8')

      return config
    },
  ])
}

module.exports = function withTaxioNativePager(config) {
  config = withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest
    manifest.$ = manifest.$ || {}
    manifest.$['xmlns:tools'] = manifest.$['xmlns:tools'] || 'http://schemas.android.com/tools'

    ensurePermission(manifest, 'android.permission.SYSTEM_ALERT_WINDOW')
    ensurePermission(manifest, 'android.permission.WAKE_LOCK')
    ensurePermission(manifest, 'android.permission.FOREGROUND_SERVICE')
    ensurePermission(manifest, 'android.permission.FOREGROUND_SERVICE_SPECIAL_USE')

    const queries = manifest.queries || (manifest.queries = [])
    const hasHttpsViewQuery = queries.some((entry) =>
      (entry?.intent || []).some((item) =>
        (item?.action || []).some((a) => a?.$?.['android:name'] === 'android.intent.action.VIEW') &&
        (item?.data || []).some((d) => d?.$?.['android:scheme'] === 'https')
      )
    )
    if (!hasHttpsViewQuery) {
      queries.push({
        intent: [{
          action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
          category: [{ $: { 'android:name': 'android.intent.category.BROWSABLE' } }],
          data: [{ $: { 'android:scheme': 'https' } }],
        }],
      })
    }

    const application = manifest.application?.[0]
    if (!application) return config

    const services = application.service || (application.service = [])

    // Expo remains responsible for permission + ExpoPushToken creation, but
    // TAXIO's native FCM service owns message delivery so no React Native
    // cold-start is required before ringing.
    if (!services.some((item) => item?.$?.['android:name'] === 'expo.modules.notifications.service.ExpoFirebaseMessagingService')) {
      services.push({
        $: {
          'android:name': 'expo.modules.notifications.service.ExpoFirebaseMessagingService',
          'tools:node': 'remove',
        },
      })
    }

    services.push({
      $: {
        'android:name': '.TaxioFirebaseMessagingService',
        'android:exported': 'false',
      },
      'intent-filter': [
        {
          $: { 'android:priority': '100' },
          action: [{ $: { 'android:name': 'com.google.firebase.MESSAGING_EVENT' } }],
        },
      ],
    })

    services.push({
      $: {
        'android:name': '.TaxioAlertService',
        'android:exported': 'false',
        'android:foregroundServiceType': 'specialUse',
      },
      property: [
        {
          $: {
            'android:name': 'android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE',
            'android:value': 'Urgent taxi dispatch pager during a server-authoritative response window.',
          },
        },
      ],
    })

    services.push({
      $: {
        'android:name': '.TaxioWatchService',
        'android:exported': 'false',
        'android:foregroundServiceType': 'specialUse',
        'android:stopWithTask': 'false',
      },
      property: [
        {
          $: {
            'android:name': 'android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE',
            'android:value': 'Continuous taxi dispatch monitoring while the driver is connected.',
          },
        },
      ],
    })

    const activities = application.activity || (application.activity = [])
    activities.push({
      $: {
        'android:name': '.TaxioOpenPwaActivity',
        'android:exported': 'false',
        'android:excludeFromRecents': 'true',
        'android:theme': '@android:style/Theme.Material.Light.Dialog.NoActionBar',
      },
    })

    return config
  })

  return withTaxioNativeSources(config)
}
