#!/usr/bin/env bash
set -euo pipefail

# Zero-dependency Android APK builder for TuitionDesk using Android SDK build-tools 35.0.0
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
SDK_DIR="${ANDROID_HOME:-/opt/android-sdk}"
BT_DIR="$SDK_DIR/build-tools/35.0.0"
PLATFORM_JAR="$SDK_DIR/platforms/android-35/android.jar"

WORK_DIR="$SCRIPT_DIR/build"
WWW_DIR="$WORK_DIR/assets/www"
DIST_DIR="$SCRIPT_DIR/dist"
APK_OUT="$DIST_DIR/tuitiondesk-v2.1.0.apk"

KEYSTORE="${KEYSTORE_PATH:-$HOME/.android/tuitiondesk-debug.keystore}"
KS_PASS="${KEYSTORE_PASS:-android}"
KS_ALIAS="${KEYSTORE_ALIAS:-tuitiondesk}"

rm -rf "$WORK_DIR"
mkdir -p "$WWW_DIR" "$WORK_DIR/gen" "$WORK_DIR/obj" "$WORK_DIR/dex" "$WORK_DIR/compiled" "$DIST_DIR"

echo "1/7 Bundling web assets..."
cp "$ROOT_DIR/tuition-for-all.html" "$ROOT_DIR/index.html" "$ROOT_DIR/privacy.html" "$ROOT_DIR/manifest.json" "$ROOT_DIR/sw.js" "$WWW_DIR/"
cp -r "$ROOT_DIR/icons" "$WWW_DIR/"

echo "2/7 Compiling Android resources (aapt2)..."
"$BT_DIR/aapt2" compile --dir "$SCRIPT_DIR/res" -o "$WORK_DIR/compiled/res.zip"

echo "3/7 Linking APK skeleton and generating R.java..."
"$BT_DIR/aapt2" link \
  -I "$PLATFORM_JAR" \
  --manifest "$SCRIPT_DIR/AndroidManifest.xml" \
  -A "$WORK_DIR/assets" \
  --java "$WORK_DIR/gen" \
  --auto-add-overlay \
  -o "$WORK_DIR/unaligned.apk" \
  "$WORK_DIR/compiled/res.zip"

echo "4/7 Compiling Java sources..."
javac --release 8 \
  -cp "$PLATFORM_JAR" \
  -d "$WORK_DIR/obj" \
  "$WORK_DIR/gen/com/tuitiondesk/app/R.java" \
  "$SCRIPT_DIR/src/com/tuitiondesk/app/SharedFileProvider.java" \
  "$SCRIPT_DIR/src/com/tuitiondesk/app/MainActivity.java"

echo "5/7 Converting bytecode to DEX (d8)..."
CLASSES=$(find "$WORK_DIR/obj" -name '*.class')
"$BT_DIR/d8" --min-api 24 --lib "$PLATFORM_JAR" --output "$WORK_DIR/dex" $CLASSES

echo "6/7 Packaging and aligning APK..."
python3 -c "
import zipfile
with zipfile.ZipFile('$WORK_DIR/unaligned.apk', 'a', zipfile.ZIP_DEFLATED) as z:
    z.write('$WORK_DIR/dex/classes.dex', 'classes.dex')
"
"$BT_DIR/zipalign" -f -p 4 "$WORK_DIR/unaligned.apk" "$WORK_DIR/aligned.apk"

echo "7/7 Signing and verifying APK..."
if [ ! -f "$KEYSTORE" ]; then
  mkdir -p "$(dirname "$KEYSTORE")"
  keytool -genkeypair -v -keystore "$KEYSTORE" -storepass "$KS_PASS" -keypass "$KS_PASS" \
    -alias "$KS_ALIAS" -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=TuitionDesk, OU=Mobile, O=TuitionDesk, C=IN" >/dev/null 2>&1
fi

"$BT_DIR/apksigner" sign \
  --ks "$KEYSTORE" --ks-pass "pass:$KS_PASS" --key-pass "pass:$KS_PASS" --ks-key-alias "$KS_ALIAS" \
  --out "$APK_OUT" "$WORK_DIR/aligned.apk"

"$BT_DIR/apksigner" verify --verbose "$APK_OUT" | head -n 8
ls -lh "$APK_OUT"
