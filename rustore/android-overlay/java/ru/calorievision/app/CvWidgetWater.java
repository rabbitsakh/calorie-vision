package ru.calorievision.app;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.webkit.CookieManager;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Calendar;
import java.util.Locale;
import java.util.TimeZone;
import java.util.UUID;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Стакан с виджета: только POST /api/water и черновик failed-water.
 * Кука сессии читается из хранилища WebView и в обычные prefs не пишется.
 * Правила совпадают с decideWidgetWater / widgetWaterOutboxOp в src/lib/home-widget.ts.
 */
public final class CvWidgetWater {
  static final String ORIGIN = "https://calorievision.ru";
  static final String PREFS = "cv_home_widget";
  static final int ML = 250;

  private static final Pattern REQUEST_ID = Pattern.compile("^[A-Za-z0-9_-]{8,64}$");
  private static final Pattern DATE = Pattern.compile("^\\d{4}-\\d{2}-\\d{2}$");
  private static final Pattern SESSION =
      Pattern.compile("(?:^|[;\\s])(?:__Host-|__Secure-)?(?:next-auth|authjs)\\.session-token=([^;\\s]+)");

  private CvWidgetWater() {}

  static SharedPreferences prefs(Context context) {
    return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
  }

  /** Кука входа. Пустое и «deleted» не считаются сессией. */
  static boolean cookieHeaderHasSession(String header) {
    if (header == null || header.isEmpty()) return false;
    java.util.regex.Matcher matcher = SESSION.matcher(header);
    if (!matcher.find()) return false;
    String value = matcher.group(1);
    return value != null && !value.isEmpty() && !"deleted".equals(value);
  }

  static String readSessionCookie() {
    try {
      CookieManager manager = CookieManager.getInstance();
      manager.setAcceptCookie(true);
      String primary = manager.getCookie(ORIGIN);
      String www = manager.getCookie("https://www.calorievision.ru");
      if (primary == null || primary.isEmpty()) return www;
      if (www == null || www.isEmpty()) return primary;
      return primary + "; " + www;
    } catch (Exception ignored) {
      return null;
    }
  }

  static void openApp(Context context, String url) {
    try {
      Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
      intent.setClassName(context, "ru.calorievision.app.MainActivity");
      intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
      context.startActivity(intent);
    } catch (Exception ignored) {
      // нет активности — виджет просто остаётся
    }
  }

  /** Тап «+250 мл». Сеть в вызывающем фоне, не в главном потоке. */
  public static void addGlass(Context context) {
    synchronized (CvWidgetWater.class) {
      String cookie = readSessionCookie();
      if (!cookieHeaderHasSession(cookie)) {
        openApp(context, ORIGIN + "/ration/?add=water&ml=250");
        return;
      }
      if (!flushPending(context, cookie)) return;
      String requestId = UUID.randomUUID().toString();
      String date = dateKey(prefs(context).getString("timeZone", ""));
      HttpResult result = postWater(cookie, date, requestId, ML);
      if (result.status != null && result.status >= 200 && result.status < 300) {
        applyPosted(context, result.body);
        return;
      }
      if (result.status != null && (result.status == 401 || result.status == 403)) {
        openApp(context, ORIGIN + "/ration/?add=water&ml=250");
        return;
      }
      if (result.status != null && result.status != 408 && result.status != 429 && result.status < 500) {
        openApp(context, ORIGIN + "/ration/?add=water&ml=250");
        return;
      }
      if (alreadyQueued(context, requestId)) return;
      enqueue(context, requestId, date, ML);
      bumpWater(context, ML);
    }
  }

  /** false — сессия кончилась, приложение уже открыто, новый стакан не пишем. */
  private static boolean flushPending(Context context, String cookie) {
    JSONArray pending = readOutbox(context);
    JSONArray keep = new JSONArray();
    try {
      for (int i = 0; i < pending.length(); i++) {
        JSONObject op = pending.optJSONObject(i);
        if (op == null) continue;
        JSONObject item = op.optJSONObject("item");
        if (item == null) continue;
        String requestId = item.optString("clientRequestId", "");
        String date = item.optString("selectedDate", "");
        int ml = item.optInt("ml", ML);
        if (!REQUEST_ID.matcher(requestId).matches() || !DATE.matcher(date).matches()) continue;
        HttpResult result = postWater(cookie, date, requestId, ml);
        if (result.status != null && result.status >= 200 && result.status < 300) {
          applyPosted(context, result.body);
          continue;
        }
        keep.put(op);
        if (result.status != null && (result.status == 401 || result.status == 403)) {
          copyRest(pending, keep, i + 1);
          writeOutbox(context, keep);
          openApp(context, ORIGIN + "/ration/?add=water&ml=250");
          return false;
        }
      }
    } catch (Exception ignored) {
      return true;
    }
    writeOutbox(context, keep);
    return true;
  }

