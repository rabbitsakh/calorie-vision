package ru.calorievision.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import org.json.JSONObject;

/**
 * Снимок виджета из JS. В prefs только показ: ккал или слово, вода, наряд, тема.
 * Куки и пароли сюда не пишутся.
 */
@CapacitorPlugin(name = "CvHomeWidget")
public class CvHomeWidgetPlugin extends Plugin {
  private static final String MASCOT_FILE = "cv-widget-mascot.webp";

  @PluginMethod
  public void update(PluginCall call) {
    ContextUpdate(call.getData() == null ? "{}" : call.getData().toString());
    JSObject result = new JSObject();
    result.put("ok", true);
    call.resolve(result);
  }

  @PluginMethod
  public void peekPendingWater(PluginCall call) {
    JSObject result = new JSObject();
    result.put("raw", CvWidgetWater.peekOutbox(getContext()));
    call.resolve(result);
  }

  @PluginMethod
  public void clearPendingWater(PluginCall call) {
    String raw = call.getString("idsJson", "[]");
    CvWidgetWater.clearOutboxIds(getContext(), raw);
    JSObject result = new JSObject();
    result.put("ok", true);
    call.resolve(result);
  }

  private void ContextUpdate(String json) {
    Activity activity = getActivity();
    if (activity == null) return;
    applyUpdate(activity.getApplicationContext(), json);
  }

  public static final class JsBridge {
    private final Activity activity;

    public JsBridge(Activity activity) {
      this.activity = activity;
    }

    @JavascriptInterface
    public void update(String json) {
      applyUpdate(activity.getApplicationContext(), json);
    }

    @JavascriptInterface
    public String peekPendingWater() {
      return CvWidgetWater.peekOutbox(activity.getApplicationContext());
    }

    @JavascriptInterface
    public void clearPendingWater(String idsJson) {
      CvWidgetWater.clearOutboxIds(activity.getApplicationContext(), idsJson);
    }
  }

  static void applyUpdate(android.content.Context context, String json) {
    try {
      JSONObject data = new JSONObject(json == null ? "{}" : json);
      android.content.SharedPreferences.Editor editor = CvWidgetWater.prefs(context).edit();
      if (data.has("known")) editor.putBoolean("known", data.optBoolean("known"));
      if (data.has("statusText")) editor.putString("statusText", data.optString("statusText", ""));
      if (data.has("hideNumbers")) editor.putBoolean("hideNumbers", data.optBoolean("hideNumbers"));
      if (data.has("waterMl")) editor.putInt("waterMl", Math.max(0, data.optInt("waterMl", 0)));
      if (data.has("waterTarget")) editor.putInt("waterTarget", Math.max(0, data.optInt("waterTarget", 0)));
      if (data.has("waterLine")) editor.putString("waterLine", data.optString("waterLine", ""));
      if (data.has("theme")) {
        String theme = data.optString("theme", "");
        if ("light".equals(theme) || "dark".equals(theme)) editor.putString("theme", theme);
      }
      if (data.has("timeZone")) editor.putString("timeZone", data.optString("timeZone", ""));
      String outfit = data.optString("outfitId", "");
      if (outfit.matches("[a-z0-9]{1,24}")) editor.putString("outfitId", outfit);
      editor.putLong("updatedAt", System.currentTimeMillis());
      editor.commit();
      CvHomeWidgetProvider.refresh(context);
      if (outfit.matches("[a-z0-9]{1,24}")) cacheOutfit(context, outfit);
    } catch (Exception ignored) {
      // битый json не затирает прошлый снимок
    }
  }

  /** Картинка наряда с сайта, без куки. Ошибка оставляет прежний файл или ресурс по умолчанию. */
  static void cacheOutfit(android.content.Context context, String outfitId) {
    File dest = new File(context.getFilesDir(), MASCOT_FILE);
    String saved = CvWidgetWater.prefs(context).getString("outfitFileId", "");
    if (outfitId.equals(saved) && dest.isFile() && dest.length() > 0) return;
    new Thread(
            () -> {
              String path =
                  "default".equals(outfitId)
                      ? "/mascot/art/idle.webp"
                      : "/mascot/art/" + outfitId + "/idle.webp";
              HttpURLConnection conn = null;
              try {
                conn = (HttpURLConnection) new URL(CvWidgetWater.ORIGIN + path).openConnection();
                conn.setConnectTimeout(8000);
                conn.setReadTimeout(8000);
                conn.setInstanceFollowRedirects(false);
                if (conn.getResponseCode() != 200) return;
                File tmp = new File(context.getFilesDir(), MASCOT_FILE + ".part");
                try (InputStream in = conn.getInputStream();
                    FileOutputStream out = new FileOutputStream(tmp)) {
                  byte[] buf = new byte[8192];
                  int total = 0;
                  int read;
                  while ((read = in.read(buf)) > 0) {
                    total += read;
                    if (total > 2_000_000) return;
                    out.write(buf, 0, read);
                  }
                }
                if (dest.exists() && !dest.delete()) return;
                if (!tmp.renameTo(dest)) return;
                CvWidgetWater.prefs(context).edit().putString("outfitFileId", outfitId).apply();
                CvHomeWidgetProvider.refresh(context);
              } catch (Exception ignored) {
                // маскот по умолчанию уже в вёрстке
              } finally {
                if (conn != null) conn.disconnect();
              }
            })
        .start();
  }

  /** Ярлык и тап по виджету открывают тот же https-адрес внутри WebView. */
  public static void openProductLink(Activity activity, Intent intent) {
    String url = productUrl(intent);
    if (url == null || activity == null) return;
    tryLoad(activity, url, 0);
  }

  static String productUrl(Intent intent) {
    if (intent == null || intent.getData() == null) return null;
    Uri data = intent.getData();
    if (data.getScheme() == null || !"https".equalsIgnoreCase(data.getScheme())) return null;
    String host = data.getHost();
    if (host == null) return null;
    if (!"calorievision.ru".equals(host) && !"www.calorievision.ru".equals(host)) return null;
    String path = data.getPath() == null ? "/" : data.getPath();
    if (path.startsWith("/api/")) return null;
    boolean ration = "/ration".equals(path) || path.startsWith("/ration/");
    boolean workouts = "/workouts".equals(path) || path.startsWith("/workouts/");
    boolean home = "/".equals(path) || path.isEmpty();
    if (!ration && !workouts && !home) return null;
    if (home) {
      String query = data.getQuery() == null ? "" : data.getQuery();
      if (!query.contains("add=") && !query.contains("start=") && !query.contains("meal=")) return null;
    }
    return data.toString();
  }

  private static void tryLoad(Activity activity, String url, int attempt) {
    WebView webView = webViewOf(activity);
    if (webView != null) {
      webView.post(
          () -> {
            String current = webView.getUrl() == null ? "" : webView.getUrl();
            if (current.startsWith(url)) return;
            webView.loadUrl(url);
          });
      return;
    }
    if (attempt >= 8 || activity.getWindow() == null) return;
    activity.getWindow().getDecorView().postDelayed(() -> tryLoad(activity, url, attempt + 1), 150);
  }

  private static WebView webViewOf(Activity activity) {
    if (!(activity instanceof BridgeActivity)) return null;
    BridgeActivity bridge = (BridgeActivity) activity;
    if (bridge.getBridge() == null) return null;
    return bridge.getBridge().getWebView();
  }
}
