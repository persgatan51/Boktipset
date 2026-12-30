package se.persgatan.boktipset

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.WindowInsets
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout

/**
 * Appen visar webbappen (GitHub Pages). Länkar till andra sidor (Libris, Google Books …)
 * öppnas i webbläsaren eller rätt app på telefonen.
 */
class MainActivity : Activity() {

    companion object {
        const val START_URL = "https://persgatan51.github.io/Boktipset/"
        const val HOST = "persgatan51.github.io"
        const val PATH = "/Boktipset"

        fun isOurPage(uri: Uri?): Boolean {
            if (uri == null || uri.scheme != "https" || uri.host != HOST) return false
            val p = uri.path ?: return false
            return p.equals(PATH, true) || p.startsWith("$PATH/", true)
        }
    }

    private lateinit var web: WebView

    // Utan nät: först sidan från cachen, annars en egen sida med "Försök igen".
    // 0 = vanlig laddning, 1 = cachen provas, 2 = sidan utan nät visas.
    private var fallback = 0
    private var cacheLoading = false
    private var pageError = false
    private val restarts = ArrayDeque<Long>()

    private fun loadStart() {
        fallback = 0
        web.settings.cacheMode = WebSettings.LOAD_DEFAULT
        // no-cache: sidan hämtas färsk vid start (GitHub Pages cachar annars i upp till 10 min).
        web.loadUrl(START_URL, mapOf("Cache-Control" to "no-cache"))
    }

    private fun offlineHtml(
        title: String = "Ingen anslutning",
        text: String = "Boktipset behöver internet första gången. Kontrollera wifi eller mobildata.",
        icon: String = "📡"
    ) = """<!doctype html><html lang="sv"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>$title</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0c0b0a;color:#eee8dc;
font-family:system-ui,sans-serif;text-align:center;padding:24px;box-sizing:border-box}h1{font-size:1.3rem}p{color:#a39d92}
a{display:inline-block;margin-top:16px;padding:12px 22px;border-radius:999px;background:#e3a94e;color:#0c0b0a;text-decoration:none;font-weight:600}</style>
</head><body><main><div style="font-size:3rem">$icon</div><h1>$title</h1>
<p>$text</p>
<a href="$START_URL">Försök igen</a></main></body></html>"""

    @SuppressLint("SetJavaScriptEnabled")
    private fun createWebView(): WebView {
        val w = WebView(this)
        w.setBackgroundColor(Color.parseColor("#0c0b0a"))
        w.settings.javaScriptEnabled = true
        w.settings.domStorageEnabled = true
        w.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val uri = request.url
                if (isOurPage(uri)) {
                    if (fallback == 2) { loadStart(); return true }
                    return false
                }
                try { startActivity(Intent(Intent.ACTION_VIEW, uri)) } catch (_: Exception) {}
                return true
            }

            override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
                pageError = false
                if (fallback == 1) cacheLoading = true
                super.onPageStarted(view, url, favicon)
            }

            override fun onPageFinished(view: WebView, url: String?) {
                if (cacheLoading) {
                    cacheLoading = false
                    view.settings.cacheMode = WebSettings.LOAD_DEFAULT
                    if (!pageError && isOurPage(url?.let { Uri.parse(it) })) fallback = 0
                }
                super.onPageFinished(view, url)
            }

            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (!request.isForMainFrame || !isOurPage(request.url)) return
                pageError = true
                if (fallback == 0) {
                    fallback = 1
                    view.settings.cacheMode = WebSettings.LOAD_CACHE_ELSE_NETWORK
                    view.post { view.loadUrl(START_URL) }
                } else {
                    fallback = 2
                    cacheLoading = false
                    view.settings.cacheMode = WebSettings.LOAD_DEFAULT
                    view.post { view.loadDataWithBaseURL(null, offlineHtml(), "text/html", "utf-8", null) }
                }
            }

            // Systemet kan stänga WebViews renderare (t.ex. vid ont om minne). Utan detta dödas hela appen.
            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                if (view !== web) return true
                (view.parent as? FrameLayout)?.removeView(view)
                try { view.destroy() } catch (_: Exception) {}
                web = createWebView()
                showWeb()
                val now = System.currentTimeMillis()
                while (restarts.isNotEmpty() && now - restarts.first() > 60_000) restarts.removeFirst()
                if (restarts.size >= 2) {
                    restarts.clear()
                    fallback = 2
                    web.loadDataWithBaseURL(null, offlineHtml("Något gick fel",
                        "Sidan stängdes flera gånger i rad. Stäng andra appar och försök igen.", "⚠️"), "text/html", "utf-8", null)
                } else {
                    restarts.addLast(now)
                    loadStart()
                }
                return true
            }
        }
        return w
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        @Suppress("DEPRECATION")
        window.statusBarColor = Color.parseColor("#0c0b0a")
        @Suppress("DEPRECATION")
        window.navigationBarColor = Color.parseColor("#0c0b0a")
        // Ingen halvgenomskinlig platta bakom navigeringsknapparna; bakgrunden är redan mörk.
        if (Build.VERSION.SDK_INT >= 29) window.isNavigationBarContrastEnforced = false
        window.decorView.setBackgroundColor(Color.parseColor("#0c0b0a"))
        web = createWebView()
        showWeb()
        if (savedInstanceState == null || web.restoreState(savedInstanceState) == null) loadStart()
    }

    // Android 15+ ritar appen under status- och navigeringsfältet. Håll sidan innanför dem
    // och krymp den när tangentbordet är uppe. Marginalen måste ligga på en behållare:
    // WebView bryr sig inte om sin egen padding när den ritar sidan.
    private fun showWeb() {
        val root = FrameLayout(this)
        root.addView(web, FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        setContentView(root)
        if (Build.VERSION.SDK_INT < 30) return
        root.setOnApplyWindowInsetsListener { v: View, insets: WindowInsets ->
            val bars = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
            val ime = insets.getInsets(WindowInsets.Type.ime())
            v.setPadding(bars.left, bars.top, bars.right, maxOf(bars.bottom, ime.bottom))
            WindowInsets.CONSUMED
        }
        root.requestApplyInsets()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        web.saveState(outState)
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        // Låt webbappen stänga öppna rutor först (window.__back), annars vanlig bakåt.
        web.evaluateJavascript("(window.__back && window.__back()) ? 'handled' : 'no'") { r ->
            if (r?.contains("handled") != true) {
                if (web.canGoBack()) web.goBack() else finishAfterTransition()
            }
        }
    }
}