  private static void copyRest(JSONArray from, JSONArray to, int start) {
    for (int i = start; i < from.length(); i++) {
      JSONObject row = from.optJSONObject(i);
      if (row != null) to.put(row);
    }
  }

  private static HttpResult postWater(String cookie, String date, String requestId, int ml) {
    if (cookie == null || !DATE.matcher(date == null ? "" : date).matches()) {
      return HttpResult.network();
    }
    if (requestId == null || !REQUEST_ID.matcher(requestId).matches()) return HttpResult.network();
    if (ml < 1 || ml > 5000) return HttpResult.network();
    HttpURLConnection conn = null;
    try {
      conn = (HttpURLConnection) new URL(ORIGIN + "/api/water").openConnection();
      conn.setConnectTimeout(8000);
      conn.setReadTimeout(8000);
      conn.setInstanceFollowRedirects(false);
      conn.setRequestMethod("POST");
      conn.setDoOutput(true);
      conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
      conn.setRequestProperty("Accept", "application/json");
      conn.setRequestProperty("Origin", ORIGIN);
      conn.setRequestProperty("Cookie", cookie);
      byte[] bytes =
          ("{\"date\":\"" + date + "\",\"ml\":" + ml + ",\"clientRequestId\":\"" + requestId + "\"}")
              .getBytes(StandardCharsets.UTF_8);
      try (OutputStream out = conn.getOutputStream()) {
        out.write(bytes);
      }
      int status = conn.getResponseCode();
      InputStream stream = status >= 400 ? conn.getErrorStream() : conn.getInputStream();
      return new HttpResult(status, readLimited(stream));
    } catch (Exception ignored) {
      return HttpResult.network();
    } finally {
      if (conn != null) conn.disconnect();
    }
  }

  private static void applyPosted(Context context, String body) {
    SharedPreferences prefs = prefs(context);
    int total = prefs.getInt("waterMl", 0) + ML;
    int target = prefs.getInt("waterTarget", 0);
    try {
      JSONObject json = new JSONObject(body == null ? "" : body);
      if (json.has("totalMl")) total = Math.max(0, json.optInt("totalMl", total));
      if (json.has("target")) target = Math.max(0, json.optInt("target", target));
    } catch (Exception ignored) {
      // ответ без json — оставляем локальную сумму
    }
    writeWater(context, total, target);
  }

  private static void bumpWater(Context context, int ml) {
    SharedPreferences prefs = prefs(context);
    int total = Math.max(0, prefs.getInt("waterMl", 0) + ml);
    int target = prefs.getInt("waterTarget", 0);
    writeWater(context, total, target);
  }

  private static void writeWater(Context context, int total, int target) {
    String line = target > 0 ? total + " из " + target + " мл" : total + " мл";
    prefs(context)
        .edit()
        .putInt("waterMl", total)
        .putInt("waterTarget", target)
        .putString("waterLine", line)
        .putBoolean("known", true)
        .commit();
  }

  private static void enqueue(Context context, String requestId, String date, int ml) {
    String now = isoNow();
    String draftId = UUID.randomUUID().toString();
    try {
      JSONObject item = new JSONObject();
      item.put("id", draftId);
      item.put("kind", "failed-water");
      item.put("createdAt", now);
      item.put("selectedDate", date);
      item.put("ml", ml);
      item.put("clientRequestId", requestId);
      JSONObject op = new JSONObject();
      op.put("id", draftId);
      op.put("queue", "water");
      op.put("createdAt", now);
      op.put("clientRequestId", requestId);
      op.put("dependsOn", JSONObject.NULL);
      op.put("attempts", 0);
      op.put("lastError", JSONObject.NULL);
      op.put("nextAttemptAt", JSONObject.NULL);
      op.put("terminal", false);
      op.put("item", item);
      JSONArray pending = readOutbox(context);
      pending.put(op);
      writeOutbox(context, pending);
    } catch (Exception ignored) {
      // очередь не собралась — стакан останется только на виджете до следующего захода
    }
  }

