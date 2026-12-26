import { useCallback, useEffect } from "react";
import { AppState } from "react-native";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";

import ErrorBoundary from "./src/components/ErrorBoundary";
import { RootKeyboardViewport } from "./src/components/RootKeyboardViewport";
import useCachedResources from "./src/hooks/useCachedResources";
import Navigation from "./src/navigation";
import { AlertProvider } from "./src/context/AlertContext";
import { ToastProvider } from "./src/context/ToastContext";
import { PreferencesProvider } from "./src/context/PreferencesContext";
import { AchievementAlertProvider } from "./src/context/AchievementAlertContext";
import { getLocale } from "./src/i18n";
import { initAnalytics } from "./src/services/analyticsService";
import {
  initCrashlytics,
  logBreadcrumb,
  recordNonFatalError,
  setTelemetryAttribute,
} from "./src/services/crashlyticsService";
import { warmupTimerNameModel } from "./src/services/timerNameService";
import { recoverKilledWorkoutSession } from "./src/services/workoutCheckpointService";

export const LLM_WARMUP_DELAY_MS = 1500;

type IdleCallbackHandle = number;
type GlobalWithIdleCallback = typeof globalThis & {
  requestIdleCallback?: (
    callback: () => void,
    options?: { timeout?: number }
  ) => IdleCallbackHandle;
  cancelIdleCallback?: (handle: IdleCallbackHandle) => void;
};

export default function App() {
  useCachedResources();

  const hideSplash = useCallback(() => {
    try {
      const result = SplashScreen.hideAsync();
      if (result && typeof result.catch === "function") {
        result.catch(() => {
          // Swallow native hide errors so subsequent lifecycle triggers can retry safely.
        });
      }
    } catch {
      // Swallow synchronous native errors so subsequent lifecycle triggers can retry safely.
    }
  }, []);

  const handleRootLayout = useCallback(() => {
    logBreadcrumb("startup.root_layout");
    hideSplash();
  }, [hideSplash]);

  useEffect(() => {
    void initAnalytics();
    void initCrashlytics();
    void setTelemetryAttribute("locale", getLocale());
    logBreadcrumb("startup.app_mounted");
    void recoverKilledWorkoutSession().catch((error) => {
      recordNonFatalError(error, "startup.recoverKilledWorkoutSession");
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    let idleHandle: IdleCallbackHandle | null = null;
    let warmupTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleDelayedWarmup = () => {
      if (cancelled) {
        return;
      }
      warmupTimer = setTimeout(() => {
        if (!cancelled) {
          logBreadcrumb("startup.warmup_timer_name_model");
          void warmupTimerNameModel();
        }
      }, LLM_WARMUP_DELAY_MS);
    };

    const globalWithIdle = globalThis as GlobalWithIdleCallback;
    if (typeof globalWithIdle.requestIdleCallback === "function") {
      idleHandle = globalWithIdle.requestIdleCallback(scheduleDelayedWarmup);
    } else {
      scheduleDelayedWarmup();
    }

    return () => {
      cancelled = true;
      if (
        idleHandle !== null &&
        typeof globalWithIdle.cancelIdleCallback === "function"
      ) {
        globalWithIdle.cancelIdleCallback(idleHandle);
      }
      if (warmupTimer !== null) {
        clearTimeout(warmupTimer);
      }
    };
  }, []);

  useEffect(() => {
    hideSplash();
  }, [hideSplash]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        hideSplash();
      }
    });

    return () => {
      subscription?.remove();
    };
  }, [hideSplash]);

  return (
    <ErrorBoundary>
      <GestureHandlerRootView
        testID="app-root-view"
        style={{ flex: 1 }}
        onLayout={handleRootLayout}
      >
        <SafeAreaProvider>
          <RootKeyboardViewport testID="root-keyboard-viewport">
            <BottomSheetModalProvider>
              <PreferencesProvider>
                <AlertProvider>
                  <ToastProvider>
                    <AchievementAlertProvider>
                      <Navigation />
                      <StatusBar style="dark" />
                    </AchievementAlertProvider>
                  </ToastProvider>
                </AlertProvider>
              </PreferencesProvider>
            </BottomSheetModalProvider>
          </RootKeyboardViewport>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </ErrorBoundary>
  );
}
