#!/usr/bin/env bash
# Ярлыки иконки и виджет. Повторно накладывается после cap sync,
# потому что Capacitor заново собирает манифест и MainActivity.

rustore_patch_capacitor_shortcuts_widget() {
  local android_dir="${1:?android}"
  local root overlay manifest main
  root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
  overlay="$root/rustore/android-overlay"
  manifest="$android_dir/app/src/main/AndroidManifest.xml"

  if [[ ! -d "$overlay" ]]; then
    echo "Нет $overlay — пропуск ярлыков и виджета" >&2
    return 0
  fi
  if [[ ! -f "$manifest" ]]; then
    echo "Нет AndroidManifest.xml — пропуск ярлыков и виджета" >&2
    return 0
  fi

  # Вибрация сундука в WebView. cap sync заново собирает манифест,
  # поэтому android.permission.VIBRATE кладётся здесь, рядом с виджетом.
  echo "==> Ярлыки иконки и виджет рабочего стола"
  mkdir -p \
    "$android_dir/app/src/main/res" \
    "$android_dir/app/src/main/java/ru/calorievision/app"
  cp -a "$overlay/res/." "$android_dir/app/src/main/res/"
  cp -f "$overlay/java/ru/calorievision/app/"*.java \
    "$android_dir/app/src/main/java/ru/calorievision/app/"

  local art="$root/public/mascot/art/idle.webp"
  if [[ -f "$art" ]]; then
    mkdir -p "$android_dir/app/src/main/res/drawable-nodpi"
    cp -f "$art" "$android_dir/app/src/main/res/drawable-nodpi/cv_widget_mascot.webp"
  fi

  main=""
  local candidate
  for candidate in \
    "$android_dir/app/src/main/java/ru/calorievision/app/MainActivity.java" \
    "$android_dir/app/src/main/java/com/getcapacitor/myapp/MainActivity.java"; do
    if [[ -f "$candidate" ]]; then
      main="$candidate"
      break
    fi
  done
  if [[ -z "$main" ]]; then
    main="$(find "$android_dir/app/src/main/java" -name 'MainActivity.java' 2>/dev/null | head -1 || true)"
  fi

  rustore_py - "$manifest" "${main:-}" <<'PY'
from pathlib import Path
import sys

manifest_path = Path(sys.argv[1])
main_path = Path(sys.argv[2]) if len(sys.argv) > 2 and sys.argv[2] else None
text = manifest_path.read_text()
changed = []

vibrate = 'android.permission.VIBRATE'
if f'android:name="{vibrate}"' not in text:
    root = text.find("<manifest")
    end = text.find(">", root)
    if root < 0 or end < 0:
        raise SystemExit("manifest root not found")
    text = (
        text[: end + 1]
        + '\n    <uses-permission android:name="android.permission.VIBRATE" />'
        + text[end + 1 :]
    )
    changed.append("VIBRATE")

block = """
            <!-- CV_SHORTCUTS_WIDGET -->
            <meta-data android:name="android.app.shortcuts" android:resource="@xml/shortcuts" />
            <intent-filter android:autoVerify="true">
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="https" android:host="calorievision.ru" android:pathPrefix="/ration" />
            </intent-filter>
            <intent-filter android:autoVerify="true">
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="https" android:host="www.calorievision.ru" android:pathPrefix="/ration" />
            </intent-filter>
            <intent-filter android:autoVerify="true">
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="https" android:host="calorievision.ru" android:pathPrefix="/workouts" />
            </intent-filter>
            <intent-filter android:autoVerify="true">
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="https" android:host="www.calorievision.ru" android:pathPrefix="/workouts" />
            </intent-filter>
"""

if "CV_SHORTCUTS_WIDGET" not in text:
    needle = "</activity>"
    idx = text.find(needle)
    if idx < 0:
        raise SystemExit("MainActivity </activity> not found")
    text = text[:idx] + block + "        " + text[idx:]
    changed.append("shortcuts")

receiver = """
        <receiver
            android:name=".CvHomeWidgetProvider"
            android:exported="true"
            android:label="@string/cv_widget_name">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/cv_widget_info" />
        </receiver>
"""
if "CvHomeWidgetProvider" not in text:
    needle = "</application>"
    idx = text.find(needle)
    if idx < 0:
        raise SystemExit("application close not found")
    text = text[:idx] + receiver + "    " + text[idx:]
    changed.append("widget")

manifest_path.write_text(text)
print("manifest shortcuts/widget:", ", ".join(changed) if changed else "already present")

if main_path is None or not main_path.is_file():
    print("MainActivity.java нет — плагин виджета не вшит")
    raise SystemExit(0)

main = main_path.read_text()
patched = []
reg = "registerPlugin(CvRestTimerPlugin.class);"
if "CvHomeWidgetPlugin.class" not in main and reg in main:
    main = main.replace(reg, reg + "\n    registerPlugin(CvHomeWidgetPlugin.class);", 1)
    patched.append("registerPlugin")
bridge = 'addJavascriptInterface(new CvRestTimerPlugin.JsBridge(this), "CvRest");'
widget_bridge = 'bridgeWebView.addJavascriptInterface(new CvHomeWidgetPlugin.JsBridge(this), "CvHomeWidget");'
if widget_bridge not in main and bridge in main:
    main = main.replace(bridge, bridge + "\n      " + widget_bridge, 1)
    patched.append("JavascriptInterface")
if "openProductLink" not in main and "attachBridges();" in main:
    main = main.replace(
        "attachBridges();",
        "attachBridges();\n    CvHomeWidgetPlugin.openProductLink(this, getIntent());",
        1,
    )
    method = """
  @Override
  public void onNewIntent(Intent intent) {
    super.onNewIntent(intent);
    setIntent(intent);
    CvHomeWidgetPlugin.openProductLink(this, intent);
  }

"""
    marker = "public static final class CvSessionBridge"
    if marker not in main:
        raise SystemExit("CvSessionBridge not found, deep link не вшит")
    main = main.replace(marker, method + "  " + marker, 1)
    patched.append("deep link")
main_path.write_text(main)
print("MainActivity widget:", ", ".join(patched) if patched else "already present")
PY

  local rules="$android_dir/app/proguard-rules.pro"
  if [[ -f "$rules" ]] && ! grep -q "CvHomeWidgetProvider" "$rules"; then
    cat >>"$rules" <<'EOF'

# Виджет и ярлыки: классы зовутся из манифеста и JavascriptInterface.
-keep class ru.calorievision.app.CvHomeWidgetPlugin { *; }
-keep class ru.calorievision.app.CvHomeWidgetPlugin$JsBridge { *; }
-keep class ru.calorievision.app.CvHomeWidgetProvider { *; }
-keep class ru.calorievision.app.CvWidgetWater { *; }
EOF
    echo "proguard: виджет сохранён"
  fi
}
