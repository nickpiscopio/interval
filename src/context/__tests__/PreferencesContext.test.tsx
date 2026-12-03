import React from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { render, fireEvent, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { PreferencesProvider, usePreferences } from "../PreferencesContext";
import { USER_PREFERENCES_KEY } from "../../services/preferencesService";

function Consumer({ label }: { label: string }) {
  const {
    weightUnit,
    selectedEquipment,
    setWeightUnit,
    setSelectedEquipment,
    isLoaded,
  } = usePreferences();
  return (
    <View>
      <Text testID={`unit-${label}`}>{weightUnit}</Text>
      <Text testID={`equipment-${label}`}>{selectedEquipment.join(",")}</Text>
      <Text testID={`loaded-${label}`}>{isLoaded ? "loaded" : "loading"}</Text>
      <TouchableOpacity
        testID={`set-kg-${label}`}
        onPress={() => void setWeightUnit("kg")}
      >
        <Text>kg</Text>
      </TouchableOpacity>
      <TouchableOpacity
        testID={`set-lbs-${label}`}
        onPress={() => void setWeightUnit("lbs")}
      >
        <Text>lbs</Text>
      </TouchableOpacity>
      <TouchableOpacity
        testID={`set-barbell-${label}`}
        onPress={() => void setSelectedEquipment(["barbell", "bench"])}
      >
        <Text>barbell</Text>
      </TouchableOpacity>
    </View>
  );
}

describe("PreferencesContext", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
  });

  it("loads persisted preference and synchronizes updates across multiple consumers", async () => {
    await AsyncStorage.setItem(
      USER_PREFERENCES_KEY,
      JSON.stringify({ weightUnit: "kg" })
    );

    const { getByTestId } = render(
      <PreferencesProvider>
        <Consumer label="a" />
        <Consumer label="b" />
      </PreferencesProvider>
    );

    await waitFor(() => {
      expect(getByTestId("loaded-a").props.children).toBe("loaded");
      expect(getByTestId("unit-a").props.children).toBe("kg");
      expect(getByTestId("unit-b").props.children).toBe("kg");
      expect(getByTestId("equipment-a").props.children).toBe("bodyweight,dumbbells");
      expect(getByTestId("equipment-b").props.children).toBe("bodyweight,dumbbells");
    });

    fireEvent.press(getByTestId("set-lbs-a"));

    await waitFor(async () => {
      expect(getByTestId("unit-a").props.children).toBe("lbs");
      expect(getByTestId("unit-b").props.children).toBe("lbs");
      const stored = await AsyncStorage.getItem(USER_PREFERENCES_KEY);
      expect(stored).toBe(
        JSON.stringify({
          weightUnit: "lbs",
          selectedEquipment: ["bodyweight", "dumbbells"],
          workoutLayout: "compact",
        })
      );
    });

    fireEvent.press(getByTestId("set-barbell-a"));

    await waitFor(async () => {
      expect(getByTestId("equipment-a").props.children).toBe("barbell,bench");
      expect(getByTestId("equipment-b").props.children).toBe("barbell,bench");
      const stored = await AsyncStorage.getItem(USER_PREFERENCES_KEY);
      expect(stored).toBe(
        JSON.stringify({
          weightUnit: "lbs",
          selectedEquipment: ["barbell", "bench"],
          workoutLayout: "compact",
        })
      );
    });
  });

  it("falls back cleanly to standalone AsyncStorage state when rendered outside PreferencesProvider", async () => {
    const { getByTestId } = render(<Consumer label="solo" />);

    await waitFor(() => {
      expect(getByTestId("loaded-solo").props.children).toBe("loaded");
      expect(getByTestId("unit-solo").props.children).toBe("lbs");
      expect(getByTestId("equipment-solo").props.children).toBe(
        "bodyweight,dumbbells"
      );
    });

    fireEvent.press(getByTestId("set-kg-solo"));

    await waitFor(async () => {
      expect(getByTestId("unit-solo").props.children).toBe("kg");
      const stored = await AsyncStorage.getItem(USER_PREFERENCES_KEY);
      expect(stored).toBe(
        JSON.stringify({
          weightUnit: "kg",
          selectedEquipment: ["bodyweight", "dumbbells"],
          workoutLayout: "compact",
        })
      );
    });
  });

  it("persists and shares workoutLayout, defaulting to compact", async () => {
    function LayoutConsumer() {
      const { workoutLayout, setWorkoutLayout, isLoaded } = usePreferences();
      return (
        <View>
          <Text testID="layout">{isLoaded ? workoutLayout : "loading"}</Text>
          <TouchableOpacity
            testID="set-expanded"
            onPress={() => void setWorkoutLayout("expanded")}
          >
            <Text>x</Text>
          </TouchableOpacity>
        </View>
      );
    }
    const { getByTestId } = render(
      <PreferencesProvider>
        <LayoutConsumer />
      </PreferencesProvider>
    );
    await waitFor(() =>
      expect(getByTestId("layout").props.children).toBe("compact")
    );
    fireEvent.press(getByTestId("set-expanded"));
    await waitFor(async () => {
      expect(getByTestId("layout").props.children).toBe("expanded");
      const stored = JSON.parse(
        (await AsyncStorage.getItem(USER_PREFERENCES_KEY)) as string
      );
      expect(stored.workoutLayout).toBe("expanded");
    });
  });
});
