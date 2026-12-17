import React from "react";
import {
  Keyboard,
  LayoutChangeEvent,
  Text,
  TextInput,
} from "react-native";
import Animated from "react-native-reanimated";

import Colors from "../constants/Colors";
import {
  EDITOR_NAME_MAX_LINES,
  editorHeaderStyles,
} from "../hooks/useCollapsibleEditorHeader";

export interface CollapsibleEditorTitleProps {
  value: string;
  onChangeText: (text: string) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  placeholder: string;
  accessibilityLabel: string;
  inputRef: React.RefObject<React.ComponentRef<typeof TextInput> | null>;
  isCollapsed: boolean;
  titleContainerAnimatedStyle: React.ComponentProps<
    typeof Animated.View
  >["style"];
  titleInputAnimatedStyle: React.ComponentProps<typeof Animated.View>["style"];
  collapsedTitleAnimatedStyle: React.ComponentProps<
    typeof Animated.View
  >["style"];
  onTitleInputLayout?: (event: LayoutChangeEvent) => void;
  onCollapsedTitleLayout?: (event: LayoutChangeEvent) => void;
  titleContainerTestID?: string;
  inputTestID: string;
  inputLayerTestID: string;
  collapsedLayerTestID: string;
  collapsedNameTestID: string;
}

/**
 * Shared animated title cross-fade between the editable multiline header input
 * (expanded state) and the bold collapsed header title (collapsed state) across
 * Timer, Weight Lifting Workout, and Routine editors.
 */
export function CollapsibleEditorTitle({
  value,
  onChangeText,
  onFocus,
  onBlur,
  placeholder,
  accessibilityLabel,
  inputRef,
  isCollapsed,
  titleContainerAnimatedStyle,
  titleInputAnimatedStyle,
  collapsedTitleAnimatedStyle,
  onTitleInputLayout,
  onCollapsedTitleLayout,
  titleContainerTestID,
  inputTestID,
  inputLayerTestID,
  collapsedLayerTestID,
  collapsedNameTestID,
}: CollapsibleEditorTitleProps) {
  const trimmedDisplayName = value.trim();

  return (
    <Animated.View
      testID={titleContainerTestID}
      style={[
        editorHeaderStyles.titleTransitionContainer,
        titleContainerAnimatedStyle,
      ]}
    >
      <Animated.View
        testID={inputLayerTestID}
        onLayout={onTitleInputLayout}
        pointerEvents={isCollapsed ? "none" : "auto"}
        accessibilityElementsHidden={isCollapsed}
        importantForAccessibility={
          isCollapsed ? "no-hide-descendants" : "auto"
        }
        style={[editorHeaderStyles.titleInputOverlay, titleInputAnimatedStyle]}
      >
        <TextInput
          ref={inputRef}
          testID={inputTestID}
          accessibilityLabel={accessibilityLabel}
          style={editorHeaderStyles.headerTextInput}
          value={value}
          onChangeText={onChangeText}
          onFocus={onFocus}
          onBlur={onBlur}
          placeholder={placeholder}
          placeholderTextColor={Colors.textScale.muted}
          editable={!isCollapsed}
          multiline
          blurOnSubmit
          returnKeyType="done"
          onSubmitEditing={() => Keyboard.dismiss()}
        />
      </Animated.View>

      <Animated.View
        testID={collapsedLayerTestID}
        onLayout={onCollapsedTitleLayout}
        pointerEvents="none"
        accessibilityElementsHidden={!isCollapsed}
        importantForAccessibility={
          isCollapsed ? "auto" : "no-hide-descendants"
        }
        style={[
          editorHeaderStyles.collapsedTitleOverlay,
          collapsedTitleAnimatedStyle,
        ]}
      >
        <Text
          testID={collapsedNameTestID}
          numberOfLines={EDITOR_NAME_MAX_LINES}
          ellipsizeMode="tail"
          style={[
            editorHeaderStyles.collapsedNameText,
            !trimmedDisplayName && editorHeaderStyles.collapsedNamePlaceholder,
          ]}
        >
          {trimmedDisplayName || placeholder}
        </Text>
      </Animated.View>
    </Animated.View>
  );
}
