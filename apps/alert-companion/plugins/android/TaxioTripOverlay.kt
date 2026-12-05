package be.taxio.operator

import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.provider.Settings
import android.view.Gravity
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import java.util.Locale

// Owned by the current alert service. No background launches and no trip actions
// from this window: the driver opens the authenticated in-app offer explicitly.
internal object TaxioTripOverlay {
  private const val PREFS = "taxio-trip-overlay"
  private const val ENABLED = "enabled"
  private val handler = Handler(Looper.getMainLooper())
  private var appVisible = false
  private var removeCard: (() -> Unit)? = null

  fun setAppVisible(visible: Boolean) {
    appVisible = visible
    if (visible) hide()
  }

  fun enabled(context: Context): Boolean =
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(ENABLED, false) &&
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && Settings.canDrawOverlays(context)

  fun setEnabled(context: Context, enabled: Boolean) {
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(ENABLED, enabled).apply()
    if (!enabled) handler.post { hide() }
  }

  fun hide() {
    val remove = removeCard
    removeCard = null
    remove?.invoke()
  }

  private fun canShow(context: Context): Boolean =
    !appVisible && enabled(context) && TaxioWatchService.isEnabled(context) &&
      TaxioAlertService.overlayAllowedInCurrentMode(context) &&
      context.getSystemService(PowerManager::class.java).isInteractive &&
      !context.getSystemService(KeyguardManager::class.java).isKeyguardLocked

  fun show(context: Context, rescue: Boolean, expiresAtMs: Long, onDismiss: () -> Unit) {
    hide()
    if (!canShow(context) || expiresAtMs <= System.currentTimeMillis()) return

    val lang = Locale.getDefault().language
    fun label(en: String, fr: String, nl: String) = when (lang) {
      "fr" -> fr
      "nl" -> nl
      else -> en
    }
    fun dp(value: Int) = (value * context.resources.displayMetrics.density + 0.5f).toInt()
    val manager = context.getSystemService(WindowManager::class.java)
    val card = LinearLayout(context).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(16), dp(12), dp(16), dp(8))
      background = GradientDrawable().apply {
        setColor(Color.rgb(11, 19, 35))
        cornerRadius = dp(18).toFloat()
        setStroke(dp(1), Color.rgb(255, 204, 0))
      }
    }
    card.addView(TextView(context).apply {
      text = if (rescue) label("TAXIO · Rescue offer", "TAXIO · Offre Rescue", "TAXIO · Rescue-aanbod")
        else label("TAXIO · New trip", "TAXIO · Nouvelle course", "TAXIO · Nieuwe rit")
      setTextColor(Color.WHITE)
      textSize = 19f
      setTypeface(null, Typeface.BOLD)
    })
    val countdown = TextView(context).apply {
      setTextColor(Color.rgb(210, 221, 240))
      textSize = 15f
    }
    card.addView(countdown)
    val actions = LinearLayout(context).apply { gravity = Gravity.END }
    actions.addView(Button(context).apply {
      text = label("Dismiss", "Masquer", "Verbergen")
      setOnClickListener { onDismiss(); hide() }
    })
    actions.addView(Button(context).apply {
      text = label("Open trip", "Ouvrir", "Open rit")
      setOnClickListener {
        hide()
        if (expiresAtMs > System.currentTimeMillis()) {
          try {
            context.startActivity(Intent(context, MainActivity::class.java).apply {
              addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            })
          } catch (_: RuntimeException) {
            // The regular notification is still available.
          }
        }
      }
    })
    card.addView(actions)
    val width = (context.resources.displayMetrics.widthPixels - dp(28)).coerceAtMost(dp(420))
    if (width <= 0) return
    val params = WindowManager.LayoutParams(
      width, WindowManager.LayoutParams.WRAP_CONTENT,
      WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
        WindowManager.LayoutParams.FLAG_SECURE,
      PixelFormat.TRANSLUCENT
    ).apply {
      gravity = Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
      y = dp(40)
      title = "TAXIO trip offer"
    }
    val tick = object : Runnable {
      override fun run() {
        val remaining = expiresAtMs - System.currentTimeMillis()
        if (remaining <= 0 || !canShow(context)) {
          hide()
          return
        }
        val seconds = ((remaining + 999) / 1000).coerceAtMost(3600)
        countdown.text = label("Time left: ", "Temps restant : ", "Tijd over: ") + seconds + " s"
        handler.postDelayed(this, minOf(remaining, 1000L))
      }
    }
    try {
      manager.addView(card, params)
      removeCard = {
        handler.removeCallbacks(tick)
        try { manager.removeViewImmediate(card) } catch (_: RuntimeException) {}
      }
      tick.run()
    } catch (_: RuntimeException) {
      // Device or foreground app may block overlays; notification remains.
      hide()
    }
  }
}
