/**
 * If you are not familiar with React Navigation, refer to the "Fundamentals" guide:
 * https://reactnavigation.org/docs/getting-started
 *
 */
import {
  CommonActions,
  NavigationContainer,
  useNavigationContainerRef,
} from "@react-navigation/native";
import {
  createStackNavigator,
  CardStyleInterpolators,
} from "@react-navigation/stack";
import * as Linking from "expo-linking";
import * as React from "react";

import SelectTimerScreen from "../screens/SelectTimerScreen";
import AddWorkoutChooserScreen from "../screens/AddWorkoutChooserScreen";
import { RootStackParamList } from "../types";
import LinkingConfiguration, {
  classifyDeepLinkUrl,
} from "./LinkingConfiguration";
import CreateTimerScreen from "../screens/CreateTimerScreen";
import CreateLiftingWorkoutScreen from "../screens/CreateLiftingWorkoutScreen";
import LiftingWorkoutScreen from "../screens/LiftingWorkoutScreen";
import CreateRoutineScreen from "../screens/CreateRoutineScreen";
import RoutineDetailScreen from "../screens/RoutineDetailScreen";
import TimerScreen from "../screens/TimerScreen";
import GenerateTimerScreen from "../screens/GenerateTimerScreen";
import GenerateLiftingWorkoutScreen from "../screens/GenerateLiftingWorkoutScreen";
import CompletionScreen from "../screens/CompletionScreen";
import AwardsScreen from "../screens/AwardsScreen";
import { useAlert } from "../context/AlertContext";
import { useToast } from "../context/ToastContext";
import { t } from "../i18n";
import { importFromUri } from "../services/importService";
import {
  resetActiveRootTab,
  resolveRouteScreenName,
  trackScreenIfChanged,
} from "./screenTracking";

export default function Navigation() {
  const navigationRef = useNavigationContainerRef<RootStackParamList>();
  const { showAlert } = useAlert();
  const { showToast } = useToast();
  const pendingDeepLinkUrlRef = React.useRef<string | null>(null);
  const isMountedRef = React.useRef(true);

  React.useEffect(() => {
    isMountedRef.current = true;
    resetActiveRootTab();
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const processDeepLinkUrl = React.useCallback(
    async (url: string) => {
      const kind = classifyDeepLinkUrl(url);
      if (kind !== "import" && kind !== "unrecognized" && kind !== "root") {
        return;
      }

      if (!navigationRef.isReady()) {
        pendingDeepLinkUrlRef.current = url;
        return;
      }

      if (kind === "root") {
        if (navigationRef.getCurrentRoute()?.name !== "Root") {
          navigationRef.dispatch(
            CommonActions.reset({
              index: 0,
              routes: [{ name: "Root" }],
            })
          );
        }
        return;
      }

      if (kind === "unrecognized") {
        showAlert({
          title: t("notFound.title"),
          message: t("notFound.message"),
          icon: "warning",
          buttons: [{ text: t("common.ok"), style: "default" }],
        });
        return;
      }

      const result = await importFromUri(url);
      if (!isMountedRef.current) {
        return;
      }

      if (!result.ok) {
        showAlert({
          title: t("common.importErrorTitle"),
          message: t("common.importErrorMessage"),
          icon: "error",
          buttons: [{ text: t("common.ok"), style: "default" }],
        });
        return;
      }

      showToast(t("common.savedToast", { name: result.displayName }));

      if (result.type === "timer") {
        navigationRef.dispatch(
          CommonActions.reset({
            index: 1,
            routes: [
              { name: "Root" },
              {
                name: "CreateTimer",
                params: { timer: result.timer, doneMode: true },
              },
            ],
          })
        );
        return;
      }

      if (result.type === "lifting") {
        navigationRef.dispatch(
          CommonActions.reset({
            index: 1,
            routes: [
              { name: "Root" },
              {
                name: "CreateLiftingWorkout",
                params: { workout: result.workout, doneMode: true },
              },
            ],
          })
        );
        return;
      }

      navigationRef.dispatch(
        CommonActions.reset({
          index: 1,
          routes: [
            { name: "Root" },
            {
              name: "CreateRoutine",
              params: { routine: result.routine, doneMode: true },
            },
          ],
        })
      );
    },
    [navigationRef, showAlert, showToast]
  );

  React.useEffect(() => {
    let active = true;

    void Promise.resolve(Linking.getInitialURL())
      .then((initialUrl) => {
        if (!active || !initialUrl) {
          return;
        }
        void processDeepLinkUrl(initialUrl);
      })
      .catch(() => {
        // Swallow Linking.getInitialURL errors safely
      });

    const subscription = Linking.addEventListener("url", ({ url }) => {
      if (!url) {
        return;
      }
      void processDeepLinkUrl(url);
    });

    return () => {
      active = false;
      subscription?.remove();
    };
  }, [processDeepLinkUrl]);

  const syncCurrentScreen = () => {
    const currentScreen = resolveRouteScreenName(
      navigationRef.getCurrentRoute()?.name
    );
    trackScreenIfChanged(currentScreen);
  };

  const handleReady = () => {
    syncCurrentScreen();
    const pendingUrl = pendingDeepLinkUrlRef.current;
    if (pendingUrl) {
      pendingDeepLinkUrlRef.current = null;
      void processDeepLinkUrl(pendingUrl);
    }
  };

  return (
    <NavigationContainer
      ref={navigationRef}
      linking={LinkingConfiguration}
      onReady={handleReady}
      onStateChange={syncCurrentScreen}
    >
      <RootNavigator />
    </NavigationContainer>
  );
}

/**
 * A root stack navigator is often used for displaying modals on top of all other content.
 * https://reactnavigation.org/docs/modal
 */
const Stack = createStackNavigator<RootStackParamList>();

function RootNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        presentation: "card",
        gestureEnabled: false,
        cardStyleInterpolator: CardStyleInterpolators.forHorizontalIOS,
        cardStyle: { backgroundColor: "#F9FAFB" },
      }}
    >
      <Stack.Screen name="Root" component={SelectTimerScreen} />
      <Stack.Screen name="AddWorkoutChooser" component={AddWorkoutChooserScreen} />
      <Stack.Screen name="CreateTimer" component={CreateTimerScreen} />
      <Stack.Screen
        name="CreateLiftingWorkout"
        component={CreateLiftingWorkoutScreen}
      />
      <Stack.Screen name="LiftingWorkout" component={LiftingWorkoutScreen} />
      <Stack.Screen name="CreateRoutine" component={CreateRoutineScreen} />
      <Stack.Screen name="RoutineDetail" component={RoutineDetailScreen} />
      <Stack.Screen name="Timer" component={TimerScreen} />
      <Stack.Screen name="GenerateTimer" component={GenerateTimerScreen} />
      <Stack.Screen
        name="GenerateLiftingWorkout"
        component={GenerateLiftingWorkoutScreen}
      />
      <Stack.Screen name="Completion" component={CompletionScreen} />
      <Stack.Screen name="Awards" component={AwardsScreen} />
    </Stack.Navigator>
  );
}
