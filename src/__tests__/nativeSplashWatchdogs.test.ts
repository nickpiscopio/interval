import fs from "fs";
import path from "path";

const REPO_ROOT = path.resolve(__dirname, "../..");
const ANDROID_MAIN_ACTIVITY_PATH = path.join(
  REPO_ROOT,
  "android/app/src/main/java/com/plyonest/interval/MainActivity.kt"
);
const IOS_APP_DELEGATE_PATH = path.join(REPO_ROOT, "ios/Interval/AppDelegate.swift");

describe("Native 4-second splash watchdogs", () => {
  describe("Android MainActivity", () => {
    const mainActivitySource = fs.readFileSync(ANDROID_MAIN_ACTIVITY_PATH, "utf8");

    it("enforces a 4000ms native last-resort splash watchdog that hides splash and invalidates content view", () => {
      expect(mainActivitySource).toMatch(/NATIVE_SPLASH_WATCHDOG_MS\s*=\s*4000L/);
      expect(mainActivitySource).toContain("SplashScreenManager.hide()");
      expect(mainActivitySource).toContain("invalidateContentView()");
      expect(mainActivitySource).toMatch(
        /splashWatchdogHandler\.postDelayed\(\s*splashWatchdogRunnable\s*,\s*NATIVE_SPLASH_WATCHDOG_MS\s*\)/
      );
      expect(mainActivitySource).toContain(
        "findViewById<View>(android.R.id.content)?.postInvalidate()"
      );
    });

    it("releases immediately on recreated activities and cleans up callbacks on destroy", () => {
      expect(mainActivitySource).toMatch(
        /if\s*\(\s*savedInstanceState\s*!=\s*null\s*\)\s*\{[\s\S]*?SplashScreenManager\.hide\(\)[\s\S]*?invalidateContentView\(\)/
      );
      expect(mainActivitySource).toMatch(
        /override\s+fun\s+onDestroy\(\)[\s\S]*?splashWatchdogHandler\.removeCallbacks\(\s*splashWatchdogRunnable\s*\)/
      );
    });
  });

  describe("iOS AppDelegate", () => {
    const appDelegateSource = fs.readFileSync(IOS_APP_DELEGATE_PATH, "utf8");

    it("overrides customize(_ rootView: UIView) and schedules a 4.0s main-queue watchdog", () => {
      expect(appDelegateSource).toMatch(
        /override\s+func\s+customize\(\s*_\s+rootView:\s*UIView\s*\)/
      );
      expect(appDelegateSource).toContain("super.customize(rootView)");
      expect(appDelegateSource).toMatch(/4\.0/);
      expect(appDelegateSource).toMatch(/DispatchQueue\.main\.asyncAfter\(/);
    });

    it("force-hides and removes RCTSurfaceHostingProxyRootView.loadingView if still visible", () => {
      expect(appDelegateSource).toContain("RCTSurfaceHostingProxyRootView");
      expect(appDelegateSource).toContain("loadingView");
      expect(appDelegateSource).toContain("loadingView.isHidden = true");
      expect(appDelegateSource).toContain("loadingView.removeFromSuperview()");
    });

    it("cancels cleanly when already dismissed, rescheduled, or deallocated", () => {
      expect(appDelegateSource).toMatch(/\[\s*weak\s+self\s*,\s*weak\s+rootView\s*\]/);
      expect(appDelegateSource).toContain("DispatchWorkItem");
      expect(appDelegateSource).toMatch(/\.cancel\(\)/);
      expect(appDelegateSource).toMatch(/deinit\s*\{[\s\S]*?\.cancel\(\)/);
      expect(appDelegateSource).toMatch(/!loadingView\.isHidden/);
    });

    it("records Crashlytics telemetry strictly when the stuck loadingView is dismissed", () => {
      expect(appDelegateSource).toMatch(
        /#if\s+canImport\(FirebaseCrashlytics\)[\s\S]*?import\s+FirebaseCrashlytics[\s\S]*?#endif/
      );
      expect(appDelegateSource).toMatch(
        /if\s+!loadingView\.isHidden\s*&&\s*loadingView\.superview\s*!=\s*nil\s*\{[\s\S]*?#if\s+canImport\(FirebaseCrashlytics\)[\s\S]*?Crashlytics\.crashlytics\(\)\.log\("startup\.ios_native_watchdog_triggered"\)[\s\S]*?Crashlytics\.crashlytics\(\)\.record\([\s\S]*?domain:\s*"com\.plyonest\.interval\.splash"[\s\S]*?code:\s*1001[\s\S]*?#endif[\s\S]*?\}/
      );
    });
  });
});
