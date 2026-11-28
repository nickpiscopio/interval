import { View, ViewStyle, Pressable, StyleSheet } from "react-native";

import { IntervalImage } from "../enum/IntervalImage";
import Spacing from "../constants/Spacing";
import Colors from "../constants/Colors";

export function ImageButton({
  intervalImage,
  backgroundColor,
  onPress,
  style,
}: {
  intervalImage: IntervalImage;
  gradientColors?: string[];
  backgroundColor?: string;
  onPress: Function;
  style?: ViewStyle | ViewStyle[];
}) {
  function onPressHandler() {
    onPress();
  }

  function getBackgroundColor(): string {
    return backgroundColor
      ? backgroundColor
      : Colors.background.button.image.unpressed;
  }

  return (
    <View style={style}>
      <Pressable onPress={onPressHandler}>
        {({ pressed }) => (
          <View
            style={[
              styles.unpressedBackground,
              pressed && styles.pressedBackground,
            ]}
          >
            <View
              style={[styles.image, { backgroundColor: getBackgroundColor() }]}
            >
              {intervalImage}
            </View>
          </View>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  unpressedBackground: {
    opacity: 1,
    borderRadius: Spacing.button.borderRadius,
  },
  pressedBackground: {
    opacity: 0.8,
  },
  image: {
    borderRadius: Spacing.button.borderRadius,
    margin: Spacing.xs,
    padding: Spacing.sm,
    minWidth: Spacing.touchTarget.min,
    minHeight: Spacing.touchTarget.min,
    justifyContent: "center",
    alignItems: "center",
  },
});
