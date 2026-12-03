import React from "react";
import { StyleSheet } from "react-native";
import { render, fireEvent, waitFor } from "@testing-library/react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import AddWorkoutChooserScreen from "../AddWorkoutChooserScreen";
import { AlertProvider } from "../../context/AlertContext";
import { RADIUS, SHADOWS } from "../../constants/Spacing";
import Colors from "../../constants/Colors";

function renderScreen(props?: Partial<React.ComponentProps<typeof AddWorkoutChooserScreen>>) {
  const mockNavigation: any = {
    navigate: jest.fn(),
    goBack: jest.fn(),
  };

  const utils = render(
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AlertProvider>
        <AddWorkoutChooserScreen
          navigation={mockNavigation}
          route={{ key: "AddWorkoutChooser", name: "AddWorkoutChooser" } as any}
          {...props}
        />
      </AlertProvider>
    </GestureHandlerRootView>
  );

  return { ...utils, mockNavigation };
}

describe("AddWorkoutChooserScreen", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders all four borderless surface cards with SHADOWS.card and RADIUS.md tokens", () => {
    const { getByTestId, getByText } = renderScreen();

    expect(getByText("Add Workout")).toBeTruthy();
    expect(getByText("Generate Weight Lifting Workout")).toBeTruthy();
    expect(getByText("Generate HIIT Workout")).toBeTruthy();
    expect(getByText("Create Weight Lifting Workout Manually")).toBeTruthy();
    expect(getByText("Create Timer Manually")).toBeTruthy();

    const cardIds = [
      "chooser-generate-lifting",
      "chooser-generate-hiit",
      "chooser-create-lifting",
      "chooser-create-timer",
    ];

    for (const id of cardIds) {
      const style = StyleSheet.flatten(getByTestId(id).props.style);
      expect(style).toEqual(
        expect.objectContaining({
          backgroundColor: Colors.surface.card,
          borderRadius: RADIUS.md,
          elevation: SHADOWS.card.elevation,
          shadowOpacity: SHADOWS.card.shadowOpacity,
        })
      );
      expect(style.borderWidth).toBeUndefined();
    }
  });

  it("navigates to GenerateTimer and CreateTimer when HIIT and manual Timer cards are pressed", () => {
    const { getByTestId, mockNavigation } = renderScreen();

    fireEvent.press(getByTestId("chooser-generate-hiit"));
    expect(mockNavigation.navigate).toHaveBeenCalledWith("GenerateTimer");

    fireEvent.press(getByTestId("chooser-create-timer"));
    expect(mockNavigation.navigate).toHaveBeenCalledWith("CreateTimer");
  });

  it("navigates back when header back button is pressed and renders left-aligned ScreenHeader", () => {
    const { getByTestId, getByRole, mockNavigation } = renderScreen();

    const headerTitle = getByRole("header");
    expect(headerTitle.props.children).toBe("Add Workout");
    expect(StyleSheet.flatten(headerTitle.props.style).textAlign).toBe("left");
    expect(getByTestId("icon-arrow-back")).toBeTruthy();

    fireEvent.press(getByTestId("header-back-button"));
    expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
  });

  it("navigates to GenerateLiftingWorkout and CreateLiftingWorkout when Weight Lifting cards are pressed", () => {
    const { getByTestId, mockNavigation } = renderScreen();

    fireEvent.press(getByTestId("chooser-generate-lifting"));
    expect(mockNavigation.navigate).toHaveBeenCalledWith(
      "GenerateLiftingWorkout"
    );

    fireEvent.press(getByTestId("chooser-create-lifting"));
    expect(mockNavigation.navigate).toHaveBeenCalledWith("CreateLiftingWorkout");
  });
});