  static boolean alreadyQueued(Context context, String requestId) {
    JSONArray pending = readOutbox(context);
    for (int i = 0; i < pending.length(); i++) {
      JSONObject op = pending.optJSONObject(i);
      if (op == null) continue;
      if (requestId.equals(op.optString("clientRequestId"))) return true;
      JSONObject item = op.optJSONObject("item");
      if (item != null && requestId.equals(item.optString("clientRequestId"))) return true;
    }
    return false;
  }

  static JSONArray readOutbox(Context context) {
    try {
      return new JSONArray(prefs(context).getString("waterOutbox", "[]"));
    } catch (Exception ignored) {
      return new JSONArray();
    }
  }

  static void writeOutbox(Context context, JSONArray pending) {
    prefs(context).edit().putString("waterOutbox", pending.toString()).commit();
  }

  public static String peekOutbox(Context context) {
    String raw = prefs(context).getString("waterOutbox", "[]");
    return raw == null || raw.isEmpty() ? "[]" : raw;
  }

  /** Снять принятые ключи. Чужие и неразобранные черновики остаются. */
  public static void clearOutboxIds(Context context, String idsJson) {
    JSONArray ids;
    try {
      ids = new JSONArray(idsJson == null ? "[]" : idsJson);
    } catch (Exception ignored) {
      return;
    }
    JSONArray pending = readOutbox(context);
    JSONArray keep = new JSONArray();
    for (int i = 0; i < pending.length(); i++) {
      JSONObject op = pending.optJSONObject(i);
      if (op == null) continue;
      String requestId = op.optString("clientRequestId", "");
      JSONObject item = op.optJSONObject("item");
      if (item != null && requestId.isEmpty()) requestId = item.optString("clientRequestId", "");
      if (!containsId(ids, requestId)) keep.put(op);
    }
    writeOutbox(context, keep);
  }

  private static boolean containsId(JSONArray ids, String requestId) {
    for (int i = 0; i < ids.length(); i++) {
      if (requestId.equals(ids.optString(i))) return true;
    }
    return false;
  }

  static String dateKey(String timeZone) {
    TimeZone zone;
    try {
      zone = timeZone == null || timeZone.isEmpty() ? TimeZone.getDefault() : TimeZone.getTimeZone(timeZone);
    } catch (Exception ignored) {
      zone = TimeZone.getDefault();
    }
    Calendar calendar = Calendar.getInstance(zone);
    return String.format(
        Locale.US,
        "%04d-%02d-%02d",
        calendar.get(Calendar.YEAR),
        calendar.get(Calendar.MONTH) + 1,
        calendar.get(Calendar.DAY_OF_MONTH));
  }

  private static String isoNow() {
    Calendar calendar = Calendar.getInstance(TimeZone.getTimeZone("UTC"));
    return String.format(
        Locale.US,
        "%04d-%02d-%02dT%02d:%02d:%02d.000Z",
        calendar.get(Calendar.YEAR),
        calendar.get(Calendar.MONTH) + 1,
        calendar.get(Calendar.DAY_OF_MONTH),
        calendar.get(Calendar.HOUR_OF_DAY),
        calendar.get(Calendar.MINUTE),
        calendar.get(Calendar.SECOND));
  }

  private static String readLimited(InputStream stream) {
    if (stream == null) return "";
    try (InputStream in = stream; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
      byte[] buf = new byte[4096];
      int total = 0;
      int read;
      while ((read = in.read(buf)) > 0 && total < 100_000) {
        out.write(buf, 0, read);
        total += read;
      }
      return out.toString(StandardCharsets.UTF_8.name());
    } catch (Exception ignored) {
      return "";
    }
  }

  private static final class HttpResult {
    final Integer status;
    final String body;

    HttpResult(Integer status, String body) {
      this.status = status;
      this.body = body == null ? "" : body;
    }

    static HttpResult network() {
      return new HttpResult(null, "");
    }
  }
}
