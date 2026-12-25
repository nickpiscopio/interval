import React from "react";
import { AppState, FlatList, Keyboard, Platform, Share, StyleSheet, TextInput } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import {
  render,
  fireEvent,
  waitFor,
  act,
  within,
} from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { logEvent as firebaseLogEvent } from "@react-native-firebase/analytics";
import { recordError as firebaseRecordError } from "@react-native-firebase/crashlytics";
import CreateTimerScreen from "../CreateTimerScreen";
import { AlertProvider } from "../../context/AlertContext";
import { ToastProvider } from "../../context/ToastContext";
import { INTERVAL_COLOR_PALETTE, INTERVAL_COLORS } from "../../model/Interval";
import { Timer } from "../../model/Timer";
import { UNIFIED_WORKOUT_ORDER_STORAGE_KEY } from "../../services/liftingService";
import {
  buildTimerShareLink,
  decodeShareLink,
} from "../../utils/timerSharing";
import {
  EDITOR_NAME_MAX_LINES,
  HEADER_TRANSITION_LOCKOUT_MS,
  PRIMARY_FAB_SIZE,
  UNCLAMPED_HEADER_MAX_HEIGHT,
  UNDO_FAB_SIZE,
} from "../../hooks/useCollapsibleEditorHeader";

import Colors from "../../constants/Colors";
import FontSize from "../../constants/FontSize";
import Spacing, { RADIUS, TOUCH_TARGET } from "../../constants/Spacing";

function renderCreateTimerScreen(routeParams?: {
  timer?: Timer;
  doneMode?: boolean;
}) {
  const beforeRemoveListeners = new Set<(e: any) => void>();
  const mockNavigation: any = {
    setOptions: jest.fn(),
    navigate: jest.fn(),
    goBack: jest.fn(),
    popToTop: jest.fn(),
    dispatch: jest.fn(),
    addListener: jest.fn((event: string, cb: (e: any) => void) => {
      if (event === "beforeRemove") {
        beforeRemoveListeners.add(cb);
      }
      return () => {
        beforeRemoveListeners.delete(cb);
      };
    }),
  };

  function emitBeforeRemove(action: any = { type: "GO_BACK" }) {
    const preventDefault = jest.fn();
    act(() => {
      beforeRemoveListeners.forEach((cb) => {
        cb({
          preventDefault,
          data: { action },
        });
      });
    });
    return { preventDefault, action };
  }

  const utils = render(
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ToastProvider>
        <AlertProvider>
          <CreateTimerScreen
            navigation={mockNavigation}
            route={(routeParams ? { params: routeParams } : {}) as any}
          />
        </AlertProvider>
      </ToastProvider>
    </GestureHandlerRootView>
  );

  return { ...utils, mockNavigation, emitBeforeRemove };
}

function makeScrollEvent(
  y: number,
  contentHeight = 900,
  viewportHeight = 400
) {
  return {
    nativeEvent: {
      contentOffset: { x: 0, y },
      contentSize: { width: 375, height: contentHeight },
      layoutMeasurement: { width: 375, height: viewportHeight },
    },
  };
}

