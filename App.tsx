import { useCallback, useEffect, useRef } from "react";
import { AppState } from "react-native";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";

import ErrorBoundary from "./src/components/ErrorBoundary";
import useCachedResources from "./src/hooks/useCachedResources";
import Navigation from "./src/navigation";
import { AlertProvider } from "./src/context/AlertContext";
import { PreferencesProvider } from "./src/context/PreferencesContext";
import { AchievementAlertProvider } from "./src/context/AchievementAlertContext";
import { getLocale } from "./src/i18n";
import { initAnalytics } from "./src/services/analyticsService";
import {
  initCrashlytics,
  setTelemetryAttribute,
} from "./src/services/crashlyticsService";
import { warmupTimerNameModel } from "./src/services/timerNameService";

export const SPLASH_SAFETY_TIMEOUT_MS = 5000;

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function App() {
  const isLoadingComplete = useCachedResources();
  const isLoadingCompleteRef = useRef(isLoadingComplete);
  isLoadingCompleteRef.current = isLoadingComplete;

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
    if (isLoadingCompleteRef.current) {
      hideSplash();
    }
  }, [hideSplash]);

  useEffect(() => {
    void initAnalytics();
    void initCrashlytics();
    void setTelemetryAttribute("locale", getLocale());
    void warmupTimerNameModel();
  }, []);

  useEffect(() => {
    if (isLoadingComplete) {
      hideSplash();
    }
  }, [isLoadingComplete, hideSplash]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active" && isLoadingCompleteRef.current) {
        hideSplash();
      }
    });

    return () => {
      subscription?.remove();
    };
  }, [hideSplash]);

  useEffect(() => {
    const safetyTimer = setTimeout(() => {
      hideSplash();
    }, SPLASH_SAFETY_TIMEOUT_MS);

    return () => {
      clearTimeout(safetyTimer);
    };
  }, [hideSplash]);

  if (!isLoadingComplete) {
    return null;
  } else {
    return (
      <ErrorBoundary>
        <GestureHandlerRootView
          testID="app-root-view"
          style={{ flex: 1 }}
          onLayout={handleRootLayout}
        >
          <SafeAreaProvider>
            <BottomSheetModalProvider>
              <PreferencesProvider>
                <AlertProvider>
                  <AchievementAlertProvider>
                    <Navigation />
                    <StatusBar style="dark" />
                  </AchievementAlertProvider>
                </AlertProvider>
              </PreferencesProvider>
            </BottomSheetModalProvider>
          </SafeAreaProvider>
        </GestureHandlerRootView>
      </ErrorBoundary>
    );
  }
}
