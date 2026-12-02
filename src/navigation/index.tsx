/**
 * If you are not familiar with React Navigation, refer to the "Fundamentals" guide:
 * https://reactnavigation.org/docs/getting-started
 *
 */
import {
  NavigationContainer,
  useNavigationContainerRef,
} from "@react-navigation/native";
import {
  createStackNavigator,
  CardStyleInterpolators,
} from "@react-navigation/stack";
import * as React from "react";

import SelectTimerScreen from "../screens/SelectTimerScreen";
import AddWorkoutChooserScreen from "../screens/AddWorkoutChooserScreen";
import NotFoundScreen from "../screens/NotFoundScreen";
import { RootStackParamList } from "../types";
import LinkingConfiguration from "./LinkingConfiguration";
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
import {
  resetActiveRootTab,
  resolveRouteScreenName,
  trackScreenIfChanged,
} from "./screenTracking";

export default function Navigation() {
  const navigationRef = useNavigationContainerRef<RootStackParamList>();

  React.useEffect(() => {
    resetActiveRootTab();
  }, []);

  const syncCurrentScreen = () => {
    const currentScreen = resolveRouteScreenName(
      navigationRef.getCurrentRoute()?.name
    );
    trackScreenIfChanged(currentScreen);
  };

  return (
    <NavigationContainer
      ref={navigationRef}
      linking={LinkingConfiguration}
      onReady={syncCurrentScreen}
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
        gestureEnabled: true,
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
      <Stack.Screen name="NotFound" component={NotFoundScreen} />
    </Stack.Navigator>
  );
}
