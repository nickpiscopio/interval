import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  ReactNode,
} from "react";
import {
  Animated,
  StyleSheet,
  View,
  Text,
  Modal,
  Pressable,
  TouchableOpacity,
  Share,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Badge } from "../model/Badge";
import { getLocalizedBadge } from "../constants/badges";
import { getUserStats, recordShare } from "../services/badgeService";
import { logEvent } from "../services/analyticsService";
import { buildBadgeShareMessage } from "../utils/timerSharing";
import {
  isWorkoutSessionActive as getSessionActive,
  setWorkoutSessionActive as setSessionActiveBus,
  subscribeWorkoutSessionActive,
  subscribeBadgeUnlocks,
  flushDeferredBadgeUnlocks,
} from "../services/achievementAlertBus";
import BadgeMedal from "../components/BadgeMedal";
import { MODAL_BUTTON_BORDER_WIDTH } from "../components/CustomAlertModal";
import { PrimaryButton } from "../components/PrimaryButton";
import { t } from "../i18n";
import Colors from "../constants/Colors";
import Spacing, { RADIUS, TOUCH_TARGET, SHADOWS } from "../constants/Spacing";
import FontSize, { VERTICAL_CENTER_TEXT_STYLE } from "../constants/FontSize";
import {
  useAnimatedAlertModal,
  useRetainedModalData,
} from "../hooks/useAnimatedAlertModal";

const MAX_MODAL_WIDTH = 340;

interface AchievementAlertContextValue {
  isWorkoutSessionActive: boolean;
  setWorkoutSessionActive: (active: boolean) => void;
  showBadges: (badges: Badge[]) => void;
  flushDeferredBadges: () => void;
  dismissCurrentBadge: () => void;
}

const AchievementAlertContext = createContext<AchievementAlertContextValue | undefined>(
  undefined
);

