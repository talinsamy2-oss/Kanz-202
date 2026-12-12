#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "=== Waslat Al-Yemen Android APK Builder ==="

if ! command -v java >/dev/null 2>&1 || ! command -v keytool >/dev/null 2>&1; then
  echo "ERROR: Java 17 JDK (java & keytool) is required to compile an Android .apk."
  echo "Install OpenJDK 17 and Android SDK, or run the included GitHub Actions workflow (.github/workflows/build-android-apk.yml)."
  exit 1
fi

if [ -z "${ANDROID_HOME:-}" ] && [ -z "${ANDROID_SDK_ROOT:-}" ]; then
  echo "ERROR: ANDROID_HOME or ANDROID_SDK_ROOT is not set."
  echo "Run via GitHub Actions (.github/workflows/build-android-apk.yml) or install Android SDK Build-Tools 34+."
  exit 1
fi

LIVE_URL="${1:-https://ais-pre-mwuo763yag756raxdwqw72-1012547033472.europe-west2.run.app}"
BUILD_DIR="$ROOT_DIR/.twa-build"
KEYSTORE_PATH="$BUILD_DIR/wasla-release.keystore"
KEY_ALIAS="${ANDROID_KEY_ALIAS:-wasla-key}"
KEYSTORE_PASS="${ANDROID_KEYSTORE_PASSWORD:-wasla-local-build}"
KEY_PASS="${ANDROID_KEY_PASSWORD:-$KEYSTORE_PASS}"

mkdir -p "$BUILD_DIR" public
cp "$ROOT_DIR/twa-manifest.json" "$BUILD_DIR/twa-manifest.json"

if [ ! -f "$KEYSTORE_PATH" ]; then
  keytool -genkeypair -v \
    -keystore "$KEYSTORE_PATH" \
    -alias "$KEY_ALIAS" \
    -keyalg RSA -keysize 2048 -validity 3650 \
    -storepass "$KEYSTORE_PASS" \
    -keypass "$KEY_PASS" \
    -dname "CN=Waslat Al-Yemen, OU=Mobile, O=WaslatAlYemen, L=Sanaa, C=YE"
fi

node -e "
  const fs = require('fs');
  const m = JSON.parse(fs.readFileSync('$BUILD_DIR/twa-manifest.json', 'utf8'));
  const liveUrl = process.argv[1].replace(/\/+$/, '');
  m.host = new URL(liveUrl).host;
  m.iconUrl = liveUrl + '/pwa-512x512.png';
  m.maskableIconUrl = liveUrl + '/pwa-maskable-512x512.png';
  m.webManifestUrl = liveUrl + '/manifest.webmanifest';
  m.signingKey = { path: '$KEYSTORE_PATH', alias: '$KEY_ALIAS' };
  fs.writeFileSync('$BUILD_DIR/twa-manifest.json', JSON.stringify(m, null, 2));
" "$LIVE_URL"

cd "$BUILD_DIR"
npx --yes @bubblewrap/cli update --skipPwaValidation
BUBBLEWRAP_KEYSTORE_PASSWORD="$KEYSTORE_PASS" BUBBLEWRAP_KEY_PASSWORD="$KEY_PASS" npx --yes @bubblewrap/cli build

cp "$BUILD_DIR/app-release-signed.apk" "$ROOT_DIR/public/waslat-al-yemen.apk"
echo "SUCCESS: Built signed APK at public/waslat-al-yemen.apk (served live at /api/app/download.apk)"
