import React, { useState, useMemo, useRef, useEffect } from "react";
import {
  StyleSheet,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  FlatList,
  BackHandler,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import * as Haptics from "expo-haptics";
import { ScrollShadow } from "./ScrollShadow";
import { useScrollShadow } from "../hooks/useScrollShadow";
import Colors from "../constants/Colors";
import Spacing, { COMPACT_CONTROL, RADIUS, TOUCH_TARGET, SHADOWS } from "../constants/Spacing";
import FontSize, { VERTICAL_CENTER_TEXT_STYLE } from "../constants/FontSize";
import { Exercise, BodyPart, EquipmentType } from "../model/Exercise";
import {
  EXERCISE_CATALOG,
  BODY_PART_CATALOG,
  EQUIPMENT_CATALOG,
  getLocalizedExercise,
  getLocalizedCategoryName,
  getLocalizedBodyPartName,
  getLocalizedEquipmentName,
  getExerciseEquipment,
} from "../constants/exerciseCatalog";
import { ExerciseDetailModal } from "./ExerciseDetailModal";
import { ExerciseDetailView, ExercisePickerContext } from "./ExerciseDetailView";
import { EmptyState } from "./EmptyState";
import { MetadataPill } from "./MetadataPill";
import { SelectableChip } from "./SelectableChip";
import { recordExerciseSearch, recordExerciseInspection } from "../services/badgeService";
import { logEvent } from "../services/analyticsService";
import { t } from "../i18n";

export interface ExerciseLibraryViewProps {
  onStartQuickRoutine?: (exercise: Exercise) => void;
  onCreateCustomTimer?: (exercise: Exercise) => void;
  onCreateCustomLiftingWorkout?: (exercise: Exercise) => void;
  onSelect?: (exercise: Exercise) => void;
  onBack?: () => void;
  onClose?: () => void;
  bottomPadding?: number;
  pickerContext?: ExercisePickerContext;
}

const CATEGORIES = [
  "all",
  "corrective",
  "cardio",
  "upper",
  "lower",
  "abs",
  "total",
] as const;

export function ExerciseLibraryView({
  onStartQuickRoutine,
  onCreateCustomTimer,
  onCreateCustomLiftingWorkout,
  onSelect,
  onBack,
  onClose,
  bottomPadding = 80,
  pickerContext = "timer",
}: ExerciseLibraryViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedBodyPart, setSelectedBodyPart] = useState<string>("all");
  const [selectedEquipment, setSelectedEquipment] = useState<string>("all");
  const [selectedExercise, setSelectedExercise] = useState<Exercise | null>(null);
  const scrollShadow = useScrollShadow();
  const { reset: resetScrollShadow } = scrollShadow;
  const listRef = useRef<FlatList<Exercise>>(null);
  const isInitialMountRef = useRef(true);
  const isSheetMode = Boolean(onBack || onClose);
  const SearchTextInput = isSheetMode ? BottomSheetTextInput : TextInput;

  useEffect(() => {
    if (!isSheetMode || !selectedExercise) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      setSelectedExercise(null);
      return true;
    });
    return () => subscription.remove();
  }, [isSheetMode, selectedExercise]);

  useEffect(() => {
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
    resetScrollShadow();
  }, [searchQuery, selectedCategory, selectedBodyPart, selectedEquipment, resetScrollShadow]);

  const localizedCatalog = useMemo(() => {
    return EXERCISE_CATALOG.map(getLocalizedExercise);
  }, []);

  const filteredExercises = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return localizedCatalog.filter((exercise) => {
      // 1. Category Filter
      if (selectedCategory !== "all" && exercise.category !== selectedCategory) {
        return false;
      }

      // 2. Body Part Filter
      if (selectedBodyPart !== "all") {
        if (!exercise.bodyParts || !exercise.bodyParts.includes(selectedBodyPart as BodyPart)) {
          return false;
        }
      }

      // 3. Equipment Filter
      const exerciseEquipment = getExerciseEquipment(exercise);
      if (selectedEquipment !== "all") {
        if (!exerciseEquipment.includes(selectedEquipment as EquipmentType)) {
          return false;
        }
      }

      // 4. Deep Text Search Filter
      if (!query) return true;

      const nameMatch = exercise.name.toLowerCase().includes(query);
      const descMatch = (exercise.description || "").toLowerCase().includes(query);
      const muscleMatch = (exercise.targetMuscles || []).some((m) =>
        m.toLowerCase().includes(query)
      );
      const bodyPartMatch = (exercise.bodyParts || []).some((bp) => {
        const bpName = getLocalizedBodyPartName(bp).toLowerCase();
        return bp.toLowerCase().includes(query) || bpName.includes(query);
      });
      const equipmentMatch = exerciseEquipment.some((eq) => {
        const eqName = getLocalizedEquipmentName(eq).toLowerCase();
        return eq.toLowerCase().includes(query) || eqName.includes(query);
      });
      const instructionMatch = exercise.instructions.some((inst) =>
        inst.toLowerCase().includes(query)
      );

      return (
        nameMatch ||
        descMatch ||
        muscleMatch ||
        bodyPartMatch ||
        equipmentMatch ||
        instructionMatch
      );
    });
  }, [localizedCatalog, searchQuery, selectedCategory, selectedBodyPart, selectedEquipment]);

  function handleCardPress(exercise: Exercise) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    recordExerciseInspection(exercise.id, exercise.bodyParts);
    void logEvent("exercise_viewed", {
      exercise_id: exercise.id,
      category: exercise.category,
      has_video: Boolean(exercise.videoUrl),
    });
    if (isSheetMode) {
      resetScrollShadow();
    }
    setSelectedExercise(exercise);
  }

  function handleQuickAdd(exercise: Exercise) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (onSelect) {
      onSelect(exercise);
    }
  }

  function handleSearchChange(text: string) {
    setSearchQuery(text);
    if (text.trim().length >= 2) {
      recordExerciseSearch(selectedBodyPart);
    }
  }

  function handleBodyPartSelect(bpId: string) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedBodyPart(bpId);
    recordExerciseSearch(bpId);
    void logEvent("exercise_filtered", {
      filter_type: "body_part",
      value: bpId,
    });
  }

  function handleEquipmentSelect(eqId: string) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedEquipment(eqId);
    void logEvent("exercise_filtered", {
      filter_type: "equipment",
      value: eqId,
    });
  }

  if (isSheetMode && selectedExercise) {
    return (
      <View style={[styles.container, styles.sheetContainer]}>
        <ExerciseDetailView
          exercise={selectedExercise}
          mode={onSelect ? "picker" : "library"}
          pickerContext={pickerContext}
          inSheetPadding={true}
          onBack={() => setSelectedExercise(null)}
          onSelectExercise={(ex) => {
            setSelectedExercise(null);
            onSelect?.(ex);
          }}
          onStartQuickRoutine={onStartQuickRoutine}
          onCreateCustomTimer={onCreateCustomTimer}
          onCreateCustomLiftingWorkout={onCreateCustomLiftingWorkout}
        />
      </View>
    );
  }

  return (
    <View style={[styles.container, isSheetMode && styles.sheetContainer]}>
      {/* Optional In-Sheet Header with Back & Close */}
      {(onBack || onClose) && (
        <View testID="exercise-library-sheet-header" style={styles.sheetHeader}>
          <View style={styles.sheetHeaderLeft}>
            {onBack && (
              <TouchableOpacity
                testID="exercise-picker-back-btn"
                accessibilityRole="button"
                accessibilityLabel={t("common.back")}
                style={styles.backButton}
                onPress={onBack}
              >
                <Ionicons name="arrow-back" size={24} color={Colors.textScale.primary} />
              </TouchableOpacity>
            )}
            <View style={styles.headerTitleWrap}>
              <Text accessibilityRole="header" style={styles.headerTitle}>
                {t("exercisePicker.title")}
              </Text>
            </View>
          </View>
          {onClose && (
            <TouchableOpacity
              testID="exercise-picker-close-btn"
              accessibilityRole="button"
              accessibilityLabel={t("common.close")}
              style={styles.closeButton}
              onPress={onClose}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            >
              <Ionicons name="close" size={24} color={Colors.textScale.secondary} />
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* Search Bar */}
      <View
        testID="exercise-search-bar"
        style={[styles.searchContainer, isSheetMode && styles.searchContainerSheet]}
      >
        <Ionicons name="search" size={18} color={Colors.textScale.muted} style={styles.searchIcon} />
        <SearchTextInput
          accessibilityLabel={
            onSelect
              ? t("exercisePicker.searchPlaceholder", { defaultValue: "Search exercises..." })
              : t("exercises.searchPlaceholder")
          }
          style={styles.searchInput}
          placeholder={
            onSelect
              ? t("exercisePicker.searchPlaceholder", { defaultValue: "Search exercises..." })
              : t("exercises.searchPlaceholder")
          }
          placeholderTextColor={Colors.textScale.muted}
          value={searchQuery}
          onChangeText={handleSearchChange}
          clearButtonMode="while-editing"
          autoCapitalize="none"
          autoCorrect={false}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity
            testID="clear-search-btn"
            accessibilityRole="button"
            accessibilityLabel={t("accessibility.clearSearch")}
            onPress={() => setSearchQuery("")}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <Ionicons name="close-circle" size={18} color={Colors.textScale.muted} />
          </TouchableOpacity>
        )}
      </View>

      {/* Category Filter Pills */}
      <View testID="categories-filter-wrapper" style={styles.filterPillsWrapper}>
        <ScrollView
          testID="categories-carousel"
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterPillsRow}
        >
          {CATEGORIES.map((cat) => {
            const isSelected = selectedCategory === cat;
            const catLabel =
              cat === "all"
                ? t("exercises.allCategories")
                : getLocalizedCategoryName(cat);
            return (
              <SelectableChip
                key={cat}
                testID={`category-filter-pill-${cat}`}
                label={catLabel}
                selected={isSelected}
                variant="primary"
                size="sm"
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setSelectedCategory(cat);
                  void logEvent("exercise_filtered", {
                    filter_type: "category",
                    value: cat,
                  });
                }}
              />
            );
          })}
        </ScrollView>
      </View>

      {/* Body Part Filter Pills */}
      <View style={styles.bodyPartPillsWrapper}>
        <ScrollView
          testID="body-parts-carousel"
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterPillsRow}
        >
          <SelectableChip
            testID="body-part-filter-pill-all"
            label={t("exercises.allBodyParts")}
            selected={selectedBodyPart === "all"}
            variant="accent"
            size="sm"
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setSelectedBodyPart("all");
              void logEvent("exercise_filtered", {
                filter_type: "body_part",
                value: "all",
              });
            }}
          />

          {BODY_PART_CATALOG.map((bp) => {
            const isSelected = selectedBodyPart === bp.id;
            const bpLabel = getLocalizedBodyPartName(bp.id);
            return (
              <SelectableChip
                key={bp.id}
                testID={`body-part-filter-pill-${bp.id}`}
                label={bpLabel}
                selected={isSelected}
                variant="accent"
                size="sm"
                onPress={() => handleBodyPartSelect(bp.id)}
              />
            );
          })}
        </ScrollView>
      </View>

      {/* Equipment Filter Pills */}
      <View testID="equipment-filter-wrapper" style={styles.equipmentPillsWrapper}>
        <ScrollView
          testID="equipment-carousel"
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterPillsRow}
        >
          <SelectableChip
            testID="equipment-filter-pill-all"
            label={t("exercises.allEquipment")}
            selected={selectedEquipment === "all"}
            variant="neutral"
            size="sm"
            onPress={() => handleEquipmentSelect("all")}
          />

          {EQUIPMENT_CATALOG.map((eq) => {
            const isSelected = selectedEquipment === eq.id;
            const eqLabel = getLocalizedEquipmentName(eq.id);
            return (
              <SelectableChip
                key={eq.id}
                testID={`equipment-filter-pill-${eq.id}`}
                label={eqLabel}
                selected={isSelected}
                variant="neutral"
                size="sm"
                onPress={() => handleEquipmentSelect(eq.id)}
              />
            );
          })}
        </ScrollView>
      </View>

      {/* Results Header Count */}
      <View testID="exercise-results-header" style={styles.resultsHeader}>
        <Text style={styles.resultsCountText}>
          {t("exercises.resultsCount", { count: filteredExercises.length })}
        </Text>
      </View>

      {/* Exercises List */}
      <View style={styles.listWrapper}>
        <ScrollShadow
          edge="top"
          visible={scrollShadow.showTopShadow}
          testID="exercise-list-scroll-shadow"
        />
        <FlatList
          ref={listRef}
          testID="exercise-list"
          data={filteredExercises}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          {...scrollShadow.scrollProps}
          contentContainerStyle={[styles.listContent, { paddingBottom: bottomPadding }]}
        renderItem={({ item }) => {
          return (
            <TouchableOpacity
              testID={`exercise-card-${item.id}`}
              accessibilityRole="button"
              accessibilityLabel={item.name}
              style={styles.exerciseCard}
              activeOpacity={0.7}
              onPress={() => handleCardPress(item)}
            >
              <View style={styles.cardHeaderRow}>
                <View style={styles.cardHeaderInfo}>
                  <Text style={styles.cardTitle}>{item.name}</Text>
                  <View style={styles.cardTagsRow}>
                    <MetadataPill
                      testID={`exercise-card-category-badge-${item.id}`}
                      textTestID={`exercise-card-category-badge-text-${item.id}`}
                      label={getLocalizedCategoryName(item.category)}
                      variant="primary"
                    />
                    <MetadataPill
                      testID={`exercise-card-difficulty-badge-${item.id}`}
                      textTestID={`exercise-card-difficulty-badge-text-${item.id}`}
                      label={item.difficulty.toUpperCase()}
                      variant="neutral"
                    />
                  </View>
                </View>

                {/* Card Actions: Quick Add (in picker mode) + Chevron */}
                <View style={styles.cardActionsRow}>
                  {onSelect && (
                    <TouchableOpacity
                      testID={`btn-quick-add-${item.id}`}
                      accessibilityRole="button"
                      accessibilityLabel={`${t("exercisePicker.addBtn", { defaultValue: "Add" })} ${item.name}`}
                      style={styles.quickAddButton}
                      activeOpacity={0.8}
                      onPress={(e) => {
                        e?.stopPropagation?.();
                        handleQuickAdd(item);
                      }}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Ionicons name="add" size={16} color={Colors.white} />
                      <Text style={styles.quickAddButtonText}>
                        {t("exercisePicker.addBtn", { defaultValue: "Add" })}
                      </Text>
                    </TouchableOpacity>
                  )}
                  <Ionicons name="chevron-forward" size={18} color={Colors.textScale.muted} />
                </View>
              </View>

              {/* Description Snippet */}
              {item.description ? (
                <Text style={styles.cardDescription} numberOfLines={2}>
                  {item.description}
                </Text>
              ) : null}

              {/* Body Part Badges */}
              {item.bodyParts && item.bodyParts.length > 0 && (
                <View style={styles.cardBodyPartsRow}>
                  {item.bodyParts.slice(0, 3).map((bp) => (
                    <MetadataPill
                      key={bp}
                      testID={`exercise-card-body-part-pill-${item.id}-${bp}`}
                      label={getLocalizedBodyPartName(bp)}
                      variant="accent"
                    />
                  ))}
                  {item.bodyParts.length > 3 && (
                    <Text style={styles.cardMoreBodyPartsText}>
                      +{item.bodyParts.length - 3}
                    </Text>
                  )}
                </View>
              )}
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={
          <EmptyState
            testID="exercise-library-empty-state"
            icon="search-outline"
            title={
              onSelect
                ? t("exercisePicker.noExercises", { defaultValue: "No exercises found" })
                : t("exercises.noExercisesFound")
            }
            subtitle={t("exercises.noExercisesSubtitle")}
          />
        }
        />
      </View>

      {/* Exercise Detail Sheet (Tab mode only; sheet mode renders ExerciseDetailView in-place) */}
      {!isSheetMode && (
        <ExerciseDetailModal
          visible={selectedExercise !== null}
          exercise={selectedExercise}
          mode={onSelect ? "picker" : "library"}
          pickerContext={pickerContext}
          onClose={() => setSelectedExercise(null)}
          onSelectExercise={(ex) => {
            if (onSelect) {
              onSelect(ex);
            }
          }}
          onStartQuickRoutine={onStartQuickRoutine}
          onCreateCustomTimer={onCreateCustomTimer}
          onCreateCustomLiftingWorkout={onCreateCustomLiftingWorkout}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.surface.screen,
  },
  sheetContainer: {
    backgroundColor: "transparent",
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
    paddingBottom: 0,
    marginBottom: Spacing.md,
  },
  sheetHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  backButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    backgroundColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: -10,
  },
  headerTitleWrap: {
    marginLeft: Spacing.xs,
    flex: 1,
  },
  headerTitle: {
    fontSize: FontSize.lg,
    fontFamily: "Poppins-Bold",
    color: Colors.textScale.primary,
  },
  closeButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    borderRadius: RADIUS.full,
    backgroundColor: Colors.neutralAction.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surface.card,
    marginHorizontal: Spacing.md,
    marginTop: Spacing.xs,
    marginBottom: Spacing.sm,
    paddingHorizontal: 12,
    minHeight: TOUCH_TARGET.min,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: Colors.borderInput,
  },
  searchContainerSheet: {
    marginTop: 0,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: FontSize.sm,
    color: Colors.textScale.primary,
    paddingVertical: 8,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  filterPillsWrapper: {
    marginBottom: Spacing.sm,
  },
  filterPillsRow: {
    paddingHorizontal: Spacing.md,
    gap: Spacing.sm,
  },
  bodyPartPillsWrapper: {
    marginBottom: Spacing.sm,
  },
  equipmentPillsWrapper: {
    marginBottom: 0,
  },
  resultsHeader: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.sm,
    marginTop: Spacing.md,
    marginBottom: 0,
  },
  resultsCountText: {
    fontSize: FontSize.xs,
    fontWeight: "600",
    color: Colors.textScale.muted,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  listWrapper: {
    flex: 1,
  },
  listContent: {
    flexGrow: 1,
    paddingTop: 0,
    gap: 10,
  },
  exerciseCard: {
    backgroundColor: Colors.surface.card,
    borderRadius: RADIUS.md,
    marginHorizontal: Spacing.md,
    padding: Spacing.md,
    ...SHADOWS.card,
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  cardHeaderInfo: {
    flex: 1,
    marginRight: Spacing.xs,
  },
  cardTitle: {
    fontSize: FontSize.base,
    fontWeight: "700",
    color: Colors.textScale.primary,
    marginBottom: 4,
  },
  cardTagsRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: Spacing.xs,
  },
  cardActionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  quickAddButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    backgroundColor: Colors.primary,
    minHeight: COMPACT_CONTROL.chipSm.minHeight,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: RADIUS.full,
  },
  quickAddButtonText: {
    color: Colors.white,
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.bold,
    fontWeight: "700",
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  cardDescription: {
    fontSize: FontSize.xs,
    color: Colors.textScale.secondary,
    lineHeight: FontSize.lineHeight.xs,
    marginTop: Spacing.sm,
  },
  cardBodyPartsRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: Spacing.xs,
    marginTop: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.borderDefault,
  },
  cardMoreBodyPartsText: {
    fontSize: FontSize.xs,
    fontWeight: "600",
    color: Colors.textScale.muted,
  },
});
