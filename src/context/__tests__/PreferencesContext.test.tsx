import React from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { render, fireEvent, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { PreferencesProvider, usePreferences } from "../PreferencesContext";
import { USER_PREFERENCES_KEY } from "../../services/preferencesService";

function Consumer({ label }: { label: string }) {
  const { weightUnit, setWeightUnit, isLoaded } = usePreferences();
  return (
    <View>
      <Text testID={`unit-${label}`}>{weightUnit}</Text>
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
    });

    fireEvent.press(getByTestId("set-lbs-a"));

    await waitFor(async () => {
      expect(getByTestId("unit-a").props.children).toBe("lbs");
      expect(getByTestId("unit-b").props.children).toBe("lbs");
      const stored = await AsyncStorage.getItem(USER_PREFERENCES_KEY);
      expect(stored).toBe(JSON.stringify({ weightUnit: "lbs" }));
    });
  });

  it("falls back cleanly to standalone AsyncStorage state when rendered outside PreferencesProvider", async () => {
    const { getByTestId } = render(<Consumer label="solo" />);

    await waitFor(() => {
      expect(getByTestId("loaded-solo").props.children).toBe("loaded");
      expect(getByTestId("unit-solo").props.children).toBe("lbs");
    });

    fireEvent.press(getByTestId("set-kg-solo"));

    await waitFor(async () => {
      expect(getByTestId("unit-solo").props.children).toBe("kg");
      const stored = await AsyncStorage.getItem(USER_PREFERENCES_KEY);
      expect(stored).toBe(JSON.stringify({ weightUnit: "kg" }));
    });
  });
});
