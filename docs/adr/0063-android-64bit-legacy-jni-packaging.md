# ADR 0063: Android 64-Bit Alignment and Legacy JNI Packaging

## Status
Accepted

## Context
Crashlytics issue `edf4ea9cd709b13aa7403bc669348038` (version `2026.12.05 (47)`, observed across sessions `6B17C11701E000012F00C006B479DB39_DNE_0_v2` and `6B17C14D01C2000131F019E0F46D2BD4_DNE_0_v2`) reports an immediate fatal startup crash before the app renders:

```text
Fatal Exception: couldn't find DSO to load: libc++_shared.so
```

With Expo's default `expo.useLegacyPackaging=false`, Android packages native `.so` libraries uncompressed inside split APKs (`android:extractNativeLibs="false"`) and relies on `SoLoader`'s `DirectApkSoSource` to load them directly from APK archives at runtime. On devices with split-APK ABI resolution mismatches—such as `x86_64` devices running ARM translation layers, Chromebooks, emulators, or partial split-APK installs—`SoLoader` scans split APKs under the wrong ABI (`arm64-v8a` while the application's native library directory is `x86_64`) and fails to resolve `libc++_shared.so` during React Native initialization.

Separately, the Android release bundle previously advertised support for 32-bit architectures (`armeabi-v7a` and `x86`) and Android API levels 24–25 (Expo's default `minSdkVersion` of 24), even though the offline AI engine (`react-native-executorch`) only ships 64-bit (`arm64-v8a` and `x86_64`) native binaries compiled against Android API 26 (Android 8.0). As a result, Google Play could serve the app to 32-bit or API 24–25 devices that cannot reliably execute all core functionality.

## Decision
Update both the Expo build-properties plugin configuration (`app.json`) and the committed Android Gradle properties (`android/gradle.properties`) in lockstep:

1. **Enable legacy JNI packaging**:
   - Set `android.useLegacyPackaging: true` in `expo-build-properties` (`app.json`) and `expo.useLegacyPackaging=true` in `android/gradle.properties` (consumed by `packagingOptions.jniLibs.useLegacyPackaging` in `android/app/build.gradle`).
   - Compresses `.so` files inside the APK/AAB and sets `android:extractNativeLibs="true"` in the merged Android manifest so Android extracts the matching ABI's native libraries into the application's native library directory at install time, allowing `SoLoader` to load `libc++_shared.so` and all native dependencies directly from disk rather than relying on `DirectApkSoSource` split-APK scanning.

2. **Restrict Android architectures to 64-bit ABIs (`arm64-v8a`, `x86_64`)**:
   - Set `android.buildArchs: ["arm64-v8a", "x86_64"]` in `expo-build-properties` (`app.json`) and `reactNativeArchitectures=arm64-v8a,x86_64` in `android/gradle.properties`.
   - Because the React Native Gradle plugin propagates `reactNativeArchitectures` into Android's NDK ABI filters, this strips 32-bit `armeabi-v7a` and `x86` `.so` libraries from both first-party targets and third-party Maven AAR dependencies across the entire App Bundle.

3. **Raise `minSdkVersion` to 26 (Android 8.0)**:
   - Set `android.minSdkVersion: 26` in `expo-build-properties` (`app.json`) and `android.minSdkVersion=26` in `android/gradle.properties` (mapped by Expo's root project plugin to `rootProject.ext.minSdkVersion` and read by `android/app/build.gradle`).
   - Aligns Google Play device eligibility with the Android API 26 binary floor of `react-native-executorch` so every supported device can run all features reliably.

4. **Guard Expo and native Gradle parity**:
   - Maintain an automated Jest build-configuration parity test that fails if `app.json` (`expo-build-properties`) and `android/gradle.properties` drift on legacy JNI packaging, supported architectures, or `minSdkVersion`, ensuring `npx expo prebuild` and direct Gradle/EAS builds remain identical.

## Alternatives Considered
- **Disabling Android App Bundle ABI splits (`bundle.abi.enableSplit = false`)**: Packaging every ABI into a single APK would sidestep split-APK ABI mismatches, but it sacrifices Google Play's per-ABI delivery optimization and inflates download size for every user. Legacy JNI packaging eliminates the `DirectApkSoSource` mismatch while preserving Play Store ABI splits.
- **Runtime fallbacks or feature flags to disable offline AI on 32-bit or API 24–25 devices**: Continuing to distribute to 32-bit and API 24–25 devices while gating `react-native-executorch` behind runtime checks would add branching complexity and ship a degraded product on legacy hardware. Excluding unsupported devices via Play Store ABI and `minSdkVersion` filtering guarantees full feature parity for every user who installs the app.

## Consequences
- **Crash elimination and Android 15+ page-alignment resilience**: Extracting `.so` libraries at install time eliminates the `libc++_shared.so` / `DirectApkSoSource` split-APK startup crash (`edf4ea9cd709b13aa7403bc669348038`) and also avoids 16 KB uncompressed ZIP page-alignment issues on Android 15+ devices.
- **Smaller Play Store download vs. slightly larger installed footprint**: Compressing `.so` libraries inside the APK/AAB reduces initial download size over cellular or limited bandwidth, at the cost of slightly higher on-device storage once extracted at install time.
- **Narrower legacy device reach vs. full feature parity**: Prospective users on 32-bit Android devices (`armeabi-v7a`, `x86`) or Android 7.0–7.1 (API 24–25) are excluded by Google Play, ensuring every supported device can run Timers, Weight Lifting Workouts, Routines, Analytics, and the offline AI workout generator without linker failures.
- **Maintenance guardrail**: Future maintainers must not revert `useLegacyPackaging`, re-introduce 32-bit ABIs, or lower `minSdkVersion` below 26 without verifying `SoLoader` split-APK behavior and native binary compatibility across all dependencies (including `react-native-executorch`). Any intentional change must update both `app.json` and `android/gradle.properties` together.
