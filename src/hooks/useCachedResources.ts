import * as Font from "expo-font";
import { useEffect, useState } from "react";
import {
  logBreadcrumb,
  recordNonFatalError,
} from "../services/crashlyticsService";

export const FONT_LOAD_TIMEOUT_MS = 3000;

export default function useCachedResources(): boolean {
  const [isLoadingComplete, setLoadingComplete] = useState(false);

  // Non-blocking fallback for Expo Go / dev environments without embedded native fonts
  useEffect(() => {
    let isMounted = true;
    let settled = false;

    const finishLoading = () => {
      if (isMounted) {
        setLoadingComplete(true);
      }
    };

    const timeoutId = setTimeout(() => {
      if (settled) {
        return;
      }
      settled = true;
      logBreadcrumb("startup:font_load_timeout");
      recordNonFatalError(
        new Error(`Font loading timed out after ${FONT_LOAD_TIMEOUT_MS}ms`),
        "resources.loadCachedResources.timeout"
      );
      finishLoading();
    }, FONT_LOAD_TIMEOUT_MS);

    async function loadResourcesAndDataAsync() {
      try {
        await Font.loadAsync({
          "Poppins-Regular": require("../../assets/fonts/Poppins-Regular.ttf"),
          "Poppins-Medium": require("../../assets/fonts/Poppins-Medium.ttf"),
          "Poppins-Bold": require("../../assets/fonts/Poppins-Bold.ttf"),
        });
      } catch (e) {
        if (!settled) {
          recordNonFatalError(e, "resources.loadCachedResources");
          console.warn(e);
        }
      } finally {
        clearTimeout(timeoutId);
        if (!settled) {
          settled = true;
          finishLoading();
        }
      }
    }

    loadResourcesAndDataAsync();

    return () => {
      isMounted = false;
      clearTimeout(timeoutId);
    };
  }, []);

  return isLoadingComplete;
}
