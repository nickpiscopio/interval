import { View, StyleSheet, Pressable, Text, ViewStyle } from "react-native";

import Colors from "../constants/Colors";
import FontSize from "../constants/FontSize";
import Spacing, { RADIUS, SHADOWS } from "../constants/Spacing";

export function PrimaryButton({
  title,
  onPress,
  styles,
}: {
  title: string;
  onPress: Function;
  styles?: ViewStyle;
}) {
  function onPressHandler() {
    onPress();
  }

  function getPrimaryColor(isPressed: boolean): string {
    return isPressed ? Colors.primaryDark : Colors.primary;
  }

  function getShadowStyles(isPressed: boolean): ViewStyle[] {
    return isPressed
      ? [componentStyles.pressedShadowProp, componentStyles.pressedElevation]
      : [componentStyles.shadowProp, componentStyles.elevation];
  }

  return (
    <View style={styles}>
      <Pressable onPress={onPressHandler}>
        {({ pressed }) => (
          <View
            testID="primary-button-surface"
            style={[
              componentStyles.button,
              { backgroundColor: getPrimaryColor(pressed) },
              getShadowStyles(pressed),
            ]}
          >
            <Text style={componentStyles.buttonText}>{title}</Text>
          </View>
        )}
      </Pressable>
    </View>
  );
}

const componentStyles = StyleSheet.create({
  button: {
    paddingHorizontal: Spacing.button.horizontal,
    paddingVertical: Spacing.button.vertical,
    minHeight: Spacing.touchTarget.cta,
    borderRadius: RADIUS.md,
    justifyContent: "center",
    alignItems: "center",
  },
  buttonText: {
    color: Colors.white,
    fontFamily: "Poppins-Bold",
    fontSize: FontSize.button.title,
    textAlign: "center",
  },
  shadowProp: {
    ...SHADOWS.card,
  },
  pressedShadowProp: {
    ...SHADOWS.floating,
  },
  elevation: {
    elevation: 3,
  },
  pressedElevation: {
    elevation: 5,
  },
});
