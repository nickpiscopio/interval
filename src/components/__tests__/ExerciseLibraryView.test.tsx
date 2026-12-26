import React from "react";
import { FlatList, StyleSheet, TextInput } from "react-native";
import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import { render, fireEvent, waitFor } from "@testing-library/react-native";
import { logEvent as firebaseLogEvent } from "@react-native-firebase/analytics";
import { ExerciseLibraryView } from "../ExerciseLibraryView";
import Colors from "../../constants/Colors";
import FontSize from "../../constants/FontSize";
import Spacing, { COMPACT_CONTROL, RADIUS, TOUCH_TARGET } from "../../constants/Spacing";

describe("ExerciseLibraryView Component", () => {
  it("omits Category and Body Part labels and uses Spacing.sm vertical rhythm between search bar and filter carousels", () => {
    const { queryByTestId, queryByText, getByTestId } = render(
      <ExerciseLibraryView
        onStartQuickRoutine={jest.fn()}
        onCreateCustomTimer={jest.fn()}
      />
    );

    expect(queryByTestId("exercise-category-label")).toBeNull();
    expect(queryByText("Category")).toBeNull();
    expect(queryByTestId("exercise-body-part-label")).toBeNull();
    expect(queryByText("Body Part")).toBeNull();

    const searchBar = getByTestId("exercise-search-bar");
    const searchStyle = StyleSheet.flatten(searchBar.props.style);
    expect(searchStyle.marginBottom).toBe(Spacing.sm);

    const categoriesWrapper = getByTestId("categories-filter-wrapper");
    const categoriesWrapperStyle = StyleSheet.flatten(categoriesWrapper.props.style);
    expect(categoriesWrapperStyle.marginBottom).toBe(Spacing.sm);
  });
  it("renders exercises and filters by category and body part", () => {
    const onQuickRoutine = jest.fn();
    const onCustomTimer = jest.fn();

    const { getByText, getAllByText, getByPlaceholderText, queryByText } = render(
      <ExerciseLibraryView
        onStartQuickRoutine={onQuickRoutine}
        onCreateCustomTimer={onCustomTimer}
      />
    );

    expect(getByPlaceholderText("Search exercises, body parts, or instructions...")).toBeTruthy();
    expect(getByText("All Categories")).toBeTruthy();
    expect(getByText("All Body Parts")).toBeTruthy();
    expect(getByText("Tibialis Raises")).toBeTruthy();

    // Filter by Cardio category (hides Physical Therapy exercises like Tibialis Raises)
    fireEvent.press(getAllByText("Cardio")[0]);
    expect(queryByText("Tibialis Raises")).toBeNull();

    // Reset category filter with All Categories pill
    fireEvent.press(getByText("All Categories"));
    expect(getByText("Tibialis Raises")).toBeTruthy();

    // Filter by Physical Therapy category (first element is the filter pill)
    const ptPills = getAllByText("Physical Therapy");
    fireEvent.press(ptPills[0]);
    expect(getByText("Tibialis Raises")).toBeTruthy();

    // Filter by Ankle & Feet body part
    const anklePills = getAllByText("Ankle & Feet");
    fireEvent.press(anklePills[0]);
    expect(getByText("Tibialis Raises")).toBeTruthy();

    // Reset body part filter with All Body Parts pill
    const allBodyPartsPill = getByText("All Body Parts");
    fireEvent.press(allBodyPartsPill);
    expect(getByText("Tibialis Raises")).toBeTruthy();
  });

  it("searches across exercise name, description, and keywords", () => {
    const { getByText, getByPlaceholderText, getByTestId } = render(
      <ExerciseLibraryView
        onStartQuickRoutine={jest.fn()}
        onCreateCustomTimer={jest.fn()}
      />
    );

    const searchInput = getByPlaceholderText("Search exercises, body parts, or instructions...");

    // Search by specific symptom / benefit text (matches McKenzie extensions & pigeon stretch)
    fireEvent.changeText(searchInput, "sciatica");
    expect(getByText("Prone Press-Ups (McKenzie Extension)")).toBeTruthy();

    // Clear search
    const clearBtn = getByTestId("clear-search-btn");
    fireEvent.press(clearBtn);
    expect(getByText("Tibialis Raises")).toBeTruthy();

    // Search with no results
    fireEvent.changeText(searchInput, "xyznonexistentsearchquery123");
    expect(getByText("No Exercises Found")).toBeTruthy();
  });

  it("opens exercise detail sheet when an exercise card is pressed and forwards all library actions", async () => {
    const onQuickRoutine = jest.fn();
    const onCustomTimer = jest.fn();
    const onCustomLiftingWorkout = jest.fn();

    const { getByText } = render(
      <ExerciseLibraryView
        onStartQuickRoutine={onQuickRoutine}
        onCreateCustomTimer={onCustomTimer}
        onCreateCustomLiftingWorkout={onCustomLiftingWorkout}
      />
    );

    const tibialisCard = getByText("Tibialis Raises");
    fireEvent.press(tibialisCard);

    expect(getByText("Start Quick Timer")).toBeTruthy();
    fireEvent.press(getByText("Start Quick Timer"));
    await waitFor(() => {
      expect(onQuickRoutine).toHaveBeenCalled();
    });

    fireEvent.press(tibialisCard);
    fireEvent.press(getByText("Custom Lifting Workout"));
    await waitFor(() => {
      expect(onCustomLiftingWorkout).toHaveBeenCalledWith(
        expect.objectContaining({ id: "tibialis_raises" })
      );
    });
  });

  it("enforces unclipped card shadows and marginHorizontal on cards and search bar without listContent horizontal padding", () => {
    const { getByPlaceholderText, getByTestId } = render(
      <ExerciseLibraryView
        onStartQuickRoutine={jest.fn()}
        onCreateCustomTimer={jest.fn()}
      />
    );

    const card = getByTestId("exercise-card-tibialis_raises");
    const cardStyle = StyleSheet.flatten(card.props.style);
    expect(cardStyle.marginHorizontal).toBe(Spacing.md);
    expect(cardStyle.shadowOpacity ?? cardStyle.elevation).toBeTruthy();

    const searchBar = getByTestId("exercise-search-bar");
    const searchStyle = StyleSheet.flatten(searchBar.props.style);
    expect(searchStyle.marginHorizontal).toBe(Spacing.md);
  });

  it("renders a flat solid-border search input with 16px corners, 48px minHeight, and zero drop shadow while rendering card body part tags with borderless green MetadataPill", () => {
    const { getByTestId, getAllByText } = render(
      <ExerciseLibraryView
        onStartQuickRoutine={jest.fn()}
        onCreateCustomTimer={jest.fn()}
      />
    );

    const searchBar = getByTestId("exercise-search-bar");
    const searchStyle = StyleSheet.flatten(searchBar.props.style);
    expect(searchStyle.borderWidth).toBe(1);
    expect(searchStyle.borderColor).toBe(Colors.borderInput);
    expect(searchStyle.borderRadius).toBe(RADIUS.md);
    expect(searchStyle.borderRadius).toBe(16);
    expect(searchStyle.minHeight).toBe(TOUCH_TARGET.min);
    expect(searchStyle.minHeight).toBe(48);
    expect(searchStyle.shadowColor).toBeUndefined();
    expect(searchStyle.shadowOffset).toBeUndefined();
    expect(searchStyle.shadowOpacity).toBeUndefined();
    expect(searchStyle.shadowRadius).toBeUndefined();
    expect(searchStyle.elevation).toBeUndefined();

    // Exercise card body part tags use borderless green MetadataPill
    const bodyPartPill = getByTestId("exercise-card-body-part-pill-tibialis_raises-ankle_feet");
    const bodyPartPillStyle = StyleSheet.flatten(bodyPartPill.props.style);
    expect(bodyPartPillStyle.borderRadius).toBe(RADIUS.full);
    expect(bodyPartPillStyle.borderWidth).toBe(0);
    expect(bodyPartPillStyle.backgroundColor).toBe(Colors.accentTint);

    const card = getByTestId("exercise-card-tibialis_raises");
    const cardBodyPartTexts = card.findAll(
      (node) => node.props?.children === "Ankle & Feet"
    );
    expect(cardBodyPartTexts.length).toBeGreaterThan(0);
    const chipTextStyle = StyleSheet.flatten(cardBodyPartTexts[0].props.style);
    expect(chipTextStyle.fontSize).toBe(FontSize.xs);
    expect(chipTextStyle.color).toBe(Colors.accentDark);
    expect(getAllByText("Ankle & Feet").length).toBeGreaterThan(0);
  });

  it("provides edge-to-edge filter carousels with 16px contentContainerStyle padding and unclipped natural scrolling seam", () => {
    const { getByTestId } = render(
      <ExerciseLibraryView
        onStartQuickRoutine={jest.fn()}
        onCreateCustomTimer={jest.fn()}
      />
    );

    const categoriesCarousel = getByTestId("categories-carousel");
    const catStyle = StyleSheet.flatten(categoriesCarousel.props.contentContainerStyle);
    expect(catStyle.paddingHorizontal).toBe(Spacing.md);

    const bodyPartsCarousel = getByTestId("body-parts-carousel");
    const bpStyle = StyleSheet.flatten(bodyPartsCarousel.props.contentContainerStyle);
    expect(bpStyle.paddingHorizontal).toBe(Spacing.md);
  });

  it("renders compact bordered SelectableChip filter rows with semantic blue Category, green Body Part Focus, and grey Equipment selected styles and unified white unselected style", () => {
    const { getByTestId, getAllByText, queryByTestId } = render(
      <ExerciseLibraryView
        onStartQuickRoutine={jest.fn()}
        onCreateCustomTimer={jest.fn()}
      />
    );

    const categoriesCarousel = getByTestId("categories-carousel");
    const iconsInCategories = categoriesCarousel.findAll(
      (node) =>
        typeof node.props?.testID === "string" &&
        node.props.testID.startsWith("icon-")
    );
    expect(iconsInCategories).toHaveLength(0);
    expect(queryByTestId("icon-medical")).toBeNull();

    // Category filter: selected = primary blue, unselected = shared white
    const allCatPill = getByTestId("category-filter-pill-all");
    const allCatStyle = StyleSheet.flatten(allCatPill.props.style);
    expect(allCatStyle.borderRadius).toBe(RADIUS.full);
    expect(allCatStyle.borderWidth).toBe(1.5);
    expect(allCatStyle.minHeight).toBe(COMPACT_CONTROL.chipSm.minHeight);
    expect(allCatPill.props.hitSlop).toEqual(COMPACT_CONTROL.chipSm.hitSlop);
    expect(allCatStyle.backgroundColor).toBe(Colors.surface.tintActive);
    expect(allCatStyle.borderColor).toBe(Colors.primary);
    const allCatTextStyle = StyleSheet.flatten(
      getAllByText("All Categories")[0].props.style
    );
    expect(allCatTextStyle.color).toBe(Colors.primary);
    expect(allCatTextStyle.fontSize).toBe(FontSize.xs);
    expect(allCatTextStyle.fontFamily).toBe(FontSize.fontFamily.bold);

    const ptPill = getByTestId("category-filter-pill-corrective");
    const ptPillStyle = StyleSheet.flatten(ptPill.props.style);
    expect(ptPillStyle.backgroundColor).toBe(Colors.surface.card);
    expect(ptPillStyle.borderColor).toBe(Colors.borderInput);
    expect(ptPillStyle.borderWidth).toBe(1.5);
    expect(ptPillStyle.borderRadius).toBe(RADIUS.full);
    const ptPillTextStyle = StyleSheet.flatten(
      getAllByText("Physical Therapy")[0].props.style
    );
    expect(ptPillTextStyle.color).toBe(Colors.textScale.primary);
    expect(ptPillTextStyle.fontWeight).toBe("700");

    // Body Part Focus filter: selected = accent green, unselected = shared white
    const allBpPill = getByTestId("body-part-filter-pill-all");
    const allBpStyle = StyleSheet.flatten(allBpPill.props.style);
    expect(allBpStyle.borderRadius).toBe(RADIUS.full);
    expect(allBpStyle.borderWidth).toBe(1.5);
    expect(allBpStyle.minHeight).toBe(COMPACT_CONTROL.chipSm.minHeight);
    expect(allBpStyle.backgroundColor).toBe(Colors.accentTint);
    expect(allBpStyle.borderColor).toBe(Colors.accentDark);
    const allBpTextStyle = StyleSheet.flatten(
      getAllByText("All Body Parts")[0].props.style
    );
    expect(allBpTextStyle.color).toBe(Colors.accentDark);

    const ankleBpPill = getByTestId("body-part-filter-pill-ankle_feet");
    const ankleBpStyle = StyleSheet.flatten(ankleBpPill.props.style);
    expect(ankleBpStyle.backgroundColor).toBe(Colors.surface.card);
    expect(ankleBpStyle.borderColor).toBe(Colors.borderInput);
    expect(ankleBpStyle.borderRadius).toBe(RADIUS.full);

    // Equipment filter: selected = neutral grey, unselected = shared white
    const allEqPill = getByTestId("equipment-filter-pill-all");
    const allEqStyle = StyleSheet.flatten(allEqPill.props.style);
    expect(allEqStyle.borderRadius).toBe(RADIUS.full);
    expect(allEqStyle.borderWidth).toBe(1.5);
    expect(allEqStyle.minHeight).toBe(COMPACT_CONTROL.chipSm.minHeight);
    expect(allEqStyle.backgroundColor).toBe(Colors.neutralAction.surface);
    expect(allEqStyle.borderColor).toBe(Colors.neutralAction.text);
    const allEqTextStyle = StyleSheet.flatten(
      getAllByText("All Equipment")[0].props.style
    );
    expect(allEqTextStyle.color).toBe(Colors.neutralAction.text);

    const barbellEqPill = getByTestId("equipment-filter-pill-barbell");
    const barbellEqStyle = StyleSheet.flatten(barbellEqPill.props.style);
    expect(barbellEqStyle.backgroundColor).toBe(Colors.surface.card);
    expect(barbellEqStyle.borderColor).toBe(Colors.borderInput);
    expect(barbellEqStyle.borderRadius).toBe(RADIUS.full);

    // Unselected style is identical across all three filter rows
    expect(ptPillStyle.backgroundColor).toBe(ankleBpStyle.backgroundColor);
    expect(ankleBpStyle.backgroundColor).toBe(barbellEqStyle.backgroundColor);
    expect(ptPillStyle.borderColor).toBe(ankleBpStyle.borderColor);
    expect(ankleBpStyle.borderColor).toBe(barbellEqStyle.borderColor);
  });

  it("styles exercise card Category (blue), Body Part Focus (green), and Difficulty (grey) with borderless MetadataPills while omitting Equipment from cards", () => {
    const { getByTestId } = render(
      <ExerciseLibraryView
        onStartQuickRoutine={jest.fn()}
        onCreateCustomTimer={jest.fn()}
      />
    );

    // Physical Therapy exercise card Category pill -> borderless blue (primary)
    const ptBadge = getByTestId("exercise-card-category-badge-tibialis_raises");
    const ptBadgeStyle = StyleSheet.flatten(ptBadge.props.style);
    expect(ptBadgeStyle.borderRadius).toBe(RADIUS.full);
    expect(ptBadgeStyle.borderWidth).toBe(0);
    expect(ptBadgeStyle.backgroundColor).toBe(Colors.surface.tintActive);

    const ptBadgeIcons = ptBadge.findAll(
      (node) =>
        typeof node.props?.testID === "string" &&
        node.props.testID.startsWith("icon-")
    );
    expect(ptBadgeIcons).toHaveLength(0);

    const ptBadgeText = getByTestId("exercise-card-category-badge-text-tibialis_raises");
    const ptBadgeTextStyle = StyleSheet.flatten(ptBadgeText.props.style);
    expect(ptBadgeTextStyle.color).toBe(Colors.primary);
    expect(ptBadgeTextStyle.fontSize).toBe(FontSize.xs);
    expect(ptBadgeTextStyle.fontFamily).toBe(FontSize.fontFamily.bold);

    // Difficulty pill -> borderless neutral grey
    const ptDifficulty = getByTestId("exercise-card-difficulty-badge-tibialis_raises");
    const ptDifficultyStyle = StyleSheet.flatten(ptDifficulty.props.style);
    expect(ptDifficultyStyle.borderRadius).toBe(RADIUS.full);
    expect(ptDifficultyStyle.borderWidth).toBe(0);
    expect(ptDifficultyStyle.backgroundColor).toBe(Colors.neutralAction.surface);
    const ptDifficultyText = getByTestId("exercise-card-difficulty-badge-text-tibialis_raises");
    const ptDifficultyTextStyle = StyleSheet.flatten(ptDifficultyText.props.style);
    expect(ptDifficultyTextStyle.color).toBe(Colors.neutralAction.text);

    // Filter to Cardio and verify a Cardio card uses the exact same blue Category MetadataPill
    fireEvent.press(getByTestId("category-filter-pill-cardio"));
    const list = getByTestId("exercise-list");
    const firstCardioExercise = list.props.data[0];
    expect(firstCardioExercise.category).toBe("cardio");

    const cardioBadge = getByTestId(`exercise-card-category-badge-${firstCardioExercise.id}`);
    const cardioBadgeStyle = StyleSheet.flatten(cardioBadge.props.style);
    expect(cardioBadgeStyle.borderRadius).toBe(RADIUS.full);
    expect(cardioBadgeStyle.borderWidth).toBe(0);
    expect(cardioBadgeStyle.backgroundColor).toBe(Colors.surface.tintActive);

    const cardioBadgeText = getByTestId(
      `exercise-card-category-badge-text-${firstCardioExercise.id}`
    );
    const cardioBadgeTextStyle = StyleSheet.flatten(cardioBadgeText.props.style);
    expect(cardioBadgeTextStyle.color).toBe(Colors.primary);

    // Reset category and filter by Barbell equipment -> verify Equipment pills remain omitted from Exercise Cards
    fireEvent.press(getByTestId("category-filter-pill-all"));
    fireEvent.press(getByTestId("equipment-filter-pill-barbell"));
    const benchCard = getByTestId("exercise-card-barbell_bench_press");
    const equipmentPillsInCard = benchCard.findAll(
      (node) => node.props?.children === "Barbell"
    );
    expect(equipmentPillsInCard).toHaveLength(0);
  });

  it("renders text-only Body Part Focus filter pills with no icons", () => {
    const { getByTestId, queryByTestId } = render(
      <ExerciseLibraryView
        onStartQuickRoutine={jest.fn()}
        onCreateCustomTimer={jest.fn()}
      />
    );

    const bodyPartsCarousel = getByTestId("body-parts-carousel");
    const iconsInBodyParts = bodyPartsCarousel.findAll(
      (node) =>
        typeof node.props?.testID === "string" &&
        node.props.testID.startsWith("icon-")
    );
    expect(iconsInBodyParts).toHaveLength(0);
    expect(queryByTestId("icon-footsteps-outline")).toBeNull();
    expect(queryByTestId("icon-body-outline")).toBeNull();
  });

  it("renders + Add button on cards and Add to Timer in detail modal when onSelect is provided (picker mode)", async () => {
    const onSelect = jest.fn();
    const { getByTestId, getByText } = render(
      <ExerciseLibraryView onSelect={onSelect} />
    );

    // Card should have inline + Add button with >= 44px effective touch target
    const quickAddBtn = getByTestId("btn-quick-add-tibialis_raises");
    expect(quickAddBtn).toBeTruthy();
    const quickAddStyle = StyleSheet.flatten(quickAddBtn.props.style);
    expect(quickAddStyle.minHeight).toBeGreaterThanOrEqual(COMPACT_CONTROL.chipSm.minHeight);
    expect(
      (quickAddStyle.minHeight ?? 0) +
        (quickAddBtn.props.hitSlop?.top ?? 0) +
        (quickAddBtn.props.hitSlop?.bottom ?? 0)
    ).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);

    // Press quick add button triggers onSelect immediately
    fireEvent.press(quickAddBtn);
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ id: "tibialis_raises" })
    );

    // Tap card itself opens detail modal with Add to Timer button
    const card = getByTestId("exercise-card-tibialis_raises");
    fireEvent.press(card);

    const addToTimerBtn = getByTestId("exercise-detail-add-to-timer-btn");
    expect(addToTimerBtn).toBeTruthy();
    expect(getByText("Add to Timer")).toBeTruthy();

    fireEvent.press(addToTimerBtn);
    expect(onSelect).toHaveBeenCalledTimes(2);
  });

  it("omits + Add button on cards and shows routine buttons in detail modal when onSelect is omitted (standalone mode)", () => {
    const { queryByTestId, getByTestId, getByText, queryByText } = render(
      <ExerciseLibraryView
        onStartQuickRoutine={jest.fn()}
        onCreateCustomTimer={jest.fn()}
      />
    );

    // Card should NOT have + Add button
    expect(queryByTestId("btn-quick-add-tibialis_raises")).toBeNull();

    // Tap card opens detail modal with Start Quick Timer, Custom Timer & Custom Lifting Workout
    const card = getByTestId("exercise-card-tibialis_raises");
    fireEvent.press(card);

    expect(getByText("Start Quick Timer")).toBeTruthy();
    expect(getByText("Custom Timer")).toBeTruthy();
    expect(getByText("Custom Lifting Workout")).toBeTruthy();
    expect(queryByText("Add to Timer")).toBeNull();
  });

  it("renders in-sheet header with title and back button, without redundant subtitle, and with transparent container", () => {
    const onBack = jest.fn();
    const { getByTestId, getByText, queryByText } = render(
      <ExerciseLibraryView onBack={onBack} onSelect={jest.fn()} />
    );

    expect(getByTestId("exercise-picker-back-btn")).toBeTruthy();
    expect(getByText("Exercise Library")).toBeTruthy();
    // Redundant totals subtitle "%{count} bodyweight exercises" should NOT exist
    expect(queryByText(/bodyweight exercises/i)).toBeNull();

    fireEvent.press(getByTestId("exercise-picker-back-btn"));
    expect(onBack).toHaveBeenCalled();
  });

  it("renders borderless in-sheet header with 16px padding, 16px gap to search bar, Poppins-Bold title, and no back button hitSlop", () => {
    const { getByTestId, getByText } = render(
      <ExerciseLibraryView onBack={jest.fn()} onSelect={jest.fn()} />
    );

    const header = getByTestId("exercise-library-sheet-header");
    const headerStyle = StyleSheet.flatten(header.props.style);
    expect(headerStyle.borderBottomWidth).toBeUndefined();
    expect(headerStyle.borderBottomColor).toBeUndefined();
    expect(headerStyle.paddingTop).toBe(16);
    expect(headerStyle.paddingHorizontal).toBe(16);
    expect(headerStyle.paddingBottom ?? 0).toBe(0);
    expect(headerStyle.marginBottom).toBe(16);

    const searchBar = getByTestId("exercise-search-bar");
    const searchStyle = StyleSheet.flatten(searchBar.props.style);
    expect(searchStyle.marginTop).toBe(0);

    const title = getByText("Exercise Library");
    const titleStyle = StyleSheet.flatten(title.props.style);
    expect(titleStyle.fontFamily).toBe("Poppins-Bold");

    const backBtn = getByTestId("exercise-picker-back-btn");
    expect(backBtn.props.hitSlop).toBeUndefined();
  });

  it("preserves tab-mode search bar top margin and opens standalone ExerciseDetailModal on card press", () => {
    const { getByTestId, queryAllByTestId } = render(
      <ExerciseLibraryView
        onStartQuickRoutine={jest.fn()}
        onCreateCustomTimer={jest.fn()}
      />
    );

    const searchBar = getByTestId("exercise-search-bar");
    const searchStyle = StyleSheet.flatten(searchBar.props.style);
    expect(searchStyle.marginTop).toBe(Spacing.xs);

    expect(queryAllByTestId("bottom-sheet-modal")).toHaveLength(0);

    fireEvent.press(getByTestId("exercise-card-tibialis_raises"));
    expect(queryAllByTestId("bottom-sheet-modal")).toHaveLength(1);
    expect(getByTestId("exercise-detail-header")).toBeTruthy();
  });

  it("applies 16px top margin, 0px bottom margin, and Spacing.sm bottom padding to the results count header with 0 top padding on the list", () => {
    const { getByTestId } = render(
      <ExerciseLibraryView
        onStartQuickRoutine={jest.fn()}
        onCreateCustomTimer={jest.fn()}
      />
    );

    const resultsHeader = getByTestId("exercise-results-header");
    const headerStyle = StyleSheet.flatten(resultsHeader.props.style);
    expect(headerStyle.marginTop).toBe(Spacing.md);
    expect(headerStyle.marginBottom).toBe(0);
    expect(headerStyle.paddingBottom).toBe(Spacing.sm);

    const list = getByTestId("exercise-list");
    const listContentStyle = StyleSheet.flatten(list.props.contentContainerStyle);
    expect(listContentStyle.paddingTop).toBe(0);
  });

  it("renders a dynamic non-interactive 12px top scroll shadow only while the exercise list is scrolled", () => {
    const { getByTestId, queryByTestId } = render(
      <ExerciseLibraryView
        onStartQuickRoutine={jest.fn()}
        onCreateCustomTimer={jest.fn()}
      />
    );

    const list = getByTestId("exercise-list");
    expect(list.props.scrollEventThrottle).toBe(16);
    expect(queryByTestId("exercise-list-scroll-shadow")).toBeNull();

    // Scroll down past top -> shadow appears
    fireEvent.scroll(list, {
      nativeEvent: {
        contentOffset: { x: 0, y: 24 },
        contentSize: { width: 375, height: 1200 },
        layoutMeasurement: { width: 375, height: 600 },
      },
    });

    const shadow = getByTestId("exercise-list-scroll-shadow");
    expect(shadow.props.pointerEvents).toBe("none");
    expect(shadow.props.colors).toEqual([
      "rgba(0, 0, 0, 0.15)",
      "rgba(0, 0, 0, 0.05)",
      "transparent",
    ]);
    const shadowStyle = StyleSheet.flatten(shadow.props.style);
    expect(shadowStyle).toEqual(
      expect.objectContaining({
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        height: 12,
        zIndex: 9,
      })
    );

    // Scroll back to top -> shadow disappears
    fireEvent.scroll(list, {
      nativeEvent: {
        contentOffset: { x: 0, y: 0 },
        contentSize: { width: 375, height: 1200 },
        layoutMeasurement: { width: 375, height: 600 },
      },
    });

    expect(queryByTestId("exercise-list-scroll-shadow")).toBeNull();
  });

  it("resets scroll position to top without animation and hides scroll shadow when category, body part, or search changes", () => {
    const scrollToOffsetSpy = jest
      .spyOn(FlatList.prototype, "scrollToOffset")
      .mockImplementation(() => {});

    try {
      const { getByTestId, queryByTestId, getAllByText, getByText, getByPlaceholderText } = render(
        <ExerciseLibraryView
          onStartQuickRoutine={jest.fn()}
          onCreateCustomTimer={jest.fn()}
        />
      );

      const list = getByTestId("exercise-list");
      const scrollDown = () => {
        fireEvent.scroll(list, {
          nativeEvent: {
            contentOffset: { x: 0, y: 120 },
            contentSize: { width: 375, height: 1200 },
            layoutMeasurement: { width: 375, height: 600 },
          },
        });
        expect(getByTestId("exercise-list-scroll-shadow")).toBeTruthy();
      };

      const expectScrollResetAfter = (action: () => void) => {
        scrollDown();
        scrollToOffsetSpy.mockClear();
        action();
        expect(queryByTestId("exercise-list-scroll-shadow")).toBeNull();
        expect(scrollToOffsetSpy).toHaveBeenCalledWith({ offset: 0, animated: false });
      };

      const searchInput = getByPlaceholderText("Search exercises, body parts, or instructions...");

      // 1. Changing category resets scroll and hides shadow
      expectScrollResetAfter(() => fireEvent.press(getAllByText("Cardio")[0]));

      // 2. Changing Body Part Focus resets scroll and hides shadow
      expectScrollResetAfter(() => fireEvent.press(getAllByText("Ankle & Feet")[0]));

      // 3. Resetting Body Part Focus to All Body Parts resets scroll and hides shadow
      expectScrollResetAfter(() => fireEvent.press(getByText("All Body Parts")));

      // 4. Typing a search query resets scroll and hides shadow
      expectScrollResetAfter(() => fireEvent.changeText(searchInput, "sciatica"));

      // 5. Clearing the search query resets scroll and hides shadow
      expectScrollResetAfter(() => fireEvent.press(getByTestId("clear-search-btn")));
    } finally {
      scrollToOffsetSpy.mockRestore();
    }
  });

  it("emits exercise_filtered and exercise_viewed telemetry events", () => {
    const originalDev = (global as any).__DEV__;
    (global as any).__DEV__ = false;
    jest.clearAllMocks();

    try {
      const { getAllByText, getByTestId } = render(
        <ExerciseLibraryView
          onStartQuickRoutine={jest.fn()}
          onCreateCustomTimer={jest.fn()}
        />
      );

      fireEvent.press(getAllByText("Physical Therapy")[0]);
      expect(firebaseLogEvent).toHaveBeenCalledWith(
        expect.anything(),
        "exercise_filtered",
        { filter_type: "category", value: "corrective" }
      );

      fireEvent.press(getAllByText("Ankle & Feet")[0]);
      expect(firebaseLogEvent).toHaveBeenCalledWith(
        expect.anything(),
        "exercise_filtered",
        { filter_type: "body_part", value: "ankle_feet" }
      );

      fireEvent.press(getByTestId("exercise-card-tibialis_raises"));
      expect(firebaseLogEvent).toHaveBeenCalledWith(
        expect.anything(),
        "exercise_viewed",
        expect.objectContaining({
          exercise_id: "tibialis_raises",
          category: "corrective",
          has_video: expect.any(Boolean),
        })
      );
    } finally {
      (global as any).__DEV__ = originalDev;
    }
  });

  it("renders text-only equipment filter carousel with edge-to-edge 16px padding and composes equipment filtering with category, body part, and search", () => {
    const { getByTestId, getByText, getAllByText, queryByText, getByPlaceholderText } = render(
      <ExerciseLibraryView
        onStartQuickRoutine={jest.fn()}
        onCreateCustomTimer={jest.fn()}
      />
    );

    const equipmentCarousel = getByTestId("equipment-carousel");
    const eqStyle = StyleSheet.flatten(equipmentCarousel.props.contentContainerStyle);
    expect(eqStyle.paddingHorizontal).toBe(Spacing.md);

    const iconsInEquipment = equipmentCarousel.findAll(
      (node) =>
        typeof node.props?.testID === "string" &&
        node.props.testID.startsWith("icon-")
    );
    expect(iconsInEquipment).toHaveLength(0);

    expect(getByText("All Equipment")).toBeTruthy();
    expect(getByTestId("equipment-filter-pill-barbell")).toBeTruthy();

    // Filter by Barbell -> shows Barbell Bench Press, hides bodyweight Tibialis Raises
    fireEvent.press(getByTestId("equipment-filter-pill-barbell"));
    expect(getByText("Barbell Bench Press")).toBeTruthy();
    expect(getByText("Barbell Back Squat")).toBeTruthy();
    expect(queryByText("Tibialis Raises")).toBeNull();

    // Compose with Lower Body category -> keeps Barbell Back Squat, hides Barbell Bench Press
    fireEvent.press(getByTestId("category-filter-pill-lower"));
    expect(getByText("Barbell Back Squat")).toBeTruthy();
    expect(queryByText("Barbell Bench Press")).toBeNull();

    // Compose with Body Part Focus (Hips & Glutes) -> keeps Barbell Back Squat
    fireEvent.press(getAllByText("Hips & Glutes")[0]);
    expect(getByText("Barbell Back Squat")).toBeTruthy();

    // Reset all filters and verify Bodyweight includes legacy bodyweight/corrective exercises
    fireEvent.press(getByTestId("category-filter-pill-all"));
    fireEvent.press(getByText("All Body Parts"));
    fireEvent.press(getByTestId("equipment-filter-pill-bodyweight"));
    expect(getByText("Tibialis Raises")).toBeTruthy();
    expect(queryByText("Barbell Bench Press")).toBeNull();

    // Reset equipment filter -> restores strength and bodyweight exercises
    fireEvent.press(getByTestId("equipment-filter-pill-all"));
    expect(getByText("Tibialis Raises")).toBeTruthy();

    // Text search matches equipment name
    const searchInput = getByPlaceholderText("Search exercises, body parts, or instructions...");
    fireEvent.changeText(searchInput, "kettlebell");
    expect(getByText("Kettlebell Swing")).toBeTruthy();
    expect(queryByText("Tibialis Raises")).toBeNull();
  });

  it("resets scroll position and emits equipment telemetry when equipment filter changes, and displays equipment chips in detail view", () => {
    const originalDev = (global as any).__DEV__;
    (global as any).__DEV__ = false;
    jest.clearAllMocks();

    const scrollToOffsetSpy = jest
      .spyOn(FlatList.prototype, "scrollToOffset")
      .mockImplementation(() => {});

    try {
      const { getByTestId, queryByTestId, getByText } = render(
        <ExerciseLibraryView
          onStartQuickRoutine={jest.fn()}
          onCreateCustomTimer={jest.fn()}
        />
      );

      const list = getByTestId("exercise-list");
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 120 },
          contentSize: { width: 375, height: 1200 },
          layoutMeasurement: { width: 375, height: 600 },
        },
      });
      expect(getByTestId("exercise-list-scroll-shadow")).toBeTruthy();

      scrollToOffsetSpy.mockClear();
      fireEvent.press(getByTestId("equipment-filter-pill-barbell"));
      expect(queryByTestId("exercise-list-scroll-shadow")).toBeNull();
      expect(scrollToOffsetSpy).toHaveBeenCalledWith({ offset: 0, animated: false });
      expect(firebaseLogEvent).toHaveBeenCalledWith(
        expect.anything(),
        "exercise_filtered",
        { filter_type: "equipment", value: "barbell" }
      );

      // Open detail view for Barbell Bench Press and verify Equipment section
      fireEvent.press(getByTestId("exercise-card-barbell_bench_press"));
      expect(getByTestId("exercise-detail-equipment-section")).toBeTruthy();
      expect(getByText("Equipment")).toBeTruthy();
    } finally {
      scrollToOffsetSpy.mockRestore();
      (global as any).__DEV__ = originalDev;
    }
  });

  it("vertically centers the shared EmptyState within the remaining list viewport when no exercises match", () => {
    const { getByTestId, getByPlaceholderText, getByText } = render(
      <ExerciseLibraryView
        onStartQuickRoutine={jest.fn()}
        onCreateCustomTimer={jest.fn()}
      />
    );

    const list = getByTestId("exercise-list");
    const listContentStyle = StyleSheet.flatten(list.props.contentContainerStyle);
    expect(listContentStyle.flexGrow).toBe(1);

    fireEvent.changeText(
      getByPlaceholderText("Search exercises, body parts, or instructions..."),
      "xyznonexistentsearchquery999"
    );

    const emptyState = getByTestId("exercise-library-empty-state");
    const emptyStyle = StyleSheet.flatten(emptyState.props.style);
    expect(emptyStyle.flex).toBe(1);
    expect(emptyStyle.justifyContent).toBe("center");
    expect(emptyStyle.alignItems).toBe("center");

    const icon = getByTestId("icon-search-outline");
    expect(icon.props.size).toBe(64);
    expect(icon.props.color).toBe(Colors.textScale.muted);

    const titleStyle = StyleSheet.flatten(getByText("No Exercises Found").props.style);
    expect(titleStyle.fontSize).toBe(FontSize.lg);
    expect(titleStyle.fontFamily).toBe(FontSize.fontFamily.bold);
    expect(titleStyle.color).toBe(Colors.textScale.heading);
  });

  it("exposes accessible filter pills, sheet header, clear search button, and exercise cards", () => {
    const { getByRole, getByTestId, getByPlaceholderText } = render(
      <ExerciseLibraryView
        onBack={jest.fn()}
        onClose={jest.fn()}
        onSelect={jest.fn()}
      />
    );

    expect(getByRole("header")).toBeTruthy();
    expect(getByTestId("exercise-picker-back-btn").props.accessibilityRole).toBe(
      "button"
    );
    expect(getByTestId("exercise-picker-close-btn").props.accessibilityRole).toBe(
      "button"
    );

    const allCategoryPill = getByTestId("category-filter-pill-all");
    expect(allCategoryPill.props.accessibilityRole).toBe("button");
    expect(allCategoryPill.props.accessibilityState).toEqual(
      expect.objectContaining({ selected: true })
    );

    const allEquipmentPill = getByTestId("equipment-filter-pill-all");
    expect(allEquipmentPill.props.accessibilityRole).toBe("button");
    expect(allEquipmentPill.props.accessibilityState).toEqual(
      expect.objectContaining({ selected: true })
    );

    fireEvent.changeText(
      getByPlaceholderText("Search exercises..."),
      "bench"
    );
    const clearBtn = getByTestId("clear-search-btn");
    expect(clearBtn.props.accessibilityRole).toBe("button");
    expect(clearBtn.props.accessibilityLabel).toBe("Clear search");

    const card = getByTestId("exercise-card-barbell_bench_press");
    expect(card.props.accessibilityRole).toBe("button");
    expect(getByTestId("btn-quick-add-barbell_bench_press").props.accessibilityRole).toBe(
      "button"
    );
  });

  it("uses standard TextInput (zero BottomSheetTextInput) for search in both bottom sheet mode and standalone tab mode with vertical centering", () => {
    const sheetWithClose = render(
      <ExerciseLibraryView onClose={jest.fn()} onSelect={jest.fn()} />
    );
    expect(sheetWithClose.UNSAFE_queryAllByType(BottomSheetTextInput)).toHaveLength(0);
    const closeInputs = sheetWithClose.UNSAFE_queryAllByType(TextInput);
    expect(closeInputs).toHaveLength(1);
    const closeStyle = StyleSheet.flatten(closeInputs[0].props.style);
    expect(closeStyle.includeFontPadding).toBe(false);
    expect(closeStyle.textAlignVertical).toBe("center");

    const sheetWithBack = render(
      <ExerciseLibraryView onBack={jest.fn()} onSelect={jest.fn()} />
    );
    expect(sheetWithBack.UNSAFE_queryAllByType(BottomSheetTextInput)).toHaveLength(0);
    const backInputs = sheetWithBack.UNSAFE_queryAllByType(TextInput);
    expect(backInputs).toHaveLength(1);
    const backStyle = StyleSheet.flatten(backInputs[0].props.style);
    expect(backStyle.includeFontPadding).toBe(false);
    expect(backStyle.textAlignVertical).toBe("center");

    const standalone = render(
      <ExerciseLibraryView
        onStartQuickRoutine={jest.fn()}
        onCreateCustomTimer={jest.fn()}
      />
    );
    expect(standalone.UNSAFE_queryAllByType(BottomSheetTextInput)).toHaveLength(0);
    const standaloneInputs = standalone.UNSAFE_queryAllByType(TextInput);
    expect(standaloneInputs).toHaveLength(1);
    const standaloneStyle = StyleSheet.flatten(standaloneInputs[0].props.style);
    expect(standaloneStyle.includeFontPadding).toBe(false);
    expect(standaloneStyle.textAlignVertical).toBe("center");
  });
});
