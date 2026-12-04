internal import Expo
import FirebaseCore
#if canImport(FirebaseCrashlytics)
import FirebaseCrashlytics
#endif
import React
import ReactAppDependencyProvider

@main
class AppDelegate: ExpoAppDelegate, ExpoReactNativeFactoryProvider {
  var window: UIWindow?

  var reactNativeDelegate: ExpoReactNativeFactoryDelegate?
  var reactNativeFactory: RCTReactNativeFactory?

  public override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    let delegate = ReactNativeDelegate()
    let factory = ExpoReactNativeFactory(delegate: delegate)
    delegate.dependencyProvider = RCTAppDependencyProvider()

    reactNativeDelegate = delegate
    reactNativeFactory = factory

    // The window is created and React Native is started by `SceneDelegate` under the
    // scene-based life cycle (required by the iOS 27 SDK).
// @generated begin @react-native-firebase/app-didFinishLaunchingWithOptions - expo prebuild (DO NOT MODIFY) sync-10e8520570672fd76b2403b7e1e27f5198a6349a
FirebaseApp.configure()
// @generated end @react-native-firebase/app-didFinishLaunchingWithOptions
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }
}

class ReactNativeDelegate: ExpoReactNativeFactoryDelegate {
  private static let nativeSplashWatchdogSeconds: TimeInterval = 4.0
  private var splashWatchdogWorkItem: DispatchWorkItem?

  deinit {
    splashWatchdogWorkItem?.cancel()
  }

  // Extension point for config-plugins

  override func customize(_ rootView: UIView) {
    super.customize(rootView)
    scheduleSplashWatchdog(for: rootView)
  }

  private func scheduleSplashWatchdog(for rootView: UIView) {
    splashWatchdogWorkItem?.cancel()

    let workItem = DispatchWorkItem { [weak self, weak rootView] in
      self?.splashWatchdogWorkItem = nil
      guard let hostView = rootView as? RCTSurfaceHostingProxyRootView else {
        return
      }
      // `loadingView` is declared nonnull in ObjC headers but can return nil at runtime.
      let loadingView: UIView? = hostView.loadingView
      guard let loadingView else {
        return
      }
      if !loadingView.isHidden && loadingView.superview != nil {
        loadingView.isHidden = true
        loadingView.removeFromSuperview()
#if canImport(FirebaseCrashlytics)
        Crashlytics.crashlytics().log("startup.ios_native_watchdog_triggered")
        Crashlytics.crashlytics().record(
          error: NSError(
            domain: "com.plyonest.interval.splash",
            code: 1001,
            userInfo: [
              NSLocalizedDescriptionKey:
                "iOS native splash watchdog dismissed stuck loadingView after 4s"
            ]
          )
        )
#endif
      }
    }

    splashWatchdogWorkItem = workItem
    DispatchQueue.main.asyncAfter(
      deadline: .now() + Self.nativeSplashWatchdogSeconds,
      execute: workItem
    )
  }

  override func sourceURL(for bridge: RCTBridge) -> URL? {
    // needed to return the correct URL for expo-dev-client.
    bridge.bundleURL ?? bundleURL()
  }

  override func bundleURL() -> URL? {
#if DEBUG
    return RCTBundleURLProvider.sharedSettings().jsBundleURL(forBundleRoot: ".expo/.virtual-metro-entry")
#else
    return Bundle.main.url(forResource: "main", withExtension: "jsbundle")
#endif
  }
}
