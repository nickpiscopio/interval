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
  const splashHiddenRef = useRef(false);

  const hideSplash = useCallback((isActive?: boolean) => {
    if (splashHiddenRef.current) {
      return;
    }
    const currentlyActive = isActive ?? AppState.currentState === "active";
    SplashScreen.hideAsync()
      .then(() => {
        if (currentlyActive) {
          splashHiddenRef.current = true;
        }
      })
      .catch(() => {
        // Leave splashHiddenRef false so AppState "active" or safety timeout retries.
      });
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
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (
        nextState === "active" &&
        isLoadingCompleteRef.current &&
        !splashHiddenRef.current
      ) {
        hideSplash(true);
      }
    });

    return () => {
      subscription?.remove();
    };
  }, [hideSplash]);

  useEffect(() => {
    const safetyTimer = setTimeout(() => {
      if (!splashHiddenRef.current) {
        hideSplash();
      }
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
