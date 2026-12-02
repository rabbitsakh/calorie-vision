package ru.calorievision.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.view.View;
import android.widget.RemoteViews;
import java.io.File;
import java.util.UUID;

/** Виджет 2×2. Сам в сеть не ходит, кроме тапа по стакану. */
public class CvHomeWidgetProvider extends AppWidgetProvider {
  static final String ACTION_ADD_WATER = "ru.calorievision.app.widget.ADD_WATER";
  static final String EXTRA_NONCE = "cv_nonce";

  @Override
  public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
    for (int id : ids) {
      manager.updateAppWidget(id, build(context));
    }
  }

  @Override
  public void onReceive(Context context, Intent intent) {
    if (intent != null && ACTION_ADD_WATER.equals(intent.getAction())) {
      String nonce = intent.getStringExtra(EXTRA_NONCE);
      if (nonce == null || !nonce.equals(readNonce(context))) return;
      PendingResult pending = goAsync();
      Context app = context.getApplicationContext();
      new Thread(
              () -> {
                try {
                  CvWidgetWater.addGlass(app);
                  refresh(app);
                } finally {
                  pending.finish();
                }
              })
          .start();
      return;
    }
    super.onReceive(context, intent);
  }

  public static void refresh(Context context) {
    AppWidgetManager manager = AppWidgetManager.getInstance(context);
    ComponentName name = new ComponentName(context, CvHomeWidgetProvider.class);
    int[] ids = manager.getAppWidgetIds(name);
    for (int id : ids) {
      manager.updateAppWidget(id, build(context));
    }
  }

  static RemoteViews build(Context context) {
    SharedPreferences prefs = CvWidgetWater.prefs(context);
    boolean known = prefs.getBoolean("known", false);
    String status = prefs.getString("statusText", "");
    if (!known || status == null || status.isEmpty()) status = context.getString(R.string.cv_widget_open);
    String water = known ? prefs.getString("waterLine", "") : "";
    boolean dark = resolveDark(context, prefs.getString("theme", ""));

    RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.cv_widget);
    views.setTextViewText(R.id.cv_widget_status, status);
    views.setTextViewText(R.id.cv_widget_water_line, water == null ? "" : water);
    views.setViewVisibility(R.id.cv_widget_water_line, water == null || water.isEmpty() ? View.GONE : View.VISIBLE);
    views.setTextColor(R.id.cv_widget_status, Color.parseColor(dark ? "#FBF4EE" : "#1F1A16"));
    views.setTextColor(R.id.cv_widget_water_line, Color.parseColor(dark ? "#E3D6CB" : "#3A322B"));
    views.setTextColor(R.id.cv_widget_add, Color.parseColor(dark ? "#06221F" : "#FFFFFF"));
    views.setInt(
        R.id.cv_widget_root,
        "setBackgroundResource",
        dark ? R.drawable.cv_widget_bg_dark : R.drawable.cv_widget_bg_light);
    views.setInt(
        R.id.cv_widget_add,
        "setBackgroundResource",
        dark ? R.drawable.cv_widget_button_dark : R.drawable.cv_widget_button_light);

    File mascot = new File(context.getFilesDir(), "cv-widget-mascot.webp");
    if (mascot.isFile()) {
      Bitmap bitmap = BitmapFactory.decodeFile(mascot.getAbsolutePath());
      if (bitmap != null) views.setImageViewBitmap(R.id.cv_widget_mascot, bitmap);
    }

    Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse(CvWidgetWater.ORIGIN + "/ration/"));
    open.setClassName(context, "ru.calorievision.app.MainActivity");
    open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
    views.setOnClickPendingIntent(R.id.cv_widget_root, activityIntent(context, open, 0));

    Intent waterIntent = new Intent(context, CvHomeWidgetProvider.class);
    waterIntent.setAction(ACTION_ADD_WATER);
    waterIntent.putExtra(EXTRA_NONCE, readNonce(context));
    int flags = PendingIntent.FLAG_UPDATE_CURRENT;
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
    PendingIntent waterPi = PendingIntent.getBroadcast(context, 1, waterIntent, flags);
    views.setOnClickPendingIntent(R.id.cv_widget_add, waterPi);
    return views;
  }

  private static PendingIntent activityIntent(Context context, Intent intent, int request) {
    int flags = PendingIntent.FLAG_UPDATE_CURRENT;
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
    return PendingIntent.getActivity(context, request, intent, flags);
  }

  private static boolean resolveDark(Context context, String theme) {
    if ("dark".equals(theme)) return true;
    if ("light".equals(theme)) return false;
    int night = context.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
    return night == Configuration.UI_MODE_NIGHT_YES;
  }

  private static String readNonce(Context context) {
    SharedPreferences prefs = CvWidgetWater.prefs(context);
    String nonce = prefs.getString("clickNonce", "");
    if (nonce != null && nonce.length() >= 8) return nonce;
    nonce = UUID.randomUUID().toString();
    prefs.edit().putString("clickNonce", nonce).commit();
    return nonce;
  }
}