describe("CreateTimerScreen", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
  });

  it("renders unified collapsible top header card, default intervals, + FAB, and removes Timer Details title and Save button in create mode", () => {
    const {
      getByText,
      getByPlaceholderText,
      getByTestId,
      queryByText,
      queryByTestId,
    } = renderCreateTimerScreen();

    // Top collapsible header card replaces bottom-docked Timer Details card
    const headerCard = getByTestId("timer-editor-header");
    const headerCardStyle = StyleSheet.flatten(headerCard.props.style);
    expect(headerCardStyle.borderBottomLeftRadius).toBe(RADIUS.md);
    expect(headerCardStyle.borderBottomRightRadius).toBe(RADIUS.md);
    expect(queryByTestId("bottom-docked-container")).toBeNull();
    expect(queryByText("Timer Details")).toBeNull();
    expect(queryByTestId("btn-save-timer")).toBeNull();
    expect(queryByTestId("icon-save-outline")).toBeNull();
    expect(queryByTestId("btn-timer-menu")).toBeNull();
    expect(queryByTestId("timer-editor-header-shadow")).toBeNull();

    // Row 1: [Back] [Name] (Kebab hidden in create mode; Workout Color lives in Row 2)
    const headerRow = getByTestId("timer-header-content");
    const nameInput = within(headerRow).getByPlaceholderText("Morning Blast");
    expect(nameInput.props.multiline).toBe(true);
    expect(within(headerRow).queryByTestId("workout-color-trigger")).toBeNull();

    const rowChildren = headerRow.props.children.filter(Boolean);
    const backIdx = rowChildren.findIndex(
      (child: any) => child?.props?.testID === "btn-back-create-timer"
    );
    const nameFieldIdx = rowChildren.findIndex(
      (child: any) => child?.props?.testID === "timer-header-name-field"
    );
    expect(backIdx).toBeGreaterThan(-1);
    expect(nameFieldIdx).toBeGreaterThan(backIdx);

    expect(getByText("High Interval")).toBeTruthy();
    expect(getByText("Low Interval")).toBeTruthy();

    // Bottom-right 56x56 + FAB for Add Interval; Undo hidden when clean
    const addFab = getByTestId("btn-add-interval");
    expect(addFab.props.accessibilityLabel).toBe("Add Interval");
    const fabStyle = StyleSheet.flatten(addFab.props.style);
    expect(fabStyle.width).toBe(PRIMARY_FAB_SIZE);
    expect(fabStyle.height).toBe(PRIMARY_FAB_SIZE);
    expect(fabStyle.shadowColor).toBe("#000000");
    expect(fabStyle.elevation).toBe(6);
    expect(queryByTestId("btn-undo-timer")).toBeNull();

    // Row 2: indented under name field -> [Rounds + Total Time / − count +] | [Color / 2x4 palette] | [1px divider] [44x44 Play]
    const bottomRow = getByTestId("timer-header-bottom-row");
    const bottomRowStyle = StyleSheet.flatten(bottomRow.props.style);
    expect(bottomRowStyle.marginTop).toBe(Spacing.md);
    expect(bottomRowStyle.paddingLeft).toBe(
      Spacing.screen + TOUCH_TARGET.icon - 10 + Spacing.sm
    );
    expect(bottomRowStyle.paddingRight).toBe(Spacing.screen);
    expect(bottomRowStyle.flexDirection).toBe("row");

    expect(queryByTestId("workout-color-trigger")).toBeNull();
    expect(queryByTestId("workout-color-tray")).toBeNull();

    // Left half: "Rounds" Input Label + single-line Total Time chip above full-width rocker (no "Rounds" inside rocker)
    const roundsSection = within(bottomRow).getByTestId(
      "timer-header-rounds-section"
    );
    const roundsSectionStyle = StyleSheet.flatten(roundsSection.props.style);
    expect(roundsSectionStyle.flex).toBe(1);
    expect(roundsSectionStyle.minWidth).toBe(0);

    const roundsLabelRow = within(roundsSection).getByTestId(
      "timer-header-rounds-label-row"
    );
    const roundsLabelRowStyle = StyleSheet.flatten(roundsLabelRow.props.style);
    expect(roundsLabelRowStyle.flexDirection).toBe("row");
    expect(roundsLabelRowStyle.justifyContent).toBe("space-between");
    const roundsLabel = within(roundsLabelRow).getByTestId(
      "timer-header-rounds-label"
    );
    expect(roundsLabel.props.children).toBe("Rounds");
    const roundsLabelStyle = StyleSheet.flatten(roundsLabel.props.style);
    expect(roundsLabelStyle.fontSize).toBe(FontSize.xs);
    expect(roundsLabelStyle.fontFamily).toBe(FontSize.fontFamily.bold);
    expect(roundsLabelStyle.color).toBe(Colors.textScale.secondary);

    const totalTimeBadge = within(roundsLabelRow).getByTestId(
      "timer-total-time-badge"
    );
    expect(totalTimeBadge.props.accessibilityLabel).toBe("Total Time: 2m 15s");
    const totalTimeText = within(totalTimeBadge).getByText("2m 15s");
    expect(totalTimeText.props.numberOfLines).toBe(1);

    const roundsControl = within(roundsSection).getByTestId(
      "timer-rounds-control"
    );
    const roundsControlStyle = StyleSheet.flatten(roundsControl.props.style);
    expect(roundsControlStyle.minHeight).toBe(TOUCH_TARGET.min);
    expect(roundsControlStyle.flex).toBe(1);
    expect(within(roundsControl).getByTestId("btn-rounds-decrement")).toBeTruthy();
    expect(within(roundsControl).getByText("3")).toBeTruthy();
    expect(within(roundsControl).getByTestId("btn-rounds-increment")).toBeTruthy();
    expect(within(roundsControl).queryByText("Rounds")).toBeNull();

    // Right half: "Color" Input Label above borderless 2x4 inline palette (22px swatches)
    const colorSection = within(bottomRow).getByTestId(
      "timer-header-color-section"
    );
    const colorSectionStyle = StyleSheet.flatten(colorSection.props.style);
    expect(colorSectionStyle.flex).toBe(1);
    expect(colorSectionStyle.minWidth).toBe(0);
    expect(colorSectionStyle.paddingHorizontal).toBe(Spacing.sm);

    const colorLabelRow = within(colorSection).getByTestId(
      "timer-header-color-label-row"
    );
    const colorLabelRowStyle = StyleSheet.flatten(colorLabelRow.props.style);
    expect(colorLabelRowStyle.minHeight).toBe(roundsLabelRowStyle.minHeight);
    expect(colorLabelRowStyle.marginBottom).toBe(
      roundsLabelRowStyle.marginBottom
    );

    const colorLabel = within(colorLabelRow).getByTestId(
      "timer-header-color-label"
    );
    expect(colorLabel.props.children).toBe("Color");
    const colorLabelStyle = StyleSheet.flatten(colorLabel.props.style);
    expect(colorLabelStyle.fontSize).toBe(FontSize.xs);
    expect(colorLabelStyle.fontFamily).toBe(FontSize.fontFamily.bold);
    expect(colorLabelStyle.color).toBe(Colors.textScale.secondary);

    const inlinePalette = within(colorSection).getByTestId(
      "timer-workout-color-palette"
    );
    const inlinePaletteStyle = StyleSheet.flatten(inlinePalette.props.style);
    expect(inlinePaletteStyle.flex).toBe(1);
    expect(inlinePaletteStyle.minHeight).toBe(TOUCH_TARGET.min);
    expect(inlinePaletteStyle.justifyContent).toBe("space-between");
    expect(within(inlinePalette).getByTestId("workout-color-palette-row-0")).toBeTruthy();
    expect(within(inlinePalette).getByTestId("workout-color-palette-row-1")).toBeTruthy();
    const noneOption = within(inlinePalette).getByTestId(
      "workout-color-option-none"
    );
    expect(StyleSheet.flatten(noneOption.props.style).width).toBe(22);
    expect(StyleSheet.flatten(noneOption.props.style).height).toBe(22);
    for (const hex of INTERVAL_COLOR_PALETTE) {
      expect(
        within(inlinePalette).getByTestId(`workout-color-option-${hex}`)
      ).toBeTruthy();
    }

    // Far right: full-row-height 1px light vertical divider + vertically centered 44x44 Play button
    const playDivider = within(bottomRow).getByTestId(
      "timer-header-play-divider"
    );
    const playDividerStyle = StyleSheet.flatten(playDivider.props.style);
    expect(playDividerStyle.width).toBe(1);
    expect(playDividerStyle.backgroundColor).toBe(Colors.borderDefault);
    expect(playDividerStyle.alignSelf).toBe("stretch");

    const playSlot = within(bottomRow).getByTestId(
      "timer-header-expanded-play-slot"
    );
    const playSlotStyle = StyleSheet.flatten(playSlot.props.style);
    expect(playSlotStyle.width).toBe(TOUCH_TARGET.icon);
    expect(playSlotStyle.height).toBe(TOUCH_TARGET.icon);
    expect(playSlotStyle.alignSelf).toBe("center");

    const playBtn = getByTestId("btn-start-timer");
    const playBtnStyle = StyleSheet.flatten(playBtn.props.style);
    expect(playBtnStyle.width).toBe(TOUCH_TARGET.icon);
    expect(playBtnStyle.height).toBe(TOUCH_TARGET.icon);
    expect(playBtn.props.hitSlop).toBeUndefined();

    const playAnimatedContainer = getByTestId(
      "timer-header-play-button-animated"
    );
    const expandedPlayTransform = StyleSheet.flatten(
      playAnimatedContainer.props.style
    ).transform as Array<Record<string, number>>;
    expect(expandedPlayTransform).toEqual(
      expect.arrayContaining([{ translateX: 0 }, { scale: 1 }])
    );

    const bottomRowContent = within(bottomRow).getByTestId(
      "timer-header-bottom-row-content"
    );
    const bottomChildren = React.Children.toArray(
      bottomRowContent.props.children
    ).filter(Boolean);
    const roundsSectionIdx = bottomChildren.findIndex(
      (child: any) => child?.props?.testID === "timer-header-rounds-section"
    );
    const colorSectionIdx = bottomChildren.findIndex(
      (child: any) => child?.props?.testID === "timer-header-color-section"
    );
    const dividerIdx = bottomChildren.findIndex(
      (child: any) => child?.props?.testID === "timer-header-play-divider"
    );
    const playIdx = bottomChildren.findIndex(
      (child: any) =>
        child?.props?.testID === "timer-header-expanded-play-slot"
    );
    expect(roundsSectionIdx).toBeGreaterThan(-1);
    expect(colorSectionIdx).toBeGreaterThan(roundsSectionIdx);
    expect(dividerIdx).toBeGreaterThan(colorSectionIdx);
    expect(playIdx).toBeGreaterThan(dividerIdx);
  });

  it("collapses and expands top header smoothly on scroll, shows subhead with optional 10x10 color dot + Rounds + Total Time and Play left of kebab when contracted, and expands on tap", () => {
    let now = 1_000_000;
    const dateNowSpy = jest.spyOn(Date, "now").mockImplementation(() => now);
    try {
      const existingTimer: Timer = {
        id: "timer-collapse-1",
        name: "Very Long Descriptive HIIT Timer Name That Wraps Across Two Lines",
        rounds: 3,
        color: "#3B82F6",
        createdAt: 1700000000000,
        intervals: [
          { id: "c1", name: "High Interval", duration: 30, color: "#1ACC6C" },
          { id: "c2", name: "Low Interval", duration: 15, color: "#3B82F6" },
        ],
      };

      const { getByTestId, queryByTestId, queryByText } = renderCreateTimerScreen({
        timer: existingTimer,
      });

      // Expanded edit mode Row 1 is [Back] [Name] [Kebab] (no color trigger in Row 1)
      const expandedRow1 = getByTestId("timer-header-content");
      expect(within(expandedRow1).queryByTestId("workout-color-trigger")).toBeNull();
      const expandedRow1Children = expandedRow1.props.children.filter(Boolean);
      const expandedBackIdx = expandedRow1Children.findIndex(
        (child: any) => child?.props?.testID === "btn-back-create-timer"
      );
      const expandedNameIdx = expandedRow1Children.findIndex(
        (child: any) => child?.props?.testID === "timer-header-name-field"
      );
      const expandedKebabIdx = expandedRow1Children.findIndex(
        (child: any) => child?.props?.triggerTestID === "btn-timer-menu"
      );
      expect(expandedBackIdx).toBeGreaterThan(-1);
      expect(expandedNameIdx).toBeGreaterThan(expandedBackIdx);
      expect(expandedKebabIdx).toBeGreaterThan(expandedNameIdx);

      // Inline 2x4 palette is immediately visible inside Row 2 while expanded (no trigger or tray)
      const expandedBottomRow = getByTestId("timer-header-bottom-row");
      expect(expandedBottomRow).toBeTruthy();
      expect(expandedBottomRow.props.pointerEvents).toBe("auto");
      expect(expandedBottomRow.props.onLayout).toBeUndefined();
      expect(
        within(expandedBottomRow).getByTestId("timer-header-bottom-row-content")
          .props.onLayout
      ).toEqual(expect.any(Function));
      const expandedBottomRowStyle = StyleSheet.flatten(
        expandedBottomRow.props.style
      );
      expect(expandedBottomRowStyle.opacity).toBe(1);
      expect(expandedBottomRowStyle.maxHeight).toBe(
        UNCLAMPED_HEADER_MAX_HEIGHT
      );
      expect(getByTestId("timer-workout-color-palette")).toBeTruthy();
      expect(queryByTestId("workout-color-trigger")).toBeNull();
      expect(queryByTestId("workout-color-tray")).toBeNull();

      const expandedPlayContainer = getByTestId(
        "timer-header-play-button-animated"
      );
      const expandedPlayTransforms = StyleSheet.flatten(
        expandedPlayContainer.props.style
      ).transform as Array<Record<string, number>>;
      const expandedTranslateY = expandedPlayTransforms.find(
        (t) => "translateY" in t
      )?.translateY;
      expect(expandedPlayTransforms).toEqual(
        expect.arrayContaining([{ translateX: 0 }, { scale: 1 }])
      );

      // Scroll down past collapse hysteresis delta (> 8px)
      const list = getByTestId("interval-list");
      fireEvent.scroll(list, makeScrollEvent(40));

      // Contracted state: 2-line read-only name, expanded bottom row animated to collapsed & non-interactive
      const collapsedName = getByTestId("timer-header-collapsed-name");
      expect(collapsedName.props.numberOfLines).toBe(EDITOR_NAME_MAX_LINES);
      expect(collapsedName.props.children).toBe(existingTimer.name);
      expect(
        getByTestId("input-timer-name", { includeHiddenElements: true }).props
          .editable
      ).toBe(false);
      expect(queryByTestId("timer-workout-color-palette")).toBeNull();
      const collapsedBottomRow = getByTestId("timer-header-bottom-row", {
        includeHiddenElements: true,
      });
      expect(collapsedBottomRow.props.pointerEvents).toBe("none");
      const collapsedBottomRowStyle = StyleSheet.flatten(
        collapsedBottomRow.props.style
      );
      expect(collapsedBottomRowStyle.opacity).toBe(0);
      expect(collapsedBottomRowStyle.marginTop).toBe(0);
      expect(collapsedBottomRowStyle.maxHeight).toBe(0);

      // Subhead sits directly beneath the name inside name field, animating in with 10x10 color dot + Rounds + Total Time
      const nameField = getByTestId("timer-header-name-field");
      const titleContainer = within(nameField).getByTestId(
        "timer-header-title-container"
      );
      const timerInputLayer = within(nameField).getByTestId(
        "timer-header-input-layer",
        { includeHiddenElements: true }
      );
      const timerCollapsedLayer = within(nameField).getByTestId(
        "timer-header-collapsed-name-layer"
      );
      expect(timerInputLayer.props.onLayout).toEqual(expect.any(Function));
      expect(timerCollapsedLayer.props.onLayout).toEqual(expect.any(Function));
      fireEvent(timerInputLayer, "layout", {
        nativeEvent: { layout: { height: 40 } },
      });
      fireEvent(timerCollapsedLayer, "layout", {
        nativeEvent: { layout: { height: 56 } },
      });
      const collapsedMeta = within(nameField).getByTestId(
        "timer-header-collapsed-meta"
      );
      expect(collapsedMeta.props.onLayout).toBeUndefined();
      expect(
        within(collapsedMeta).getByTestId("timer-header-collapsed-meta-content")
          .props.onLayout
      ).toEqual(expect.any(Function));
      const collapsedMetaStyle = StyleSheet.flatten(collapsedMeta.props.style);
      expect(collapsedMetaStyle.opacity).toBe(1);
      expect(collapsedMetaStyle.marginTop).toBe(Spacing.xs);
      expect(collapsedMetaStyle.maxHeight).toBe(UNCLAMPED_HEADER_MAX_HEIGHT);
      const colorDot = within(collapsedMeta).getByTestId(
        "timer-header-collapsed-color-dot"
      );
      const colorDotStyle = StyleSheet.flatten(colorDot.props.style);
      expect(colorDotStyle.width).toBe(10);
      expect(colorDotStyle.height).toBe(10);
      expect(colorDotStyle.borderRadius).toBe(RADIUS.full);
      expect(colorDotStyle.backgroundColor).toBe("#3B82F6");
      const compactRoundsBadge = within(collapsedMeta).getByTestId(
        "timer-rounds-compact"
      );
      expect(compactRoundsBadge.props.accessible).toBe(true);
      expect(compactRoundsBadge.props.accessibilityLabel).toBe("3 rounds");
      expect(within(compactRoundsBadge).getByText("3")).toBeTruthy();
      expect(within(collapsedMeta).queryByText("3 rds")).toBeNull();
      expect(
        within(collapsedMeta).getByTestId("timer-total-time-badge")
      ).toBeTruthy();
      expect(within(collapsedMeta).getByText("2m 15s")).toBeTruthy();

      // Single Play button smoothly translates and scales to compact top-right slot immediately left of kebab menu
      const headerRow = getByTestId("timer-header-content");
      const compactPlaySlot = within(headerRow).getByTestId(
        "timer-header-compact-play-slot"
      );
      expect(StyleSheet.flatten(compactPlaySlot.props.style).width).toBe(36);
      const compactPlayBtn = getByTestId("btn-start-timer");
      expect(compactPlayBtn).toBeTruthy();
      const compactPlayStyle = StyleSheet.flatten(compactPlayBtn.props.style);
      const compactHitSlop = compactPlayBtn.props.hitSlop ?? {
        top: 0,
        bottom: 0,
        left: 0,
        right: 0,
      };
      expect(
        (compactPlayStyle.width ?? 0) +
          (compactHitSlop.left ?? 0) +
          (compactHitSlop.right ?? 0)
      ).toBeGreaterThanOrEqual(44);
      expect(
        (compactPlayStyle.height ?? 0) +
          (compactHitSlop.top ?? 0) +
          (compactHitSlop.bottom ?? 0)
      ).toBeGreaterThanOrEqual(44);
      const collapsedPlayTransforms = StyleSheet.flatten(
        getByTestId("timer-header-play-button-animated").props.style
      ).transform as Array<Record<string, number>>;
      const collapsedTranslateX = collapsedPlayTransforms.find(
        (t) => "translateX" in t
      )?.translateX;
      const collapsedTranslateY = collapsedPlayTransforms.find(
        (t) => "translateY" in t
      )?.translateY;
      const collapsedScale = collapsedPlayTransforms.find(
        (t) => "scale" in t
      )?.scale;
      expect(collapsedTranslateX).toBeLessThan(0);
      expect(collapsedTranslateY).toBeLessThan(expandedTranslateY!);
      expect(collapsedScale).toBeCloseTo(36 / TOUCH_TARGET.icon, 5);
      expect(within(headerRow).getByTestId("btn-timer-menu")).toBeTruthy();
      const rowChildren = headerRow.props.children.filter(Boolean);
      const playSlotIdx = rowChildren.findIndex(
        (child: any) =>
          child?.props?.testID === "timer-header-compact-play-slot"
      );
      const kebabIdx = rowChildren.findIndex(
        (child: any) => child?.props?.triggerTestID === "btn-timer-menu"
      );
      expect(playSlotIdx).toBeGreaterThan(-1);
      expect(kebabIdx).toBe(playSlotIdx + 1);

      // Tapping contracted header expands back to editable input and restores bottom row + Play button
      fireEvent.press(getByTestId("timer-header-expand-trigger"));
      expect(StyleSheet.flatten(titleContainer.props.style).height).toBe(40);
      expect(getByTestId("input-timer-name").props.editable).toBe(true);
      expect(getByTestId("timer-header-bottom-row").props.pointerEvents).toBe(
        "auto"
      );
      const reexpandedBottomRowStyle = StyleSheet.flatten(
        getByTestId("timer-header-bottom-row").props.style
      );
      expect(reexpandedBottomRowStyle.opacity).toBe(1);
      expect(reexpandedBottomRowStyle.maxHeight).toBe(
        UNCLAMPED_HEADER_MAX_HEIGHT
      );

      // Clear color to None inline and decrement rounds to 1, then collapse:
      // subhead omits the color dot while keeping minimal numeric Rounds chip ("1", a11y "1 round") and Total Time
      fireEvent.press(getByTestId("workout-color-option-none"));
      fireEvent.press(getByTestId("btn-rounds-decrement"));
      fireEvent.press(getByTestId("btn-rounds-decrement"));
      now += HEADER_TRANSITION_LOCKOUT_MS + 10;
      fireEvent.scroll(list, makeScrollEvent(80));
      expect(
        StyleSheet.flatten(
          getByTestId("timer-header-title-container").props.style
        ).height
      ).toBe(56);
      const singularRoundsBadge = within(
        within(getByTestId("timer-header-name-field")).getByTestId(
          "timer-header-collapsed-meta"
        )
      ).getByTestId("timer-rounds-compact");
      expect(singularRoundsBadge.props.accessible).toBe(true);
      expect(singularRoundsBadge.props.accessibilityLabel).toBe("1 round");
      expect(within(singularRoundsBadge).getByText("1")).toBeTruthy();
      expect(queryByText("1 rd")).toBeNull();
      expect(queryByTestId("timer-header-collapsed-color-dot")).toBeNull();

      // Scrolling back to top expands header after transition settles
      now += HEADER_TRANSITION_LOCKOUT_MS + 10;
      fireEvent.scroll(list, makeScrollEvent(0));
      expect(getByTestId("input-timer-name")).toBeTruthy();
    } finally {
      dateNowSpy.mockRestore();
    }
  });

  it("keeps the header expanded on short lists without enough overflow and resists layout-induced scroll bounce after collapse/expand", () => {
    let now = 2_000_000;
    const dateNowSpy = jest.spyOn(Date, "now").mockImplementation(() => now);
    try {
      const { getByTestId, queryByTestId } = renderCreateTimerScreen();
      const list = getByTestId("interval-list");

      // Short list (overflow = 50px <= header height delta + threshold) stays expanded on scroll
      fireEvent.scroll(list, makeScrollEvent(30, 450, 400));
      expect(getByTestId("input-timer-name")).toBeTruthy();
      expect(queryByTestId("timer-header-collapsed-name")).toBeNull();

      // Long list (overflow = 500px) collapses smoothly once
      fireEvent.scroll(list, makeScrollEvent(60, 900, 400));
      expect(getByTestId("timer-header-collapsed-name")).toBeTruthy();
      expect(queryByTestId("input-timer-name")).toBeNull();

      // Immediate layout-induced scroll clamp to 0 as viewport grows taller does not bounce back to expanded
      now += 50;
      fireEvent.scroll(list, makeScrollEvent(0, 900, 480));
      expect(getByTestId("timer-header-collapsed-name")).toBeTruthy();
      expect(queryByTestId("input-timer-name")).toBeNull();

      // After transition lockout elapses, scrolling back up expands once and resists immediate downward bounce
      now += HEADER_TRANSITION_LOCKOUT_MS;
      fireEvent.scroll(list, makeScrollEvent(50, 900, 480));
      fireEvent.scroll(list, makeScrollEvent(20, 900, 480));
      expect(getByTestId("input-timer-name")).toBeTruthy();
      expect(queryByTestId("timer-header-collapsed-name")).toBeNull();

      now += 50;
      fireEvent.scroll(list, makeScrollEvent(65, 900, 400));
      expect(getByTestId("input-timer-name")).toBeTruthy();
      expect(queryByTestId("timer-header-collapsed-name")).toBeNull();
    } finally {
      dateNowSpy.mockRestore();
    }
  });

  it("suppresses background header collapse and keyboard dismissal while Interval Edit Bottom Sheet is open for new and existing intervals", () => {
    const dismissSpy = jest.spyOn(Keyboard, "dismiss");
    try {
      const existingTimer: Timer = {
        id: "timer-sheet-kbd-1",
        name: "HIIT Session",
        rounds: 3,
        createdAt: 1700000000000,
        intervals: [
          { id: "i1", name: "Warmup", duration: 30, color: "#1ACC6C" },
        ],
      };

      const { getByTestId, queryByTestId, getByText } = renderCreateTimerScreen(
        { timer: existingTimer }
      );
      const list = getByTestId("interval-list");

      // 1. New interval via + FAB
      fireEvent.press(getByTestId("btn-add-interval"));
      const newNameInput = getByTestId("edit-interval-name-input");
      fireEvent(newNameInput, "focus");
      // Simulate keyboard opening shrinking the background list viewport and emitting a scroll shift
      fireEvent.scroll(list, makeScrollEvent(120, 900, 300));

      expect(getByTestId("input-timer-name")).toBeTruthy();
      expect(queryByTestId("timer-header-collapsed-name")).toBeNull();
      expect(dismissSpy).not.toHaveBeenCalled();

      fireEvent.changeText(newNameInput, "Sprint");
      expect(dismissSpy).not.toHaveBeenCalled();
      fireEvent.press(getByTestId("edit-interval-done-btn"));
      expect(getByText("Sprint")).toBeTruthy();

      // 2. Existing interval card
      fireEvent.press(getByText("Warmup"));
      const existingNameInput = getByTestId("edit-interval-name-input");
      fireEvent(existingNameInput, "focus");
      fireEvent.scroll(list, makeScrollEvent(240, 900, 300));

      expect(getByTestId("input-timer-name")).toBeTruthy();
      expect(queryByTestId("timer-header-collapsed-name")).toBeNull();
      expect(dismissSpy).not.toHaveBeenCalled();

      fireEvent.changeText(existingNameInput, "Dynamic Warmup");
      expect(dismissSpy).not.toHaveBeenCalled();
      fireEvent.press(getByTestId("edit-interval-done-btn"));
      expect(getByText("Dynamic Warmup")).toBeTruthy();

      // 3. Once the sheet closes, normal downward scroll collapses the header again
      fireEvent.scroll(list, makeScrollEvent(300, 900, 400));
      expect(getByTestId("timer-header-collapsed-name")).toBeTruthy();
      expect(queryByTestId("input-timer-name")).toBeNull();
    } finally {
      dismissSpy.mockRestore();
    }
  });

  it("locks header expanded while renaming with keyboard open, dismisses keyboard on outside tap without collapsing, reconciles lockout scroll-top, and expands collapsed header without auto-focus", () => {
    jest.useFakeTimers();
    const listeners: Record<string, Array<(e?: any) => void>> = {};
    const addListenerSpy = jest
      .spyOn(Keyboard, "addListener")
      .mockImplementation((eventName: string, cb: any) => {
        listeners[eventName] = listeners[eventName] ?? [];
        listeners[eventName].push(cb);
        return {
          remove: () => {
            listeners[eventName] = (listeners[eventName] ?? []).filter(
              (fn) => fn !== cb
            );
          },
        } as any;
      });
    const dismissSpy = jest.spyOn(Keyboard, "dismiss");
    const focusSpy = jest
      .spyOn(TextInput.prototype, "focus")
      .mockImplementation(jest.fn());

    try {
      const { getByTestId, queryByTestId } = renderCreateTimerScreen();
      const list = getByTestId("interval-list");
      const nameInput = getByTestId("input-timer-name");
      expect(list.props.keyboardDismissMode).toBe("none");

      // Focus title input and open keyboard -> scrolling up/down locks header expanded and never dismisses keyboard
      fireEvent(nameInput, "focus");
      act(() => {
        (listeners.keyboardDidShow ?? []).forEach((cb) => cb());
      });
      fireEvent.scroll(list, makeScrollEvent(120, 1200, 400));
      fireEvent.scroll(list, makeScrollEvent(40, 1200, 400));
      expect(getByTestId("input-timer-name").props.editable).toBe(true);
      expect(queryByTestId("timer-header-collapsed-name")).toBeNull();
      expect(dismissSpy).not.toHaveBeenCalled();

      // Tapping outside title input on header dismisses keyboard cleanly and keeps header expanded
      fireEvent.press(getByTestId("timer-header-expand-trigger"));
      expect(dismissSpy).toHaveBeenCalledTimes(1);
      expect(getByTestId("input-timer-name").props.editable).toBe(true);
      fireEvent(nameInput, "blur");
      act(() => {
        (listeners.keyboardDidHide ?? []).forEach((cb) => cb());
      });
      fireEvent.scroll(list, makeScrollEvent(0, 1200, 400));
      expect(getByTestId("input-timer-name").props.editable).toBe(true);

      // Legitimate downward scroll collapses header; y <= 0 during lockout reconciles after lockout expires
      fireEvent.scroll(list, makeScrollEvent(60, 1200, 400));
      expect(getByTestId("timer-header-collapsed-name")).toBeTruthy();
      jest.advanceTimersByTime(50);
      fireEvent.scroll(list, makeScrollEvent(0, 1200, 480));
      expect(getByTestId("timer-header-collapsed-name")).toBeTruthy();
      act(() => {
        jest.advanceTimersByTime(HEADER_TRANSITION_LOCKOUT_MS);
      });
      expect(getByTestId("input-timer-name").props.editable).toBe(true);

      // Collapse again, then tap collapsed header -> expands without auto-focusing title input
      act(() => {
        jest.advanceTimersByTime(HEADER_TRANSITION_LOCKOUT_MS + 10);
      });
      fireEvent.scroll(list, makeScrollEvent(80, 1200, 400));
      expect(getByTestId("timer-header-collapsed-name")).toBeTruthy();
      fireEvent.press(getByTestId("timer-header-expand-trigger"));
      expect(getByTestId("input-timer-name").props.editable).toBe(true);
      expect(focusSpy).not.toHaveBeenCalled();
    } finally {
      addListenerSpy.mockRestore();
      dismissSpy.mockRestore();
      focusSpy.mockRestore();
      jest.useRealTimers();
    }
  });

  it("sanitizes newlines from the 2-line Timer name input and dismisses keyboard", () => {
    const dismissSpy = jest.spyOn(Keyboard, "dismiss");
    const { getByTestId } = renderCreateTimerScreen();

    const nameInput = getByTestId("input-timer-name");
    fireEvent.changeText(nameInput, "Line One\nLine Two");

    expect(getByTestId("input-timer-name").props.value).toBe(
      "Line One Line Two"
    );
    expect(dismissSpy).toHaveBeenCalled();
    dismissSpy.mockRestore();
  });

  it("renders Interval cards without a full-perimeter border so the 6px left color accent tapers smoothly into rounded corners", () => {
    const timerWithIntervals: Timer = {
      id: "timer-accent-1",
      name: "Accent Check",
      rounds: 2,
      createdAt: 123456789,
      intervals: [
        {
          id: "int_high",
          name: "High Interval",
          duration: 30,
          color: "#1ACC6C",
        },
        {
          id: "int_low",
          name: "Low Interval",
          duration: 15,
          color: "#3B82F6",
        },
      ],
    };

    const { getByTestId } = renderCreateTimerScreen({
      timer: timerWithIntervals,
    });

    for (const interval of timerWithIntervals.intervals) {
      const row = getByTestId(`interval-row-${interval.id}`);
      const rowStyle = StyleSheet.flatten(row.props.style);
      expect(rowStyle.borderWidth).toBeUndefined();
      expect(rowStyle.borderColor).toBeUndefined();
      expect(rowStyle.borderLeftWidth).toBe(6);
      expect(rowStyle.borderLeftColor).toBe(interval.color);
      expect(rowStyle.borderRadius).toBe(RADIUS.md);
    }
  });

  it("shows OK only on Play with empty timer name, and offers Discard + OK on Back with dirty invalid draft", async () => {
    const {
      getByText,
      queryByText,
      getByTestId,
      emitBeforeRemove,
      mockNavigation,
    } = renderCreateTimerScreen();

    // Pressing Play with empty name shows validation alert with OK only (no Discard)
    fireEvent.press(getByTestId("btn-start-timer"));
    expect(getByText("Please enter a name for your timer.")).toBeTruthy();
    expect(queryByText("Discard")).toBeNull();
    fireEvent.press(getByText("OK"));

    // Make draft dirty (increment rounds) while name remains empty, then press Back
    fireEvent.press(getByTestId("btn-rounds-increment"));
    const action = { type: "GO_BACK" };
    const evt = emitBeforeRemove(action);
    expect(evt.preventDefault).toHaveBeenCalledTimes(1);

    await waitFor(() => {
      expect(getByText("Please enter a name for your timer.")).toBeTruthy();
      expect(getByText("Discard")).toBeTruthy();
      expect(getByText("OK")).toBeTruthy();
    });
    expect(mockNavigation.dispatch).not.toHaveBeenCalled();

    // Tapping OK dismisses the alert and keeps the user on the editor with draft intact
    fireEvent.press(getByText("OK"));
    await waitFor(() => {
      expect(
        queryByText("Please enter a name for your timer.") === null
      ).toBe(true);
    });
    expect(mockNavigation.dispatch).not.toHaveBeenCalled();
    expect(getByTestId("timer-total-time-badge").props.accessibilityLabel).toBe(
      "Total Time: 3m"
    );

    // Pressing Back again and tapping Discard exits without saving
    emitBeforeRemove(action);
    await waitFor(() => {
      expect(getByText("Discard")).toBeTruthy();
    });
    fireEvent.press(getByText("Discard"));

    expect(mockNavigation.dispatch).toHaveBeenCalledWith(action);
    expect(await AsyncStorage.getItem("@hiit_timers")).toBeNull();
  });

  it("discards invalid edits in edit mode on Back without modifying the previously saved timer", async () => {
    const existingTimer: Timer = {
      id: "timer_keep_intact",
      name: "Original HIIT",
      rounds: 3,
      createdAt: 1000,
      intervals: [
        {
          id: "int_1",
          name: "Work",
          duration: 30,
          color: INTERVAL_COLORS[0],
        },
      ],
    };
    await AsyncStorage.setItem("@hiit_timers", JSON.stringify([existingTimer]));

    const {
      getByPlaceholderText,
      getByText,
      queryByTestId,
      emitBeforeRemove,
      mockNavigation,
    } = renderCreateTimerScreen({ timer: existingTimer });

    // Clear the timer name so the draft becomes invalid
    fireEvent.changeText(getByPlaceholderText("Morning Blast"), "   ");

    const action = { type: "GO_BACK" };
    emitBeforeRemove(action);

    await waitFor(() => {
      expect(getByText("Please enter a name for your timer.")).toBeTruthy();
      expect(getByText("Discard")).toBeTruthy();
    });

    fireEvent.press(getByText("Discard"));

    expect(mockNavigation.dispatch).toHaveBeenCalledWith(action);
    expect(queryByTestId("toast-banner")).toBeNull();
    const stored = JSON.parse((await AsyncStorage.getItem("@hiit_timers")) || "[]");
    expect(stored).toHaveLength(1);
    expect(stored[0].name).toBe("Original HIIT");
  });

  it("discards invalid draft in import mode on Back without saving the import", async () => {
    const importedTimer: Timer = {
      id: "import_timer_1",
      name: "Shared Sprint",
      rounds: 2,
      createdAt: 0,
      intervals: [
        {
          id: "int_1",
          name: "Sprint",
          duration: 20,
          color: INTERVAL_COLORS[0],
        },
      ],
    };

    const {
      getByPlaceholderText,
      getByText,
      emitBeforeRemove,
      mockNavigation,
    } = renderCreateTimerScreen({ timer: importedTimer });

    // Clear name in import mode and press Back
    fireEvent.changeText(getByPlaceholderText("Morning Blast"), "");

    const action = { type: "GO_BACK" };
    emitBeforeRemove(action);

    await waitFor(() => {
      expect(getByText("Please enter a name for your timer.")).toBeTruthy();
      expect(getByText("Discard")).toBeTruthy();
    });

    fireEvent.press(getByText("Discard"));

    expect(mockNavigation.dispatch).toHaveBeenCalledWith(action);
    expect(await AsyncStorage.getItem("@hiit_timers")).toBeNull();
  });

  it("auto-saves valid timer to AsyncStorage, shows saved toast, and navigates back", async () => {
    const {
      getByPlaceholderText,
      getByTestId,
      getByText,
      mockNavigation,
      emitBeforeRemove,
    } = renderCreateTimerScreen();

    const nameInput = getByPlaceholderText("Morning Blast");
    fireEvent.changeText(nameInput, "Core Crusher");

    // Adjust rounds
    fireEvent.press(getByTestId("btn-rounds-increment"));
    fireEvent.press(getByTestId("btn-rounds-decrement"));

    const action = { type: "GO_BACK" };
    const evt = emitBeforeRemove(action);
    expect(evt.preventDefault).toHaveBeenCalledTimes(1);

    await waitFor(() => {
      expect(mockNavigation.dispatch).toHaveBeenCalledWith(action);
    });
    expect(getByText("Core Crusher saved.")).toBeTruthy();

    const stored = await AsyncStorage.getItem("@hiit_timers");
    expect(stored).toContain("Core Crusher");
  });

  it("starts workout directly when play button is pressed", () => {
    const { getByTestId, getByPlaceholderText, mockNavigation } =
      renderCreateTimerScreen();

    const nameInput = getByPlaceholderText("Morning Blast");
    fireEvent.changeText(nameInput, "Instant Workout");

    fireEvent.press(getByTestId("btn-start-timer"));

    expect(mockNavigation.navigate).toHaveBeenCalledWith(
      "Timer",
      expect.objectContaining({
        timer: expect.objectContaining({
          name: "Instant Workout",
        }),
      })
    );
  });

  it("opens Edit Interval bottom sheet modal when tapping an interval and dismisses with Done", async () => {
    const { getByText, getByTestId, queryByText } = renderCreateTimerScreen();

    const lowInterval = getByText("Low Interval");
    fireEvent.press(lowInterval);

    expect(getByText("Edit Interval")).toBeTruthy();
    const doneBtn = getByTestId("edit-interval-done-btn");
    fireEvent.press(doneBtn);

    await waitFor(() => {
      expect(queryByText("Edit Interval")).toBeNull();
    });
  });

  it("duplicates interval, deletes interval, and warns when trying to delete last interval", async () => {
    const {
      getByText,
      getByPlaceholderText,
      getByTestId,
      queryAllByTestId,
      queryByTestId,
      queryByText,
    } = renderCreateTimerScreen();

    // Add new interval via + FAB -> opens modal in draft mode
    fireEvent.press(getByTestId("btn-add-interval"));

    expect(getByText("Edit Interval")).toBeTruthy();
    expect(queryByText("Interval 3")).toBeNull();

    // If duration is 0, duplicate warns and prevents duplication
    const durationInput = getByPlaceholderText("00:00:30");
    fireEvent.changeText(durationInput, "0");
    fireEvent(durationInput, "blur");

    const duplicateBtn = getByTestId("icon-copy-outline");
    fireEvent.press(duplicateBtn);
    expect(
      getByText("All intervals must have a duration greater than 0.")
    ).toBeTruthy();
    fireEvent.press(getByText("OK"));

    // Reset duration to valid and duplicate
    fireEvent.changeText(durationInput, "30");
    fireEvent(durationInput, "blur");
    fireEvent.press(duplicateBtn);

    // Close modal
    fireEvent.press(getByTestId("edit-interval-done-btn"));
    await waitFor(() => {
      expect(getByText("Interval 3 (Copy)")).toBeTruthy();
      expect(getByText("Interval 3")).toBeTruthy();
    });

    // Reopen modal on duplicated item and delete it
    fireEvent.press(getByText("Interval 3 (Copy)"));
    fireEvent.press(getByTestId("icon-trash-outline"));
    await waitFor(() => {
      expect(queryByText("Interval 3 (Copy)")).toBeNull();
    });

    // Open and delete Low Interval
    fireEvent.press(getByText("Low Interval"));
    fireEvent.press(getByTestId("icon-trash-outline"));

    // Open and delete High Interval
    await waitFor(() => {
      expect(getByText("High Interval")).toBeTruthy();
    });
    fireEvent.press(getByText("High Interval"));
    fireEvent.press(getByTestId("icon-trash-outline"));

    // Open remaining Interval 3 and try deleting last one -> triggers warning
    await waitFor(() => {
      expect(getByText("Interval 3")).toBeTruthy();
    });
    fireEvent.press(getByText("Interval 3"));
    fireEvent.press(getByTestId("icon-trash-outline"));
    expect(getByText("Please add at least one interval.")).toBeTruthy();

    // No permanent drag handles or reorder button when only 1 interval remains
    expect(queryAllByTestId("icon-drag-indicator")).toHaveLength(0);
    expect(queryByTestId("btn-reorder-intervals")).toBeNull();
  });

  it("opens exercise library picker modal and selects exercise", async () => {
    const { getByText, getByDisplayValue, getByTestId } =
      renderCreateTimerScreen();

    fireEvent.press(getByText("High Interval"));

    fireEvent.press(getByText("Library"));
    expect(getByText("Tibialis Raises")).toBeTruthy();
    fireEvent.press(getByText("Tibialis Raises"));

    expect(getByText("Add to Timer")).toBeTruthy();
    fireEvent.press(getByText("Add to Timer"));

    await waitFor(() => {
      expect(getByDisplayValue("Tibialis Raises")).toBeTruthy();
    });

    const intervalNameInput = getByDisplayValue("Tibialis Raises");
    fireEvent.changeText(intervalNameInput, "Burpees Warmup");

    const durationInput = getByDisplayValue("00:00:30");
    fireEvent.changeText(durationInput, "000045");
    fireEvent(durationInput, "blur");

    fireEvent.press(getByTestId("icon-checkmark"));

    fireEvent.press(getByTestId("edit-interval-done-btn"));
    await waitFor(() => {
      expect(getByText("Burpees Warmup")).toBeTruthy();
    });
  });

  it("tucks Delete inside the top-right kebab menu in Edit mode and triggers delete confirmation", async () => {
    const mockTimer: Timer = {
      id: "timer-edit-1",
      name: "Existing Workout",
      rounds: 4,
      createdAt: 123456789,
      intervals: [
        { id: "i1", name: "Push-Ups", duration: 40, color: "#3B82F6" },
      ],
    };
    await AsyncStorage.setItem("@hiit_timers", JSON.stringify([mockTimer]));

    const {
      getByDisplayValue,
      getByText,
      getByTestId,
      queryByTestId,
      mockNavigation,
    } = renderCreateTimerScreen({ timer: mockTimer });

    expect(getByDisplayValue("Existing Workout")).toBeTruthy();
    expect(getByTestId("timer-total-time-badge").props.accessibilityLabel).toBe(
      "Total Time: 2m 40s"
    );
    expect(getByText("2m 40s")).toBeTruthy();

    // Delete is not exposed directly in the header; open kebab menu first
    expect(queryByTestId("btn-delete-timer")).toBeNull();
    fireEvent.press(getByTestId("btn-timer-menu"));
    expect(getByTestId("timer-kebab-menu")).toBeTruthy();
    fireEvent.press(getByTestId("btn-delete-timer"));

    expect(getByText("Delete Timer")).toBeTruthy();
    fireEvent.press(getByText("Delete"));

    await waitFor(() => {
      expect(mockNavigation.popToTop).toHaveBeenCalled();
    });

    const remaining: Timer[] = JSON.parse(
      (await AsyncStorage.getItem("@hiit_timers")) || "[]"
    );
    expect(remaining).toHaveLength(0);
  });

  it("handles import mode from shared AI timer, hides kebab menu, and auto-saves on back press", async () => {
    const importedTimer: Timer = {
      id: "ai_imported_999",
      name: "Shared AI HIIT",
      rounds: 3,
      intervals: [
        { id: "int1", name: "Squats", duration: 20, color: "#10B981" },
      ],
    };

    const {
      getByText,
      getByDisplayValue,
      getByTestId,
      queryByTestId,
      mockNavigation,
      emitBeforeRemove,
    } = renderCreateTimerScreen({ timer: importedTimer });

    expect(getByDisplayValue("Shared AI HIIT")).toBeTruthy();
    expect(getByText("Review & Import Shared Timer")).toBeTruthy();
    expect(queryByTestId("btn-timer-menu")).toBeNull();
    expect(getByTestId("timer-total-time-badge").props.accessibilityLabel).toBe(
      "Total Time: 1m"
    );
    expect(getByText("1m")).toBeTruthy();

    const action = { type: "GO_BACK" };
    emitBeforeRemove(action);

    await waitFor(() => {
      expect(mockNavigation.dispatch).toHaveBeenCalledWith(action);
    });
    expect(getByText("Shared AI HIIT saved.")).toBeTruthy();
  });

  it("handles right-to-left 6-digit shift register for duration input in bottom sheet", async () => {
    const { getByDisplayValue, getByText, getByTestId } =
      renderCreateTimerScreen();

    fireEvent.press(getByText("Low Interval"));
    const lowDurationInput = getByDisplayValue("00:00:15");

    fireEvent.changeText(lowDurationInput, "055832");
    expect(getByDisplayValue("05:58:32")).toBeTruthy();

    fireEvent.press(getByTestId("edit-interval-done-btn"));
    await waitFor(() => {
      expect(getByText("5h 58m 32s")).toBeTruthy();
    });
  });

  it("saves modified AI preview timer to AsyncStorage on back press", async () => {
    const generatedTimer: Timer = {
      id: "ai_generated_12345",
      name: "AI Fat Burn",
      rounds: 4,
      createdAt: Date.now(),
      isAiGenerated: true,
      intervals: [
        {
          id: "ai_int_1",
          name: "Jumping Jacks",
          duration: 30,
          color: "#1ACC6C",
        },
      ],
    };

    const { getByTestId, mockNavigation, emitBeforeRemove } =
      renderCreateTimerScreen({
        timer: generatedTimer,
      });

    fireEvent.press(getByTestId("btn-rounds-increment"));
    const action = { type: "GO_BACK" };
    emitBeforeRemove(action);

    await waitFor(async () => {
      expect(mockNavigation.dispatch).toHaveBeenCalledWith(action);
      const data = await AsyncStorage.getItem("@hiit_timers");
      expect(data).toBeTruthy();
      const timers: Timer[] = JSON.parse(data!);
      expect(timers.some((t) => t.id === "ai_generated_12345")).toBe(true);
    });
  });

  it("navigates back when header back button is pressed", () => {
    const { getByTestId, mockNavigation } = renderCreateTimerScreen();

    const backBtn = getByTestId("btn-back-create-timer");
    const style = StyleSheet.flatten(backBtn.props.style);
    expect(style.marginLeft).toBe(-10);
    fireEvent.press(backBtn);

    expect(mockNavigation.goBack).toHaveBeenCalled();
  });

  it("handles deferred new interval lifecycle: discard on delete, discard on 0 duration, and save with default placeholders", async () => {
    const { getByText, getByPlaceholderText, getByTestId, queryByText } =
      renderCreateTimerScreen();

    // 1. Add interval and discard using delete button
    expect(getByTestId("timer-total-time-badge").props.accessibilityLabel).toBe(
      "Total Time: 2m 15s"
    );
    fireEvent.press(getByTestId("btn-add-interval"));
    expect(getByText("Edit Interval")).toBeTruthy();
    expect(getByPlaceholderText("Interval 3")).toBeTruthy();
    expect(getByTestId("timer-total-time-badge").props.accessibilityLabel).toBe(
      "Total Time: 2m 15s"
    );
    fireEvent.press(getByTestId("icon-trash-outline"));
    await waitFor(() => {
      expect(queryByText("Edit Interval")).toBeNull();
      expect(queryByText("Interval 3")).toBeNull();
      expect(
        getByTestId("timer-total-time-badge").props.accessibilityLabel
      ).toBe("Total Time: 2m 15s");
    });

    // 2. Add interval, set duration to 0 and tap Done checkmark -> discarded
    fireEvent.press(getByTestId("btn-add-interval"));
    const durationInput = getByPlaceholderText("00:00:30");
    fireEvent.changeText(durationInput, "0");
    fireEvent(durationInput, "blur");
    fireEvent.press(getByTestId("edit-interval-done-btn"));
    await waitFor(() => {
      expect(queryByText("Edit Interval")).toBeNull();
      expect(queryByText("Interval 3")).toBeNull();
      expect(
        getByTestId("timer-total-time-badge").props.accessibilityLabel
      ).toBe("Total Time: 2m 15s");
    });

    // 3. Add interval, tap Done checkmark with untouched defaults -> added as Interval 3 (30s)
    fireEvent.press(getByTestId("btn-add-interval"));
    expect(getByTestId("timer-total-time-badge").props.accessibilityLabel).toBe(
      "Total Time: 2m 15s"
    );
    fireEvent.press(getByTestId("edit-interval-done-btn"));
    await waitFor(() => {
      expect(getByText("Interval 3")).toBeTruthy();
      expect(
        getByTestId("timer-total-time-badge").props.accessibilityLabel
      ).toBe("Total Time: 3m 45s");
      expect(getByText("3m 45s")).toBeTruthy();
    });

    // 4. Edit existing Interval 3, clear name, and tap Done checkmark -> falls back to Interval 3
    fireEvent.press(getByText("Interval 3"));
    const nameInput = getByPlaceholderText("Interval 3");
    fireEvent.changeText(nameInput, "");
    fireEvent.press(getByTestId("edit-interval-done-btn"));
    await waitFor(() => {
      expect(getByText("Interval 3")).toBeTruthy();
    });
  });

  it("updates Total Time badge and accessibilityLabel when incrementing and decrementing rounds", () => {
    const { getByTestId, getByText } = renderCreateTimerScreen();

    const badge = getByTestId("timer-total-time-badge");
    expect(badge.props.accessibilityLabel).toBe("Total Time: 2m 15s");
    expect(getByText("2m 15s")).toBeTruthy();

    // Increment rounds: 3 -> 4 (4 * 45s = 180s = 3m)
    fireEvent.press(getByTestId("btn-rounds-increment"));
    expect(getByTestId("timer-total-time-badge").props.accessibilityLabel).toBe(
      "Total Time: 3m"
    );
    expect(getByText("3m")).toBeTruthy();

    // Decrement rounds: 4 -> 3 -> 2 -> 1 (1 * 45s = 45s)
    const minusRoundBtn = getByTestId("btn-rounds-decrement");
    fireEvent.press(minusRoundBtn);
    expect(getByTestId("timer-total-time-badge").props.accessibilityLabel).toBe(
      "Total Time: 2m 15s"
    );
    fireEvent.press(minusRoundBtn);
    expect(getByTestId("timer-total-time-badge").props.accessibilityLabel).toBe(
      "Total Time: 1m 30s"
    );
    fireEvent.press(minusRoundBtn);
    expect(getByTestId("timer-total-time-badge").props.accessibilityLabel).toBe(
      "Total Time: 45s"
    );
    // Clamped at minimum 1 round
    fireEvent.press(minusRoundBtn);
    expect(getByTestId("timer-total-time-badge").props.accessibilityLabel).toBe(
      "Total Time: 45s"
    );
  });

  it("updates Total Time badge when editing, duplicating, and deleting an interval", async () => {
    const { getByTestId, getByText, getByDisplayValue } =
      renderCreateTimerScreen();

    expect(getByTestId("timer-total-time-badge").props.accessibilityLabel).toBe(
      "Total Time: 2m 15s"
    );

    fireEvent.press(getByText("Low Interval"));
    const lowDurationInput = getByDisplayValue("00:00:15");
    fireEvent.changeText(lowDurationInput, "000030");
    expect(getByTestId("timer-total-time-badge").props.accessibilityLabel).toBe(
      "Total Time: 3m"
    );

    fireEvent.press(getByTestId("icon-copy-outline"));
    expect(getByTestId("timer-total-time-badge").props.accessibilityLabel).toBe(
      "Total Time: 4m 30s"
    );
    expect(getByText("4m 30s")).toBeTruthy();

    fireEvent.press(getByTestId("icon-trash-outline"));
    await waitFor(() => {
      expect(
        getByTestId("timer-total-time-badge").props.accessibilityLabel
      ).toBe("Total Time: 3m");
      expect(getByText("3m")).toBeTruthy();
    });
  });

  it("creates strictly one interval when dismissing keyboard with submitEditing on name input and then tapping upper-right checkmark (even if sheet onDismiss also fires)", async () => {
    const { getByText, getAllByText, getByTestId, queryByText } =
      renderCreateTimerScreen();

    fireEvent.press(getByTestId("btn-add-interval"));
    const nameInput = getByTestId("edit-interval-name-input");

    fireEvent.changeText(nameInput, "Sprint");
    fireEvent(nameInput, "submitEditing");

    expect(getByTestId("edit-interval-header")).toBeTruthy();

    const onDismiss =
      getByTestId("bottom-sheet-modal").props.sheetProps.onDismiss;
    fireEvent.press(getByTestId("edit-interval-done-btn"));
    act(() => {
      onDismiss?.();
    });

    await waitFor(() => {
      expect(queryByText("Edit Interval")).toBeNull();
    });

    expect(getAllByText("Sprint")).toHaveLength(1);
  });

  it("supports mid-string backspace and character edits in the interval name input without duplicating characters", async () => {
    const { getByText, getByTestId, queryByText } = renderCreateTimerScreen();

    fireEvent.press(getByText("High Interval"));
    const nameInput = getByTestId("edit-interval-name-input");
    expect(nameInput.props.defaultValue).toBe("High Interval");
    expect(nameInput.props.value).toBeUndefined();

    fireEvent(nameInput, "selectionChange", {
      nativeEvent: { selection: { start: 4, end: 4 } },
    });
    fireEvent.changeText(nameInput, "Hig Interval");
    expect(getByTestId("edit-interval-name-input").props.value).toBeUndefined();

    fireEvent(nameInput, "selectionChange", {
      nativeEvent: { selection: { start: 3, end: 3 } },
    });
    fireEvent.changeText(nameInput, "Hi Interval");
    expect(getByTestId("edit-interval-name-input").props.value).toBeUndefined();

    fireEvent.press(getByTestId("edit-interval-done-btn"));
    await waitFor(() => {
      expect(queryByText("Edit Interval")).toBeNull();
      expect(getByText("Hi Interval")).toBeTruthy();
      expect(queryByText("High Interval")).toBeNull();
    });
  });

  it("renders the Intervals heading inside ReorderableList ListHeaderComponent with no ScrollShadow and FAB bottom clearance", () => {
    const ReorderableListModule = require("../../components/ReorderableList");
    let capturedProps: any = null;
    const originalRender = ReorderableListModule.default.render;
    const renderSpy = jest
      .spyOn(ReorderableListModule.default, "render")
      .mockImplementation((props: any, ref: any) => {
        capturedProps = props;
        return originalRender(props, ref);
      });

    try {
      const { getByTestId, getByText, queryByTestId, queryAllByTestId } =
        renderCreateTimerScreen();

      expect(queryAllByTestId("icon-drag-indicator")).toHaveLength(0);
      expect(capturedProps.ListHeaderComponent).toBeTruthy();
      expect(capturedProps.onScroll).toEqual(expect.any(Function));
      expect(queryByTestId("timer-editor-header-shadow")).toBeNull();
      expect(queryByTestId("timer-editor-footer-shadow")).toBeNull();

      const intervalList = getByTestId("interval-list");
      expect(within(intervalList).getByTestId("interval-list-header")).toBeTruthy();
      expect(within(intervalList).getByText("Intervals")).toBeTruthy();

      const contentContainerStyle = StyleSheet.flatten(
        intervalList.props.contentContainerStyle
      );
      expect(contentContainerStyle.paddingBottom).toBeGreaterThanOrEqual(
        PRIMARY_FAB_SIZE + 32
      );
    } finally {
      renderSpy.mockRestore();
    }
  });

  it("hides the reorder icon button and disables long-press reorder when a Timer has only 1 Interval", () => {
    const singleIntervalTimer: Timer = {
      id: "timer-single-1",
      name: "Single Interval Timer",
      rounds: 2,
      createdAt: 123456789,
      intervals: [
        { id: "only_1", name: "Plank Hold", duration: 60, color: "#1ACC6C" },
      ],
    };

    const { getByTestId, queryByTestId, queryByText, queryAllByTestId } =
      renderCreateTimerScreen({ timer: singleIntervalTimer });

    expect(queryByTestId("btn-reorder-intervals")).toBeNull();
    expect(queryAllByTestId("icon-drag-indicator")).toHaveLength(0);

    fireEvent(getByTestId("interval-row-only_1"), "longPress");
    expect(queryByText("Reorder Intervals")).toBeNull();
    expect(queryByTestId("btn-done-reorder")).toBeNull();
    expect(queryAllByTestId("icon-drag-indicator")).toHaveLength(0);
    expect(getByTestId("timer-editor-header")).toBeTruthy();
  });

  it("enters Interval Reorder Mode via row long-press, hides top header card and FAB/Undo row, suppresses taps, aligns Done button, and exits via Done or X", () => {
    const {
      getByTestId,
      getByText,
      getAllByTestId,
      queryByTestId,
      queryByText,
      queryAllByTestId,
    } = renderCreateTimerScreen();

    // Make a change so Undo button is also visible before entering Reorder Mode
    fireEvent.press(getByTestId("btn-rounds-increment"));
    expect(getByTestId("btn-undo-timer")).toBeTruthy();

    // 1. Enter via long-press on any Interval row
    fireEvent(getByText("High Interval"), "longPress");
    expect(Haptics.impactAsync).toHaveBeenCalledWith(
      Haptics.ImpactFeedbackStyle.Medium
    );

    expect(getByText("Reorder Intervals")).toBeTruthy();
    expect(getByTestId("btn-close-reorder")).toBeTruthy();
    const doneBtn = getByTestId("btn-done-reorder");
    expect(doneBtn).toBeTruthy();
    const doneText = getByText("Done");
    expect(doneText).toBeTruthy();

    const doneBtnStyle = StyleSheet.flatten(doneBtn.props.style);
    expect(doneBtnStyle.marginTop).toBe(1);
    const doneTextStyle = StyleSheet.flatten(doneText.props.style);
    expect(doneTextStyle.lineHeight).toBe(FontSize.lineHeight.sm);
    expect(doneTextStyle.includeFontPadding).toBe(false);

    // Collapsible top header, + FAB, and Undo button are hidden in Reorder Mode
    expect(queryByTestId("timer-editor-header")).toBeNull();
    expect(queryByTestId("btn-add-interval")).toBeNull();
    expect(queryByTestId("btn-undo-timer")).toBeNull();

    // Drag handles appear on every Interval row
    expect(getAllByTestId("icon-drag-indicator")).toHaveLength(2);

    // Tapping an Interval row in Reorder Mode must NOT open Edit Interval modal
    fireEvent.press(getByText("High Interval"));
    expect(queryByText("Edit Interval")).toBeNull();

    // Exit via Done button
    fireEvent.press(doneBtn);
    expect(queryByText("Reorder Intervals")).toBeNull();
    expect(getByTestId("timer-editor-header")).toBeTruthy();
    expect(getByTestId("btn-add-interval")).toBeTruthy();
    expect(getByTestId("btn-undo-timer")).toBeTruthy();
    expect(queryAllByTestId("icon-drag-indicator")).toHaveLength(0);

    // 2. Re-enter via long-press on another Interval row and exit via X close button
    jest.clearAllMocks();
    fireEvent(getByText("Low Interval"), "longPress");
    expect(Haptics.impactAsync).toHaveBeenCalledWith(
      Haptics.ImpactFeedbackStyle.Medium
    );
    expect(getByText("Reorder Intervals")).toBeTruthy();
    expect(getAllByTestId("icon-drag-indicator")).toHaveLength(2);

    fireEvent.press(getByTestId("btn-close-reorder"));
    expect(queryByText("Reorder Intervals")).toBeNull();
    expect(getByTestId("timer-editor-header")).toBeTruthy();
    expect(queryAllByTestId("icon-drag-indicator")).toHaveLength(0);
  });

  it("drags via handle press-in or row long-press without mutating row styles or disabled state, and persists reordered intervals on back auto-save", async () => {
    const ReorderableListModule = require("../../components/ReorderableList");
    const mockDrag = jest.fn();
    let capturedProps: any = null;
    const renderSpy = jest
      .spyOn(ReorderableListModule.default, "render")
      .mockImplementation((props: any, ref: any) => {
        capturedProps = props;
        return React.createElement(FlatList, {
          ref,
          testID: props.testID,
          data: props.data,
          keyExtractor: props.keyExtractor,
          ListHeaderComponent: props.ListHeaderComponent,
          contentContainerStyle: props.contentContainerStyle,
          renderItem: ({ item, index }: any) =>
            props.renderItem({
              item,
              index,
              getIndex: () => index,
              drag: mockDrag,
              isActive: index === 0,
            }),
        });
      });

    try {
      const {
        getByTestId,
        getByText,
        getByPlaceholderText,
        getAllByTestId,
        mockNavigation,
        emitBeforeRemove,
      } = renderCreateTimerScreen();

      fireEvent(getByText("High Interval"), "longPress");

      const initialData = capturedProps.data;
      expect(initialData.map((i: any) => i.name)).toEqual([
        "High Interval",
        "Low Interval",
      ]);

      const activeRow = getByTestId(`interval-row-${initialData[0].id}`);
      expect(activeRow.props.accessibilityState?.disabled).not.toBe(true);
      const activeStyle = StyleSheet.flatten(activeRow.props.style);
      expect(activeStyle.backgroundColor).toBe(Colors.surface.card);
      expect(activeStyle.borderWidth).toBeUndefined();
      expect(activeStyle.borderColor).toBeUndefined();
      expect(activeStyle.borderLeftWidth).toBe(6);
      expect(activeStyle.borderRadius).toBe(RADIUS.md);

      const dragHandles = getAllByTestId("icon-drag-indicator");
      fireEvent(dragHandles[0], "pressIn");
      expect(mockDrag).toHaveBeenCalledTimes(1);

      fireEvent(activeRow, "longPress");
      expect(mockDrag).toHaveBeenCalledTimes(2);

      const reordered = [initialData[1], initialData[0]];
      act(() => {
        capturedProps.onDragEnd({ data: reordered, from: 0, to: 1 });
      });
      expect(capturedProps.data.map((i: any) => i.name)).toEqual([
        "Low Interval",
        "High Interval",
      ]);

      fireEvent.press(getByTestId("btn-close-reorder"));
      expect(capturedProps.data.map((i: any) => i.name)).toEqual([
        "Low Interval",
        "High Interval",
      ]);

      fireEvent.changeText(
        getByPlaceholderText("Morning Blast"),
        "Reordered HIIT"
      );
      const action = { type: "GO_BACK" };
      emitBeforeRemove(action);

      await waitFor(() => {
        expect(mockNavigation.dispatch).toHaveBeenCalledWith(action);
      });

      const stored = await AsyncStorage.getItem("@hiit_timers");
      expect(stored).toBeTruthy();
      const savedTimers: Timer[] = JSON.parse(stored!);
      expect(savedTimers[0].intervals.map((i) => i.name)).toEqual([
        "Low Interval",
        "High Interval",
      ]);
    } finally {
      renderSpy.mockRestore();
    }
  });

  it("emits timer_saved for create and edit modes without PII and records non-fatal on storage failure", async () => {
    const originalDev = (global as any).__DEV__;
    (global as any).__DEV__ = false;

    try {
      // Create mode
      const { getByPlaceholderText, emitBeforeRemove, unmount } =
        renderCreateTimerScreen();

      fireEvent.changeText(
        getByPlaceholderText("Morning Blast"),
        "Secret Name"
      );
      emitBeforeRemove({ type: "GO_BACK" });

      await waitFor(() => {
        expect(firebaseLogEvent).toHaveBeenCalledWith(
          expect.anything(),
          "timer_saved",
          {
            mode: "create",
            is_ai_generated: false,
            interval_count: 2,
            rounds: 3,
            total_seconds: 135,
          }
        );
      });
      unmount();

      // Edit mode
      jest.clearAllMocks();
      const existing: Timer = {
        id: "timer_existing_1",
        name: "My Existing Timer",
        rounds: 2,
        isAiGenerated: true,
        createdAt: 1000,
        intervals: [
          { id: "i1", name: "Work", duration: 40, color: "#1ACC6C" },
        ],
      };
      await AsyncStorage.setItem("@hiit_timers", JSON.stringify([existing]));

      const editView = renderCreateTimerScreen({ timer: existing });
      fireEvent.press(editView.getByTestId("btn-rounds-increment"));
      editView.emitBeforeRemove({ type: "GO_BACK" });

      await waitFor(() => {
        expect(firebaseLogEvent).toHaveBeenCalledWith(
          expect.anything(),
          "timer_saved",
          {
            mode: "edit",
            is_ai_generated: true,
            interval_count: 1,
            rounds: 3,
            total_seconds: 120,
          }
        );
      });
      editView.unmount();

      // Storage failure
      const consoleErrorSpy = jest
        .spyOn(console, "error")
        .mockImplementation(() => {});
      const saveErr = new Error("storage full");
      (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(saveErr);

      const errView = renderCreateTimerScreen({ timer: existing });
      fireEvent.press(errView.getByTestId("btn-rounds-increment"));
      errView.emitBeforeRemove({ type: "GO_BACK" });

      await waitFor(() => {
        expect(firebaseRecordError).toHaveBeenCalledWith(
          expect.anything(),
          saveErr,
          "storage.saveTimer"
        );
      });

      consoleErrorSpy.mockRestore();
    } finally {
      (global as any).__DEV__ = originalDev;
    }
  });

  it("opens a deep-link parsed shared Timer in import review mode, preserves metadata, and keeps import achievement eligibility on play", async () => {
    const sharedSource: Timer = {
      id: "timer_friend_1",
      name: "Shared Tabata +/=",
      rounds: 3,
      createdAt: 1700000000000,
      intervals: [
        {
          id: "orig_int_1",
          name: "Pushups",
          duration: 30,
          color: INTERVAL_COLORS.green,
          sound: "whistle",
          exerciseId: "pushups",
        },
        {
          id: "orig_int_2",
          name: "Rest",
          duration: 15,
          color: INTERVAL_COLORS.blue,
          sound: "none",
        },
      ],
    };

    const shareLink = buildTimerShareLink(sharedSource);
    const decoded = decodeShareLink(shareLink);
    const parsedTimer = decoded?.type === "timer" ? decoded.timer : undefined;
    expect(parsedTimer).toBeDefined();

    const {
      getByText,
      getByDisplayValue,
      getByTestId,
      mockNavigation,
      emitBeforeRemove,
    } = renderCreateTimerScreen({ timer: parsedTimer! });

    expect(getByDisplayValue("Shared Tabata +/=")).toBeTruthy();
    expect(getByText("Review & Import Shared Timer")).toBeTruthy();
    expect(getByText("Pushups")).toBeTruthy();
    expect(getByText("Rest")).toBeTruthy();
    expect(getByText("2m 15s")).toBeTruthy();

    // Pressing Play directly preserves ai_shared_ ID and createdAt=0 for import badge tracking
    fireEvent.press(getByTestId("btn-start-timer"));
    expect(mockNavigation.navigate).toHaveBeenCalledWith(
      "Timer",
      expect.objectContaining({
        timer: expect.objectContaining({
          id: expect.stringMatching(/^ai_shared_/),
          createdAt: 0,
          name: "Shared Tabata +/=",
          rounds: 3,
          intervals: expect.arrayContaining([
            expect.objectContaining({
              name: "Pushups",
              duration: 30,
              color: INTERVAL_COLORS.green,
              sound: "whistle",
              exerciseId: "pushups",
            }),
          ]),
        }),
      })
    );

    // Back press auto-saves the imported timer with preserved interval metadata
    const action = { type: "GO_BACK" };
    emitBeforeRemove(action);
    await waitFor(() => {
      expect(mockNavigation.dispatch).toHaveBeenCalledWith(action);
    });

    const storedRaw = await AsyncStorage.getItem("@hiit_timers");
    const storedTimers: Timer[] = storedRaw ? JSON.parse(storedRaw) : [];
    expect(storedTimers).toHaveLength(1);
    expect(storedTimers[0].id.startsWith("ai_shared_")).toBe(true);
    expect(storedTimers[0].intervals[0]).toMatchObject({
      name: "Pushups",
      duration: 30,
      color: INTERVAL_COLORS.green,
      sound: "whistle",
      exerciseId: "pushups",
    });
  });

  it("renders safely without crashing when given a legacy imported timer missing an id", () => {
    const legacyTimer = {
      id: undefined as unknown as string,
      name: "Legacy Shared Workout",
      rounds: 2,
      intervals: [
        { id: "", name: "Burpees", duration: 30, color: INTERVAL_COLORS.green },
      ],
    } as Timer;

    const { getByDisplayValue, getByText } = renderCreateTimerScreen({
      timer: legacyTimer,
    });

    expect(getByDisplayValue("Legacy Shared Workout")).toBeTruthy();
    expect(getByText("Burpees")).toBeTruthy();
    expect(getByText("1m")).toBeTruthy();
  });

  it("preserves isAiGenerated=false on non-AI shared Timers and isAiGenerated=true on AI shared Timers when starting or saving", async () => {
    const nonAiSharedTimer: Timer = {
      id: "ai_shared_1700000000_abc",
      name: "Friend Custom Routine",
      rounds: 2,
      createdAt: 0,
      intervals: [
        { id: "s1", name: "Squats", duration: 30, color: INTERVAL_COLORS.green },
      ],
    };

    const nonAiView = renderCreateTimerScreen({ timer: nonAiSharedTimer });

    fireEvent.press(nonAiView.getByTestId("btn-start-timer"));
    const startedNonAi = (nonAiView.mockNavigation.navigate as jest.Mock).mock
      .calls[0][1].timer as Timer;
    expect(startedNonAi.isAiGenerated).toBeFalsy();

    nonAiView.emitBeforeRemove({ type: "GO_BACK" });
    await waitFor(() => {
      expect(nonAiView.mockNavigation.dispatch).toHaveBeenCalled();
    });

    const storedAfterNonAi: Timer[] = JSON.parse(
      (await AsyncStorage.getItem("@hiit_timers")) || "[]"
    );
    expect(storedAfterNonAi).toHaveLength(1);
    expect(storedAfterNonAi[0].isAiGenerated).toBeFalsy();
    nonAiView.unmount();

    await AsyncStorage.clear();
    const aiSharedTimer: Timer = {
      id: "ai_shared_1700000001_xyz",
      name: "Shared AI Routine",
      rounds: 3,
      createdAt: 0,
      isAiGenerated: true,
      intervals: [
        {
          id: "s2",
          name: "Burpees",
          duration: 40,
          color: INTERVAL_COLORS.green,
        },
      ],
    };

    const aiView = renderCreateTimerScreen({ timer: aiSharedTimer });

    fireEvent.press(aiView.getByTestId("btn-start-timer"));
    const startedAi = (aiView.mockNavigation.navigate as jest.Mock).mock
      .calls[0][1].timer as Timer;
    expect(startedAi.isAiGenerated).toBe(true);

    aiView.emitBeforeRemove({ type: "GO_BACK" });
    await waitFor(() => {
      expect(aiView.mockNavigation.dispatch).toHaveBeenCalled();
    });

    const storedAfterAi: Timer[] = JSON.parse(
      (await AsyncStorage.getItem("@hiit_timers")) || "[]"
    );
    expect(storedAfterAi).toHaveLength(1);
    expect(storedAfterAi[0].isAiGenerated).toBe(true);
    aiView.unmount();
  });

  it("declares accessible button roles, labels, and long-press/drag reorder hints", () => {
    const timerWithTwo: Timer = {
      id: "timer-a11y",
      name: "HIIT Circuit",
      rounds: 3,
      createdAt: 123,
      intervals: [
        { id: "i1", name: "Work", duration: 30, color: "#1ACC6C" },
        { id: "i2", name: "Rest", duration: 15, color: "#3B82F6" },
      ],
    };

    const { getByTestId, getByLabelText, getByRole } = renderCreateTimerScreen({
      timer: timerWithTwo,
    });

    const row = getByTestId("interval-row-i1");
    expect(row.props.accessibilityRole).toBe("button");
    expect(row.props.accessibilityHint).toBe("Long press to reorder intervals");

    expect(getByTestId("btn-add-interval").props.accessibilityRole).toBe(
      "button"
    );
    expect(getByLabelText("Decrease rounds").props.accessibilityRole).toBe(
      "button"
    );
    expect(getByLabelText("Increase rounds").props.accessibilityRole).toBe(
      "button"
    );
    expect(getByTestId("btn-timer-menu").props.accessibilityRole).toBe(
      "button"
    );
    expect(getByTestId("btn-start-timer").props.accessibilityRole).toBe(
      "button"
    );

    // Enter reorder mode via long-press
    fireEvent(row, "longPress");
    expect(getByRole("header").props.children).toBe("Reorder Intervals");
    expect(getByTestId("btn-close-reorder").props.accessibilityRole).toBe(
      "button"
    );
    expect(getByTestId("btn-done-reorder").props.accessibilityRole).toBe(
      "button"
    );
    const dragHandle = getByTestId("interval-drag-handle-i1");
    expect(dragHandle.props.accessibilityRole).toBe("button");
    expect(dragHandle.props.accessibilityHint).toBe(
      "Press and drag to change order"
    );
  });

  it("applies keyboard clearance on both iOS and Android", () => {
    const originalOS = Platform.OS;
    const listeners: Record<string, ((e: any) => void)[]> = {};
    const addListenerSpy = jest
      .spyOn(Keyboard, "addListener")
      .mockImplementation((eventName: string, cb: (e: any) => void) => {
        listeners[eventName] = listeners[eventName] ?? [];
        listeners[eventName].push(cb);
        return {
          remove: jest.fn(() => {
            listeners[eventName] = (listeners[eventName] ?? []).filter(
              (fn) => fn !== cb
            );
          }),
        } as unknown as ReturnType<typeof Keyboard.addListener>;
      });

    try {
      Object.defineProperty(Platform, "OS", {
        configurable: true,
        value: "ios",
      });
      const iosView = renderCreateTimerScreen();
      expect(iosView.getByTestId("interval-list").props.keyboardDismissMode).toBe(
        "none"
      );

      act(() => {
        (listeners.keyboardWillShow ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 300, screenY: 544 } })
        );
      });
      expect(
        StyleSheet.flatten(
          iosView.getByTestId("create-timer-keyboard-viewport").props.style
        )
      ).toMatchObject({ paddingBottom: 300 });
      act(() => {
        (listeners.keyboardWillHide ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 0, screenY: 844 } })
        );
      });
      expect(
        StyleSheet.flatten(
          iosView.getByTestId("create-timer-keyboard-viewport").props.style
        ).paddingBottom ?? 0
      ).toBe(0);
      iosView.unmount();

      Object.defineProperty(Platform, "OS", {
        configurable: true,
        value: "android",
      });
      const androidView = renderCreateTimerScreen();

      act(() => {
        (listeners.keyboardDidShow ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 280, screenY: 564 } })
        );
      });
      expect(
        StyleSheet.flatten(
          androidView.getByTestId("create-timer-keyboard-viewport").props.style
        )
      ).toMatchObject({ paddingBottom: 246 });
      act(() => {
        (listeners.keyboardDidHide ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 0, screenY: 844 } })
        );
      });
      expect(
        StyleSheet.flatten(
          androidView.getByTestId("create-timer-keyboard-viewport").props.style
        ).paddingBottom ?? 0
      ).toBe(0);
      androidView.unmount();
    } finally {
      Object.defineProperty(Platform, "OS", {
        configurable: true,
        value: originalOS,
      });
      addListenerSpy.mockRestore();
    }
  });

  describe("step-by-step Undo button", () => {
    it("appears as a 44x44 floating button to the left of the + FAB when changes exist and steps back one change at a time", async () => {
      const existing: Timer = {
        id: "timer-undo-1",
        name: "Original HIIT",
        rounds: 3,
        createdAt: 1700000000000,
        intervals: [
          { id: "u1", name: "Sprint", duration: 30, color: "#1ACC6C" },
          { id: "u2", name: "Walk", duration: 15, color: "#3B82F6" },
        ],
      };

      const {
        getByTestId,
        queryByTestId,
        getByText,
        queryByText,
        getByDisplayValue,
      } = renderCreateTimerScreen({ timer: existing });

      // Hidden initially when clean
      expect(queryByTestId("btn-undo-timer")).toBeNull();

      // Step 1: Change name
      fireEvent.changeText(getByTestId("input-timer-name"), "Renamed HIIT");
      const undoBtn = getByTestId("btn-undo-timer");
      const undoStyle = StyleSheet.flatten(undoBtn.props.style);
      expect(undoStyle.width).toBe(UNDO_FAB_SIZE);
      expect(undoStyle.height).toBe(UNDO_FAB_SIZE);
      expect(undoStyle.shadowColor).toBe("#000000");
      expect(undoStyle.elevation).toBe(6);

      // Step 2: Change color inline
      fireEvent.press(getByTestId("workout-color-option-#3B82F6"));
      expect(
        getByTestId("workout-color-option-#3B82F6").props.accessibilityState
      ).toEqual({ selected: true });

      // Step 3: Increment rounds (3 -> 4)
      fireEvent.press(getByTestId("btn-rounds-increment"));
      expect(getByText("4")).toBeTruthy();

      // Step 4: Add a new interval
      fireEvent.press(getByTestId("btn-add-interval"));
      fireEvent.press(getByTestId("edit-interval-done-btn"));
      await waitFor(() => {
        expect(getByText("Interval 3")).toBeTruthy();
      });

      // Step 5: Edit an existing interval's name
      fireEvent.press(getByText("Walk"));
      fireEvent.changeText(getByDisplayValue("Walk"), "Jog");
      fireEvent.press(getByTestId("edit-interval-done-btn"));
      await waitFor(() => {
        expect(getByText("Jog")).toBeTruthy();
      });

      // Undo Step 5 -> Jog reverts to Walk and shows Edit undone toast
      fireEvent.press(getByTestId("btn-undo-timer"));
      expect(getByText("Walk")).toBeTruthy();
      expect(queryByText("Jog")).toBeNull();
      expect(getByTestId("toast-message").props.children).toBe("Edit undone");

      // Undo Step 4 -> Interval 3 removed and replaces toast with Add undone
      fireEvent.press(getByTestId("btn-undo-timer"));
      expect(queryByText("Interval 3")).toBeNull();
      expect(getByTestId("toast-message").props.children).toBe("Add undone");

      // Undo Step 3 -> Rounds reverts 4 -> 3 and replaces toast with Rounds change undone
      fireEvent.press(getByTestId("btn-undo-timer"));
      expect(getByText("3")).toBeTruthy();
      expect(getByTestId("toast-message").props.children).toBe(
        "Rounds change undone"
      );

      // Undo Step 2 -> Color reverts to None and replaces toast with Color selection undone
      fireEvent.press(getByTestId("btn-undo-timer"));
      expect(
        getByTestId("workout-color-option-none").props.accessibilityState
      ).toEqual({ selected: true });
      expect(getByTestId("toast-message").props.children).toBe(
        "Color selection undone"
      );

      // Undo Step 1 -> Name reverts to Original HIIT, replaces toast with Name change undone, and Undo button hides
      fireEvent.press(getByTestId("btn-undo-timer"));
      expect(getByTestId("input-timer-name").props.value).toBe("Original HIIT");
      expect(getByTestId("toast-message").props.children).toBe(
        "Name change undone"
      );
      expect(queryByTestId("btn-undo-timer")).toBeNull();
    });

    it("shows action-specific undo toasts for duplicate, delete, move, and rounds decrement", async () => {
      const ReorderableListModule = require("../../components/ReorderableList");
      let capturedProps: any = null;
      const renderSpy = jest
        .spyOn(ReorderableListModule.default, "render")
        .mockImplementation((props: any, ref: any) => {
          capturedProps = props;
          return React.createElement(FlatList, {
            ref,
            testID: props.testID,
            data: props.data,
            keyExtractor: props.keyExtractor,
            renderItem: ({ item }: any) =>
              props.renderItem({ item, drag: jest.fn(), isActive: false }),
          });
        });

      const existing: Timer = {
        id: "timer-undo-2",
        name: "Toast HIIT",
        rounds: 3,
        createdAt: 1700000000000,
        intervals: [
          { id: "u1", name: "Sprint", duration: 30, color: "#1ACC6C" },
          { id: "u2", name: "Walk", duration: 15, color: "#3B82F6" },
        ],
      };

      try {
        const { getByTestId, getByText } = renderCreateTimerScreen({
          timer: existing,
        });

        // Decrement rounds (3 -> 2)
        fireEvent.press(getByTestId("btn-rounds-decrement"));

        // Duplicate Walk
        fireEvent.press(getByText("Walk"));
        fireEvent.press(getByTestId("edit-interval-duplicate-btn"));
        fireEvent.press(getByTestId("edit-interval-done-btn"));

        // Delete Sprint
        fireEvent.press(getByText("Sprint"));
        fireEvent.press(getByTestId("edit-interval-delete-btn"));

        // Reorder remaining intervals
        act(() => {
          capturedProps.onDragEnd({
            data: [...capturedProps.data].reverse(),
          });
        });

        // Undo move
        fireEvent.press(getByTestId("btn-undo-timer"));
        expect(getByTestId("toast-message").props.children).toBe("Move undone");

        // Undo delete
        fireEvent.press(getByTestId("btn-undo-timer"));
        expect(getByTestId("toast-message").props.children).toBe(
          "Delete undone"
        );

        // Undo duplicate
        fireEvent.press(getByTestId("btn-undo-timer"));
        expect(getByTestId("toast-message").props.children).toBe(
          "Duplicate undone"
        );

        // Undo decrement rounds
        fireEvent.press(getByTestId("btn-undo-timer"));
        expect(getByTestId("toast-message").props.children).toBe(
          "Rounds change undone"
        );
      } finally {
        renderSpy.mockRestore();
      }
    });
  });

  describe("silent auto-save on back press and app background", () => {
    it("allows navigating back immediately without toast or alert when clean in create and edit modes", () => {
      const createView = renderCreateTimerScreen();
      const createEvt = createView.emitBeforeRemove({ type: "GO_BACK" });
      expect(createEvt.preventDefault).not.toHaveBeenCalled();
      expect(createView.queryByText("Unsaved Changes")).toBeNull();
      expect(createView.queryByTestId("toast-message")).toBeNull();
      createView.unmount();

      const existing: Timer = {
        id: "timer_clean_edit",
        name: "Steady State",
        rounds: 2,
        createdAt: 1700000000000,
        intervals: [
          { id: "c1", name: "Work", duration: 30, color: "#1ACC6C" },
        ],
      };
      const editView = renderCreateTimerScreen({ timer: existing });
      const editEvt = editView.emitBeforeRemove({ type: "POP" });
      expect(editEvt.preventDefault).not.toHaveBeenCalled();
      expect(editView.queryByText("Unsaved Changes")).toBeNull();
      expect(editView.queryByTestId("toast-message")).toBeNull();
    });

    it("silently overwrites an existing timer on back press without confirmation modal and shows saved toast", async () => {
      const existing: Timer = {
        id: "timer_direct_save",
        name: "Original Tabata",
        rounds: 4,
        createdAt: 1700000000000,
        intervals: [
          { id: "ds1", name: "Work", duration: 20, color: "#1ACC6C" },
        ],
      };
      await AsyncStorage.setItem("@hiit_timers", JSON.stringify([existing]));

      const {
        getByDisplayValue,
        getByText,
        queryByText,
        mockNavigation,
        emitBeforeRemove,
      } = renderCreateTimerScreen({ timer: existing });

      fireEvent.changeText(
        getByDisplayValue("Original Tabata"),
        "Updated Tabata"
      );

      const action = { type: "GO_BACK" };
      const evt = emitBeforeRemove(action);
      expect(evt.preventDefault).toHaveBeenCalledTimes(1);

      await waitFor(() => {
        expect(mockNavigation.dispatch).toHaveBeenCalledWith(action);
      });
      expect(queryByText("Unsaved Changes")).toBeNull();
      expect(queryByText("Save Changes?")).toBeNull();
      expect(getByText("Updated Tabata saved.")).toBeTruthy();

      const stored: Timer[] = JSON.parse(
        (await AsyncStorage.getItem("@hiit_timers")) || "[]"
      );
      expect(stored).toHaveLength(1);
      expect(stored[0].id).toBe("timer_direct_save");
      expect(stored[0].name).toBe("Updated Tabata");
    });

    it("auto-saves valid unsaved changes on AppState background/inactive without creating duplicate Timers on subsequent edits or back press", async () => {
      let appStateListener: ((state: string) => void) | null = null;
      const appStateSpy = jest
        .spyOn(AppState, "addEventListener")
        .mockImplementation((type: string, listener: any) => {
          if (type === "change") {
            appStateListener = listener;
          }
          return { remove: jest.fn() } as any;
        });

      try {
        const {
          getByPlaceholderText,
          getByTestId,
          queryByTestId,
          getByText,
          mockNavigation,
          emitBeforeRemove,
        } = renderCreateTimerScreen();

        fireEvent.changeText(
          getByPlaceholderText("Morning Blast"),
          "Background HIIT"
        );

        // Move app to background -> saves silently without toast
        await act(async () => {
          appStateListener?.("background");
        });

        await waitFor(async () => {
          const storedRaw = await AsyncStorage.getItem("@hiit_timers");
          expect(storedRaw).toBeTruthy();
          const stored: Timer[] = JSON.parse(storedRaw!);
          expect(stored).toHaveLength(1);
          expect(stored[0].name).toBe("Background HIIT");
        });
        expect(queryByTestId("toast-message")).toBeNull();

        // Make another edit and move to inactive -> overwrites same record
        fireEvent.press(getByTestId("btn-rounds-increment"));
        await act(async () => {
          appStateListener?.("inactive");
        });

        await waitFor(async () => {
          const stored: Timer[] = JSON.parse(
            (await AsyncStorage.getItem("@hiit_timers")) || "[]"
          );
          expect(stored).toHaveLength(1);
          expect(stored[0].rounds).toBe(4);
        });

        // Make one more edit and press Back -> overwrites same record and shows toast
        fireEvent.changeText(
          getByTestId("input-timer-name"),
          "Background HIIT Final"
        );
        const action = { type: "GO_BACK" };
        emitBeforeRemove(action);

        await waitFor(() => {
          expect(mockNavigation.dispatch).toHaveBeenCalledWith(action);
        });
        expect(getByText("Background HIIT Final saved.")).toBeTruthy();

        const finalStored: Timer[] = JSON.parse(
          (await AsyncStorage.getItem("@hiit_timers")) || "[]"
        );
        expect(finalStored).toHaveLength(1);
        expect(finalStored[0].name).toBe("Background HIIT Final");
        expect(finalStored[0].rounds).toBe(4);
      } finally {
        appStateSpy.mockRestore();
      }
    });
  });

  describe("Workout Color inline palette", () => {
    it("renders all 8 swatches inline in 2x4 layout without trigger/tray, selects a color in one tap, and persists color on back auto-save", async () => {
      const {
        getByTestId,
        queryByTestId,
        getByPlaceholderText,
        emitBeforeRemove,
      } = renderCreateTimerScreen();

      expect(queryByTestId("workout-color-trigger")).toBeNull();
      expect(queryByTestId("workout-color-tray")).toBeNull();
      expect(
        getByTestId("workout-color-option-none").props.accessibilityState
      ).toEqual({ selected: true });

      fireEvent.press(getByTestId("workout-color-option-#3B82F6"));
      expect(
        getByTestId("workout-color-option-#3B82F6").props.accessibilityState
      ).toEqual({ selected: true });
      expect(
        within(getByTestId("workout-color-option-#3B82F6")).getByTestId(
          "icon-checkmark"
        )
      ).toBeTruthy();
      expect(
        getByTestId("workout-color-option-none").props.accessibilityState
      ).toEqual({ selected: false });

      fireEvent.changeText(getByPlaceholderText("Morning Blast"), "Blue HIIT");
      emitBeforeRemove({ type: "GO_BACK" });

      await waitFor(() => {
        expect(AsyncStorage.setItem).toHaveBeenCalled();
      });

      const savedCall = (AsyncStorage.setItem as jest.Mock).mock.calls.find(
        ([key]) => key === "@hiit_timers"
      );
      const savedTimers = JSON.parse(savedCall[1]);
      expect(savedTimers[0].name).toBe("Blue HIIT");
      expect(savedTimers[0].color).toBe("#3B82F6");
    });

    it("loads existing normalized color in edit mode, detects unsaved color changes, and includes color when starting directly", async () => {
      const existingTimer: Timer = {
        id: "timer_color_1",
        name: "Purple Sprint",
        rounds: 2,
        color: "#8338ec",
        createdAt: 1700000000000,
        intervals: [
          { id: "i1", name: "Work", duration: 30, color: "#1ACC6C" },
        ],
      };

      const { getByTestId, mockNavigation, emitBeforeRemove } =
        renderCreateTimerScreen({ timer: existingTimer });

      expect(
        getByTestId("workout-color-option-#8338EC").props.accessibilityState
      ).toEqual({ selected: true });

      // Starting directly passes color on unsavedTimer
      fireEvent.press(getByTestId("btn-start-timer"));
      expect(mockNavigation.navigate).toHaveBeenCalledWith(
        "Timer",
        expect.objectContaining({
          timer: expect.objectContaining({
            name: "Purple Sprint",
            color: "#8338EC",
          }),
        })
      );

      // Selecting None triggers auto-save on back press
      fireEvent.press(getByTestId("workout-color-option-none"));
      expect(
        getByTestId("workout-color-option-none").props.accessibilityState
      ).toEqual({ selected: true });

      const action = { type: "GO_BACK" };
      const evt = emitBeforeRemove(action);
      expect(evt.preventDefault).toHaveBeenCalledTimes(1);

      await waitFor(() => {
        expect(mockNavigation.dispatch).toHaveBeenCalledWith(action);
      });
    });

    it("omits color on save when None is selected and normalizes off-palette colors to None", async () => {
      const offPaletteTimer: Timer = {
        id: "timer_off_palette",
        name: "Legacy Timer",
        rounds: 2,
        color: "#123456",
        createdAt: 1700000000000,
        intervals: [
          { id: "i1", name: "Work", duration: 20, color: "#1ACC6C" },
        ],
      };

      const { getByTestId, emitBeforeRemove } = renderCreateTimerScreen({
        timer: offPaletteTimer,
      });

      expect(
        getByTestId("workout-color-option-none").props.accessibilityState
      ).toEqual({ selected: true });

      // Make dirty so back press persists the normalized timer
      fireEvent.press(getByTestId("btn-rounds-increment"));
      emitBeforeRemove({ type: "GO_BACK" });

      await waitFor(() => {
        expect(AsyncStorage.setItem).toHaveBeenCalled();
      });

      const savedCall = (AsyncStorage.setItem as jest.Mock).mock.calls.find(
        ([key]) => key === "@hiit_timers"
      );
      const savedTimers = JSON.parse(savedCall[1]);
      expect(savedTimers[0].color).toBeUndefined();
    });

    it("keeps multi-unit Total Time single-line and balanced for narrow 360px viewports", () => {
      const longTimer: Timer = {
        id: "timer_long_duration",
        name: "Endurance Session",
        rounds: 3,
        createdAt: 1700000000000,
        intervals: [
          { id: "l1", name: "Run", duration: 1815, color: "#1ACC6C" },
        ],
      };

      const { getByTestId } = renderCreateTimerScreen({ timer: longTimer });
      const roundsLabelRow = getByTestId("timer-header-rounds-label-row");
      const badge = within(roundsLabelRow).getByTestId("timer-total-time-badge");
      const badgeStyle = StyleSheet.flatten(badge.props.style);
      expect(badgeStyle.flexShrink).toBe(1);

      const durationText = within(badge).getByText("1h 30m 45s");
      expect(durationText.props.numberOfLines).toBe(1);
    });
  });

  describe("Kebab Menu Duplicate", () => {
    const baseTimer: Timer = {
      id: "timer_orig_1",
      name: "Morning Blast",
      rounds: 3,
      color: "#1ACC6C",
      createdAt: 1700000000000,
      intervals: [
        { id: "int_1", name: "Sprint", duration: 30, color: "#1ACC6C" },
        { id: "int_2", name: "Rest", duration: 15, color: "#3B82F6" },
      ],
    };

    it("shows Duplicate above Delete in edit mode and keeps the kebab menu hidden in create and import preview modes", () => {
      // Create mode: no kebab menu
      const createRender = renderCreateTimerScreen();
      expect(createRender.queryByTestId("btn-timer-menu")).toBeNull();
      createRender.unmount();

      // Import preview mode: no kebab menu
      const importedTimer: Timer = {
        ...baseTimer,
        id: "ai_shared_import_1",
        createdAt: 0,
      };
      const importRender = renderCreateTimerScreen({ timer: importedTimer });
      expect(importRender.queryByTestId("btn-timer-menu")).toBeNull();
      importRender.unmount();

      // Edit mode: kebab menu shows Share, Duplicate, and Delete
      const { getByTestId } = renderCreateTimerScreen({ timer: baseTimer });
      fireEvent.press(getByTestId("btn-timer-menu"));

      const menuCard = getByTestId("timer-kebab-menu");
      const menuButtons = within(menuCard).getAllByRole("button");
      expect(menuButtons).toHaveLength(3);
      expect(menuButtons[0].props.testID).toBe("btn-share-timer");
      expect(menuButtons[1].props.testID).toBe("btn-duplicate-timer");
      expect(menuButtons[2].props.testID).toBe("btn-delete-timer");
    });

    it("shares the current timer via the kebab menu Share action and logs analytics on success", async () => {
      const originalDev = (global as any).__DEV__;
      (global as any).__DEV__ = false;
      const shareSpy = jest.spyOn(Share, "share").mockResolvedValueOnce({
        action: Share.sharedAction,
        activityType: "com.apple.UIKit.activity.Message",
      });

      try {
        const { getByTestId } = renderCreateTimerScreen({ timer: baseTimer });

        fireEvent.changeText(
          getByTestId("input-timer-name"),
          "Morning Blast Pro"
        );
        fireEvent.press(getByTestId("btn-timer-menu"));
        fireEvent.press(getByTestId("btn-share-timer"));

        await waitFor(() => {
          expect(shareSpy).toHaveBeenCalledTimes(1);
        });

        const [shareContent, shareOptions] = shareSpy.mock.calls[0];
        expect(shareContent.title).toBe("Share Timer: Morning Blast Pro");
        expect(shareContent.message).toContain("Morning Blast Pro");
        expect(shareContent.message).toContain("https://interval.plyonest.com/timer/?d=");
        expect(shareOptions).toEqual({
          dialogTitle: "Share Timer: Morning Blast Pro",
          subject: "Share Timer: Morning Blast Pro",
        });

        await waitFor(() => {
          expect(firebaseLogEvent).toHaveBeenCalledWith(
            expect.anything(),
            "timer_shared",
            { method: "link", count: 1 }
          );
        });
      } finally {
        shareSpy.mockRestore();
        (global as any).__DEV__ = originalDev;
      }
    });

    it("handles share failures via the shared share-error handler in the Timer editor", async () => {
      const originalDev = (global as any).__DEV__;
      (global as any).__DEV__ = false;
      const shareError = new Error("Timer share sheet failed");
      const shareSpy = jest.spyOn(Share, "share").mockRejectedValueOnce(shareError);

      try {
        const { getByTestId, getByText } = renderCreateTimerScreen({
          timer: baseTimer,
        });

        fireEvent.press(getByTestId("btn-timer-menu"));
        fireEvent.press(getByTestId("btn-share-timer"));

        await waitFor(() => {
          expect(getByText("Unable to Share")).toBeTruthy();
          expect(
            getByText("Something went wrong while sharing. Please try again.")
          ).toBeTruthy();
        });

        expect(firebaseRecordError).toHaveBeenCalledWith(
          expect.anything(),
          shareError,
          "share.timer"
        );
      } finally {
        shareSpy.mockRestore();
        (global as any).__DEV__ = originalDev;
      }
    });

    it("blocks sharing and shows the validation alert when the timer name is blank", async () => {
      const shareSpy = jest.spyOn(Share, "share");

      try {
        const { getByTestId, getByText } = renderCreateTimerScreen({
          timer: baseTimer,
        });

        fireEvent.changeText(getByTestId("input-timer-name"), "   ");
        fireEvent.press(getByTestId("btn-timer-menu"));
        fireEvent.press(getByTestId("btn-share-timer"));

        await waitFor(() => {
          expect(getByText("Please enter a name for your timer.")).toBeTruthy();
        });
        expect(shareSpy).not.toHaveBeenCalled();
      } finally {
        shareSpy.mockRestore();
      }
    });

    it("blocks duplication and shows the validation alert when the timer name is blank", async () => {
      await AsyncStorage.setItem("@hiit_timers", JSON.stringify([baseTimer]));

      const { getByTestId, getByText } = renderCreateTimerScreen({
        timer: baseTimer,
      });

      fireEvent.changeText(getByTestId("input-timer-name"), "   ");
      fireEvent.press(getByTestId("btn-timer-menu"));
      fireEvent.press(getByTestId("btn-duplicate-timer"));

      await waitFor(() => {
        expect(getByText("Please enter a name for your timer.")).toBeTruthy();
      });

      const storedTimers: Timer[] = JSON.parse(
        (await AsyncStorage.getItem("@hiit_timers")) || "[]"
      );
      expect(storedTimers).toHaveLength(1);
      expect(storedTimers[0].id).toBe(baseTimer.id);
    });

    it("silently auto-saves pending edits to the original, clones with incremented copy naming, inserts right after original in unified order, switches in-place, resets undo, and shows duplicate toast", async () => {
      const originalDev = (global as any).__DEV__;
      (global as any).__DEV__ = false;

      try {
        const existingCopy: Timer = {
          ...baseTimer,
          id: "timer_existing_copy",
          name: "Morning Blast (Copy)",
        };
        const otherTimer: Timer = {
          ...baseTimer,
          id: "timer_other",
          name: "Evening Burn",
        };
        await AsyncStorage.setItem(
          "@hiit_timers",
          JSON.stringify([baseTimer, existingCopy, otherTimer])
        );
        await AsyncStorage.setItem(
          UNIFIED_WORKOUT_ORDER_STORAGE_KEY,
          JSON.stringify([
            { type: "timer", id: baseTimer.id },
            { type: "timer", id: otherTimer.id },
            { type: "timer", id: existingCopy.id },
          ])
        );

        const { getByTestId, getByText, queryByTestId, queryByText } =
          renderCreateTimerScreen({ timer: baseTimer });

        // Make a valid unsaved edit (increment rounds from 3 -> 4) so undo stack is active
        fireEvent.press(getByTestId("btn-rounds-increment"));
        expect(getByTestId("btn-undo-timer")).toBeTruthy();

        // Tap Duplicate in kebab menu
        fireEvent.press(getByTestId("btn-timer-menu"));
        fireEvent.press(getByTestId("btn-duplicate-timer"));

        await waitFor(() => {
          expect(getByText("Morning Blast (Copy 2) created")).toBeTruthy();
        });

        // Silent auto-save must NOT fire the saved toast
        expect(queryByText("Morning Blast saved.")).toBeNull();

        // Undo stack is freshly reset
        expect(queryByTestId("btn-undo-timer")).toBeNull();

        // Editor switched in-place onto the new copy
        expect(getByTestId("input-timer-name").props.value).toBe(
          "Morning Blast (Copy 2)"
        );

        // Success haptics & analytics logged
        expect(Haptics.notificationAsync).toHaveBeenCalledWith(
          Haptics.NotificationFeedbackType.Success
        );
        await waitFor(() => {
          expect(firebaseLogEvent).toHaveBeenCalledWith(
            expect.anything(),
            "timer_duplicated",
            { interval_count: 2 }
          );
        });

        // Original was saved with rounds=4, and duplicate was persisted with fresh IDs and rounds=4
        const storedTimers: Timer[] = JSON.parse(
          (await AsyncStorage.getItem("@hiit_timers")) || "[]"
        );
        expect(storedTimers).toHaveLength(4);
        const savedOriginal = storedTimers.find((t) => t.id === baseTimer.id);
        const savedDuplicate = storedTimers.find(
          (t) => t.name === "Morning Blast (Copy 2)"
        );
        expect(savedOriginal?.rounds).toBe(4);
        expect(savedDuplicate).toBeDefined();
        expect(savedDuplicate?.id).not.toBe(baseTimer.id);
        expect(savedDuplicate?.rounds).toBe(4);
        expect(savedDuplicate?.intervals[0].id).not.toBe(
          baseTimer.intervals[0].id
        );

        // Duplicate inserted immediately after original in unified workout order
        const unifiedOrder = JSON.parse(
          (await AsyncStorage.getItem(UNIFIED_WORKOUT_ORDER_STORAGE_KEY)) || "[]"
        );
        expect(unifiedOrder).toEqual([
          { type: "timer", id: baseTimer.id },
          { type: "timer", id: savedDuplicate!.id },
          { type: "timer", id: otherTimer.id },
          { type: "timer", id: existingCopy.id },
        ]);
      } finally {
        (global as any).__DEV__ = originalDev;
      }
    });

    it("targets the newly created duplicate for subsequent edits, Play, and Delete while keeping the original intact", async () => {
      await AsyncStorage.setItem("@hiit_timers", JSON.stringify([baseTimer]));

      const { getByTestId, getByText, mockNavigation } =
        renderCreateTimerScreen({ timer: baseTimer });

      // Duplicate the timer
      fireEvent.press(getByTestId("btn-timer-menu"));
      fireEvent.press(getByTestId("btn-duplicate-timer"));

      await waitFor(() => {
        expect(getByText("Morning Blast (Copy) created")).toBeTruthy();
      });

      const storedAfterDuplicate: Timer[] = JSON.parse(
        (await AsyncStorage.getItem("@hiit_timers")) || "[]"
      );
      const duplicateTimer = storedAfterDuplicate.find(
        (t) => t.id !== baseTimer.id
      )!;
      expect(duplicateTimer).toBeDefined();

      // Rename the copy and press Play -> launches copy with its new ID and name
      fireEvent.changeText(getByTestId("input-timer-name"), "Custom Copy");
      fireEvent.press(getByTestId("btn-start-timer"));
      expect(mockNavigation.navigate).toHaveBeenCalledWith(
        "Timer",
        expect.objectContaining({
          timer: expect.objectContaining({
            id: duplicateTimer.id,
            name: "Custom Copy",
          }),
        })
      );

      // Delete from kebab menu -> deletes the duplicate, preserving the original
      fireEvent.press(getByTestId("btn-timer-menu"));
      fireEvent.press(getByTestId("btn-delete-timer"));

      await waitFor(() => {
        expect(getByText("Delete")).toBeTruthy();
      });
      fireEvent.press(getByText("Delete"));

      await waitFor(() => {
        expect(mockNavigation.popToTop).toHaveBeenCalledTimes(1);
      });

      const storedAfterDelete: Timer[] = JSON.parse(
        (await AsyncStorage.getItem("@hiit_timers")) || "[]"
      );
      expect(storedAfterDelete).toHaveLength(1);
      expect(storedAfterDelete[0].id).toBe(baseTimer.id);
      expect(storedAfterDelete[0].name).toBe("Morning Blast");
    });
  });

  describe("Done mode (post-generation / post-import)", () => {
    const generatedTimer: Timer = {
      id: "ai_done_1",
      name: "Spaghetti Leg Express",
      rounds: 3,
      createdAt: 1700000000000,
      isAiGenerated: true,
      intervals: [
        { id: "int_d1", name: "Squats", duration: 30, color: "#1ACC6C" },
        { id: "int_d2", name: "Rest", duration: 15, color: "#3B82F6" },
      ],
    };

    it("hides the left Back arrow while keeping the kebab menu and Play button, renders a bottom-docked Done button with dynamic bottom scroll shadow, and elevates the FAB row above the measured Done footer", async () => {
      await AsyncStorage.setItem(
        "@hiit_timers",
        JSON.stringify([generatedTimer])
      );

      const { getByTestId, queryByTestId, getByText } = renderCreateTimerScreen({
        timer: generatedTimer,
        doneMode: true,
      });

      // Left Back arrow is hidden
      expect(queryByTestId("btn-back-create-timer")).toBeNull();

      // Kebab menu and Play button remain available
      expect(getByTestId("btn-timer-menu")).toBeTruthy();
      expect(getByTestId("btn-start-timer")).toBeTruthy();

      // Bottom row aligns flush with Spacing.screen without back-arrow indent
      const bottomRowStyle = StyleSheet.flatten(
        getByTestId("timer-header-bottom-row").props.style
      );
      expect(bottomRowStyle.paddingLeft).toBe(Spacing.screen);

      // Bottom-docked Done primary button renders with safe-area padding
      const doneFooter = getByTestId("timer-done-footer");
      const doneFooterStyle = StyleSheet.flatten(doneFooter.props.style);
      expect(doneFooterStyle.paddingBottom).toBeGreaterThanOrEqual(34);
      expect(getByTestId("btn-done-create-timer")).toBeTruthy();
      expect(getByText("Done")).toBeTruthy();

      // Measure footer height -> FAB row elevates cleanly above Done footer
      fireEvent(doneFooter, "layout", {
        nativeEvent: { layout: { x: 0, y: 700, width: 390, height: 104 } },
      });

      const fabContainerStyle = StyleSheet.flatten(
        getByTestId("timer-add-interval-fab-container").props.style
      );
      expect(fabContainerStyle.bottom).toBe(104 + Spacing.md);

      const list = getByTestId("interval-list");
      const listContentStyle = StyleSheet.flatten(
        list.props.contentContainerStyle
      );
      expect(listContentStyle.paddingBottom).toBeGreaterThanOrEqual(
        PRIMARY_FAB_SIZE + Spacing.md * 2
      );

      // Dynamic bottom scroll shadow appears when content overflows below
      expect(queryByTestId("timer-editor-bottom-shadow")).toBeNull();
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 0 },
          contentSize: { width: 390, height: 1200 },
          layoutMeasurement: { width: 390, height: 500 },
        },
      });
      expect(getByTestId("timer-editor-bottom-shadow")).toBeTruthy();

      // Disappears when scrolled to bottom
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 700 },
          contentSize: { width: 390, height: 1200 },
          layoutMeasurement: { width: 390, height: 500 },
        },
      });
      expect(queryByTestId("timer-editor-bottom-shadow")).toBeNull();
    });

    it("tapping Done without further edits navigates cleanly to Root, and tapping Done after edits flushes persistence before returning to Root", async () => {
      await AsyncStorage.setItem(
        "@hiit_timers",
        JSON.stringify([generatedTimer])
      );

      // Case 1: no further edits -> pops cleanly to Root
      const unchanged = renderCreateTimerScreen({
        timer: generatedTimer,
        doneMode: true,
      });
      fireEvent.press(unchanged.getByTestId("btn-done-create-timer"));
      await waitFor(() => {
        expect(unchanged.mockNavigation.navigate).toHaveBeenCalledWith(
          "Root",
          expect.objectContaining({
            targetTab: "workouts",
            highlightItemId: generatedTimer.id,
            highlightToken: expect.any(Number),
          })
        );
      });
      unchanged.unmount();

      // Case 2: further edits -> persists edits, shows toast, pops to Root
      const edited = renderCreateTimerScreen({
        timer: generatedTimer,
        doneMode: true,
      });
      fireEvent.changeText(
        edited.getByTestId("input-timer-name"),
        "Spaghetti Leg Edited"
      );
      fireEvent.press(edited.getByTestId("btn-done-create-timer"));

      await waitFor(async () => {
        const stored: Timer[] = JSON.parse(
          (await AsyncStorage.getItem("@hiit_timers")) || "[]"
        );
        expect(stored[0].name).toBe("Spaghetti Leg Edited");
        expect(edited.mockNavigation.navigate).toHaveBeenCalledWith(
          "Root",
          expect.objectContaining({
            targetTab: "workouts",
            highlightItemId: generatedTimer.id,
            highlightToken: expect.any(Number),
          })
        );
      });
      expect(edited.getByText("Spaghetti Leg Edited saved.")).toBeTruthy();
    });

    it("hardware back in Done mode flushes further edits and exits cleanly", async () => {
      await AsyncStorage.setItem(
        "@hiit_timers",
        JSON.stringify([generatedTimer])
      );

      const { getByTestId, emitBeforeRemove, mockNavigation } =
        renderCreateTimerScreen({
          timer: generatedTimer,
          doneMode: true,
        });

      fireEvent.changeText(
        getByTestId("input-timer-name"),
        "Timer Back Saved"
      );

      emitBeforeRemove({ type: "GO_BACK" });

      await waitFor(async () => {
        const stored: Timer[] = JSON.parse(
          (await AsyncStorage.getItem("@hiit_timers")) || "[]"
        );
        expect(stored[0].name).toBe("Timer Back Saved");
        expect(mockNavigation.navigate).toHaveBeenCalledWith(
          "Root",
          expect.objectContaining({
            targetTab: "workouts",
            highlightItemId: generatedTimer.id,
            highlightToken: expect.any(Number),
          })
        );
      });
    });
  });
});
