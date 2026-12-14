#!/usr/bin/env bash
# Two-way backup compatibility check against the Android app's real BackupCodec.
# Needs a local copy of the Android project (ANDROID_PROJECT) plus JDK 17 + Android SDK.
set -euo pipefail
ANDROID_PROJECT=${ANDROID_PROJECT:?set ANDROID_PROJECT to the my-tendie-list Android project}
WORK=${WORK:-/tmp/tendie-compat}
HERE=$(cd "$(dirname "$0")/.." && pwd)
rm -rf "$WORK" && mkdir -p "$WORK/android"
(cd "$ANDROID_PROJECT" && tar --exclude=./app/build --exclude=./build --exclude=./.gradle -cf - .) | (cd "$WORK/android" && tar xf -)
cp "$HERE/scripts/WebCompatTest.kt" "$WORK/android/app/src/test/java/com/grimoldi/mytendielist/WebCompatTest.kt"
sed -i "s#/tmp/tendie-compat#$WORK#g" "$WORK/android/app/src/test/java/com/grimoldi/mytendielist/WebCompatTest.kt"
(cd "$HERE" && COMPAT_WRITE="$WORK/web.zip" npx vitest run tests/android-compat.test.ts)
(cd "$WORK/android" && ./gradlew --offline -q testDebugUnitTest --tests 'com.grimoldi.mytendielist.WebCompatTest')
(cd "$HERE" && COMPAT_READ="$WORK/android.zip" npx vitest run tests/android-compat.test.ts)
echo "Android <-> web backup compatibility: OK"
