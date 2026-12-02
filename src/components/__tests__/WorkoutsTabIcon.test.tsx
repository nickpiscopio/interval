import React from "react";
import { render } from "@testing-library/react-native";
import { WorkoutsTabIcon } from "../WorkoutsTabIcon";
import Colors from "../../constants/Colors";

describe("WorkoutsTabIcon", () => {
  it("renders filled active state using Colors.primary", () => {
    const { getByTestId } = render(
      <WorkoutsTabIcon active={true} color={Colors.primary} size={24} />
    );

    const icon = getByTestId("icon-workouts-tab");
    expect(icon).toBeTruthy();
    expect(getByTestId("workouts-tab-icon-filled")).toBeTruthy();
  });

  it("renders outline inactive state using secondary text color", () => {
    const { getByTestId, queryByTestId } = render(
      <WorkoutsTabIcon active={false} color={Colors.textScale.secondary} size={24} />
    );

    expect(getByTestId("icon-workouts-tab")).toBeTruthy();
    expect(getByTestId("workouts-tab-icon-outline")).toBeTruthy();
    expect(queryByTestId("workouts-tab-icon-filled")).toBeNull();
  });
});
