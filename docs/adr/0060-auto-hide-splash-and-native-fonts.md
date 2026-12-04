# Auto-Hide Splash Screen with Native Font Embedding and Dual-Platform Watchdogs

Holding the native splash screen from JavaScript via `SplashScreen.preventAutoHideAsync()` while waiting on async `Font.loadAsync()` caused intermittent cold-start stalls where the app remained frozen on the splash screen (or a blank screen if the JS safety timer hid the splash while `App` still returned `null`), requiring repeated force-kills to recover. We embed the three active `Poppins` font weights (`Poppins-Regular`, `Poppins-Medium`, `Poppins-Bold`) natively via the `expo-font` config plugin and native project assets, intentionally omit `SplashScreen.preventAutoHideAsync()` so `expo-splash-screen` auto-hides on first React Native content paint, never gate `App` rendering on async resource loading, defer ExecuTorch LLM warmup until after initial interactions settle, and enforce a 4-second native last-resort watchdog on both Android (`MainActivity.kt` with `invalidateContentView()`) and iOS (`AppDelegate.swift` guarding `RCTSurfaceHostingProxyRootView.loadingView`) paired with Crashlytics fallback telemetry.

## Considered Options

- **Keep `preventAutoHideAsync()` with a JS timeout forcing `isLoadingComplete = true`**: Still leaves startup vulnerable to JS-bundle or bridge stalls before the timeout fires, and provides no benefit once bundled fonts are embedded natively.
- **Android-only native watchdog**: Leaves iOS (especially under the scene-based `SceneDelegate` lifecycle) without a native recovery path if `RCTSurfaceHostingProxyRootView.loadingView` fails to dismiss.

## Consequences

- Future engineers should not re-introduce `SplashScreen.preventAutoHideAsync()` or return `null` from `App` while awaiting async startup work.
- Any new custom font added to the UI must be registered in the `expo-font` plugin in `app.json` and the committed `ios/` and `android/` native projects (with a non-blocking `Font.loadAsync` fallback kept only for Expo Go / dev safety).
- Startup fallback events (font load timeout or watchdog triggers) log Crashlytics breadcrumbs and a non-fatal error so any future stall is visible in telemetry.