export function AchievementAlertProvider({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const [badgeQueue, setBadgeQueue] = useState<Badge[]>([]);
  const [sessionActive, setSessionActiveState] = useState<boolean>(() =>
    getSessionActive()
  );

  const enqueueBadges = useCallback((badges: Badge[]) => {
    if (!badges || badges.length === 0) return;
    const localized = badges.map(getLocalizedBadge);
    setBadgeQueue((prev) => {
      const existingIds = new Set(prev.map((b) => b.id));
      const additions = localized.filter((b) => !existingIds.has(b.id));
      if (additions.length === 0) {
        return prev;
      }
      return [...prev, ...additions];
    });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }, []);

  useEffect(() => {
    setSessionActiveState(getSessionActive());
    const unsubUnlocks = subscribeBadgeUnlocks(enqueueBadges);
    const unsubSession = subscribeWorkoutSessionActive(setSessionActiveState);
    return () => {
      unsubUnlocks();
      unsubSession();
    };
  }, [enqueueBadges]);

  const setWorkoutSessionActive = useCallback((active: boolean) => {
    setSessionActiveBus(active);
  }, []);

  const dismissCurrentBadge = useCallback(() => {
    setBadgeQueue((prev) => prev.slice(1));
  }, []);

  const flushDeferredBadges = useCallback(() => {
    flushDeferredBadgeUnlocks();
  }, []);

  const activeBadge = badgeQueue.length > 0 ? badgeQueue[0] : null;
  const remainingCount = Math.max(0, badgeQueue.length - 1);
  const isModalVisible = Boolean(activeBadge);
  const { shouldRender, backdropAnimatedStyle, cardAnimatedStyle } =
    useAnimatedAlertModal(isModalVisible);
  const displayedBadge = useRetainedModalData(activeBadge, shouldRender);

  async function handleShareBadge(badge: Badge) {
    try {
      const stats = await getUserStats();
      const message = buildBadgeShareMessage({
        name: badge.name,
        description: badge.description,
        currentStreak: stats.currentStreak,
      });

      const result = await Share.share({
        message,
        title: badge.name,
      });

      if (result.action === Share.sharedAction) {
        void logEvent("badge_shared", {
          badge_id: badge.id,
          category: badge.category,
        });
        await recordShare(result.activityType);
      }
    } catch (error) {
      console.warn("Error sharing badge:", error);
    }
  }

  return (
    <AchievementAlertContext.Provider
      value={{
        isWorkoutSessionActive: sessionActive,
        setWorkoutSessionActive,
        showBadges: enqueueBadges,
        flushDeferredBadges,
        dismissCurrentBadge,
      }}
    >
      {children}

      {shouldRender && displayedBadge && (
        <Modal
          visible={shouldRender}
          transparent
          animationType="none"
          statusBarTranslucent={true}
          navigationBarTranslucent={true}
          onRequestClose={() => {
            if (!isModalVisible) return;
            dismissCurrentBadge();
          }}
        >
          <View
            style={styles.modalRoot}
            pointerEvents={isModalVisible ? "auto" : "none"}
          >
            <Animated.View
              style={[StyleSheet.absoluteFill, backdropAnimatedStyle]}
            >
              <Pressable
                testID="instant-achievement-overlay"
                style={[StyleSheet.absoluteFill, styles.modalOverlay]}
                onPress={dismissCurrentBadge}
              />
            </Animated.View>

            <View
              pointerEvents="box-none"
              style={[
                styles.modalCardContainer,
                {
                  paddingTop: insets.top + Spacing.lg,
                  paddingBottom: insets.bottom + Spacing.lg,
                  paddingLeft: insets.left + Spacing.lg,
                  paddingRight: insets.right + Spacing.lg,
                },
              ]}
            >
              <Animated.View
                testID="instant-achievement-modal-content"
                style={[styles.modalContent, cardAnimatedStyle]}
              >
                <TouchableOpacity
                  testID="instant-achievement-close-btn"
                  accessibilityRole="button"
                  accessibilityLabel={t("common.close")}
                  style={styles.modalCloseBtn}
                  onPress={dismissCurrentBadge}
                >
                  <Ionicons name="close" size={24} color={Colors.textScale.secondary} />
                </TouchableOpacity>

                <Text style={styles.modalBannerText}>{t("awards.instantUnlockBanner")}</Text>

                <View style={styles.modalMedalWrap}>
                  <BadgeMedal
                    badge={displayedBadge}
                    size={96}
                    locked={false}
                    testID={`instant-achievement-medal-${displayedBadge.id}`}
                  />
                </View>

                <Text accessibilityRole="header" style={styles.modalBadgeName}>
                  {displayedBadge.name}
                </Text>
                <Text style={styles.modalBadgeTagline}>{displayedBadge.tagline}</Text>
                <Text style={styles.modalBadgeDesc}>{displayedBadge.description}</Text>

                <View style={styles.modalActions}>
                  <PrimaryButton
                    testID="instant-achievement-share-btn"
                    title={t("awards.shareBadge")}
                    accessibilityLabel={t("awards.shareBadge")}
                    icon={
                      <Ionicons
                        name="share-social-outline"
                        size={18}
                        color={Colors.white}
                      />
                    }
                    onPress={() => handleShareBadge(displayedBadge)}
                  />

                  <Pressable
                    testID="instant-achievement-dismiss-btn"
                    accessibilityRole="button"
                    accessibilityLabel={
                      remainingCount > 0
                        ? t("awards.instantUnlockNext", { remaining: remainingCount })
                        : t("common.done")
                    }
                    style={({ pressed }) => [
                      styles.modalDismissBtn,
                      {
                        backgroundColor: pressed
                          ? Colors.borderDefault
                          : Colors.neutralAction.surface,
                      },
                    ]}
                    onPress={dismissCurrentBadge}
                  >
                    <Text style={styles.modalDismissBtnText}>
                      {remainingCount > 0
                        ? t("awards.instantUnlockNext", { remaining: remainingCount })
                        : t("common.done")}
                    </Text>
                  </Pressable>
                </View>
              </Animated.View>
            </View>
          </View>
        </Modal>
      )}
    </AchievementAlertContext.Provider>
  );
}

export function useAchievementAlert(): AchievementAlertContextValue {
  const context = useContext(AchievementAlertContext);
  if (!context) {
    throw new Error("useAchievementAlert must be used within an AchievementAlertProvider");
  }
  return context;
}

/**
 * Activates the global workout session guard while mounted so mid-session badge unlocks
 * are deferred until workout completion instead of interrupting an active session.
 * Safe to use even when rendered in isolation without AchievementAlertProvider.
 */
export function useWorkoutSessionGuard(active = true): void {
  useEffect(() => {
    if (!active) {
      return;
    }
    setSessionActiveBus(true);
    return () => {
      setSessionActiveBus(false);
    };
  }, [active]);
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
  },
  modalOverlay: {
    backgroundColor: Colors.surface.overlay,
  },
  modalCardContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  modalContent: {
    width: "100%",
    maxWidth: MAX_MODAL_WIDTH,
    backgroundColor: Colors.surface.card,
    borderRadius: RADIUS.md,
    padding: Spacing.lg,
    alignItems: "center",
    ...SHADOWS.modal,
  },
  modalCloseBtn: {
    position: "absolute",
    top: Spacing.sm,
    right: Spacing.sm,
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 1,
  },
  modalBannerText: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.primary,
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginBottom: Spacing.sm,
  },
  modalMedalWrap: {
    marginBottom: Spacing.md,
    alignItems: "center",
    justifyContent: "center",
  },
  modalBadgeName: {
    fontSize: FontSize.xl,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
    textAlign: "center",
    marginBottom: Spacing.xs,
  },
  modalBadgeTagline: {
    fontSize: FontSize.sm,
    fontFamily: FontSize.fontFamily.medium,
    color: Colors.primary,
    textAlign: "center",
    marginBottom: Spacing.sm,
  },
  modalBadgeDesc: {
    fontSize: FontSize.sm,
    fontFamily: FontSize.fontFamily.regular,
    color: Colors.textScale.secondary,
    textAlign: "center",
    lineHeight: FontSize.lineHeight.md,
    marginBottom: Spacing.lg,
  },
  modalActions: {
    width: "100%",
    gap: Spacing.sm,
  },
  modalDismissBtn: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: TOUCH_TARGET.cta,
    borderRadius: RADIUS.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderWidth: MODAL_BUTTON_BORDER_WIDTH,
    borderColor: Colors.neutralAction.border,
  },
  modalDismissBtnText: {
    fontSize: FontSize.button.title,
    lineHeight: FontSize.lineHeight.sm,
    fontFamily: FontSize.fontFamily.bold,
    fontWeight: "700",
    color: Colors.neutralAction.text,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
});
