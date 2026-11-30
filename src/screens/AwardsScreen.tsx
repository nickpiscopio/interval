import React, { useEffect, useState } from "react";
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Modal,
  Share,
  Pressable,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { RootStackScreenProps } from "../types";
import { Badge, UserStats } from "../model/Badge";
import { getAllBadgesWithStatus, getUserStats, recordShare } from "../services/badgeService";
import { logEvent } from "../services/analyticsService";
import { getLocalizedBadge } from "../constants/badges";
import { t, getLocale } from "../i18n";
import Spacing, { RADIUS, TOUCH_TARGET, SHADOWS } from "../constants/Spacing";
import FontSize from "../constants/FontSize";
import Colors from "../constants/Colors";
import BadgeMedal from "../components/BadgeMedal";

const MAX_MODAL_WIDTH = 340;

export default function AwardsScreen({ navigation }: RootStackScreenProps<"Awards">) {
  const insets = useSafeAreaInsets();
  const [badges, setBadges] = useState<Badge[]>([]);
  const [stats, setStats] = useState<UserStats | null>(null);
  const [selectedBadge, setSelectedBadge] = useState<Badge | null>(null);
  const [isScrolled, setIsScrolled] = useState(false);
  const [headerHeight, setHeaderHeight] = useState(0);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    const [allBadges, userStats] = await Promise.all([
      getAllBadgesWithStatus(),
      getUserStats(),
    ]);
    setBadges(allBadges.map(getLocalizedBadge));
    setStats(userStats);
  }

  function handleSelectBadge(badge: Badge) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedBadge(badge);
  }

  async function handleShareBadge(badge: Badge) {
    try {
      const appStoreLink = "https://apps.apple.com/app/interval-hiit-timer/id12345678";
      const playStoreLink = "https://play.google.com/store/apps/details?id=com.plyonest.interval";
      
      const streakText = stats && stats.currentStreak > 0 ? ` (🔥 ${stats.currentStreak}-Day Streak!)` : "";
      const message = t("completion.shareBadgeMessage", {
        name: badge.name,
        streakText,
        description: badge.description,
        appStoreLink,
        playStoreLink,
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
        const { newlyUnlocked, stats: updatedStats } = await recordShare(result.activityType);
        setStats(updatedStats);
        await loadData();
        if (newlyUnlocked.length > 0) {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          setSelectedBadge(getLocalizedBadge(newlyUnlocked[0]));
        }
      }
    } catch (error) {
      console.warn("Error sharing badge:", error);
    }
  }

  async function handleShareApp() {
    try {
      const appStoreLink = "https://apps.apple.com/app/interval-hiit-timer/id12345678";
      const playStoreLink = "https://play.google.com/store/apps/details?id=com.plyonest.interval";
      const message = t("awards.shareAppMessage", {
        appStoreLink,
        playStoreLink,
      });

      const result = await Share.share({
        message,
        title: t("awards.shareAppTitle"),
      });

      if (result.action === Share.sharedAction) {
        const { newlyUnlocked, stats: updatedStats } = await recordShare(result.activityType);
        setStats(updatedStats);
        await loadData();
        if (newlyUnlocked.length > 0) {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          setSelectedBadge(getLocalizedBadge(newlyUnlocked[0]));
        }
      }
    } catch (e) {
      console.warn("Failed to share app:", e);
    }
  }

  function formatDuration(totalSec: number): string {
    const hours = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    if (hours > 0) {
      return `${hours}h ${mins}m`;
    }
    return `${mins}m`;
  }

  function formatUnlockDate(timestamp: number): string {
    const locale = getLocale() || "en-US";
    return new Date(timestamp).toLocaleDateString(locale, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }

  const unlockedBadges = badges
    .filter((b) => Boolean(b.unlockedAt))
    .sort((a, b) => (b.unlockedAt || 0) - (a.unlockedAt || 0));
  const lockedBadges = badges.filter((b) => !b.unlockedAt);
  const unlockedCount = unlockedBadges.length;

  function renderBadgeCard(badge: Badge) {
    const isUnlocked = Boolean(badge.unlockedAt);
    return (
      <TouchableOpacity
        key={badge.id}
        style={[styles.badgeCard, !isUnlocked && styles.badgeCardLocked]}
        activeOpacity={0.85}
        onPress={() => handleSelectBadge(badge)}
      >
        <View style={styles.badgeMedalWrap}>
          <BadgeMedal badge={badge} size={60} locked={!isUnlocked} />
        </View>

        <Text style={[styles.badgeName, !isUnlocked && styles.badgeNameLocked]} numberOfLines={2}>
          {badge.name}
        </Text>

        {isUnlocked && badge.unlockedAt && (
          <View style={styles.unlockedTag}>
            <Ionicons name="checkmark-circle" size={14} color={Colors.accentDark} />
            <Text style={styles.unlockedTagText}>{formatUnlockDate(badge.unlockedAt)}</Text>
          </View>
        )}
      </TouchableOpacity>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />

      {/* Header Bar */}
      <View
        style={[styles.header, { paddingTop: Math.max(insets.top, 16) + Spacing.xs }]}
        onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)}
      >
        <TouchableOpacity
          testID="header-back-button"
          accessibilityLabel={t("common.back", { defaultValue: "Back" })}
          onPress={() => navigation.goBack()}
          activeOpacity={0.6}
          style={styles.backButton}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="arrow-back" size={24} color={Colors.textScale.primary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t("awards.title")}</Text>
        <View style={styles.headerRightPlaceholder} />
      </View>

      {isScrolled && (
        <LinearGradient
          colors={["rgba(0, 0, 0, 0.15)", "rgba(0, 0, 0, 0.05)", "transparent"]}
          style={[styles.headerShadowGradient, { top: headerHeight }]}
          pointerEvents="none"
        />
      )}

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        onScroll={(e) => setIsScrolled(e.nativeEvent.contentOffset.y > 0)}
        scrollEventThrottle={16}
      >
        {/* User Stats Overview Banner */}
        <LinearGradient
          testID="awards-stats-card"
          colors={["#1F2937", "#111827"]}
          style={styles.statsCard}
        >
          <View style={styles.streakHero}>
            <View style={styles.streakIconWrap}>
              <Text style={styles.streakEmoji}>🔥</Text>
            </View>
            <View>
              <Text style={styles.streakCount}>
                {stats?.currentStreak || 0} {t("common.days")}
              </Text>
              <Text style={styles.streakLabel}>{t("awards.currentStreak")}</Text>
            </View>
          </View>

          <View style={styles.statDivider} />

          <View style={styles.statMetricsRow}>
            <View style={styles.statMetric}>
              <Text style={styles.statMetricValue}>{unlockedCount}/{badges.length}</Text>
              <Text style={styles.statMetricLabel}>{t("awards.badgesLabel")}</Text>
            </View>
            <View style={styles.statMetric}>
              <Text style={styles.statMetricValue}>{stats?.totalWorkouts || 0}</Text>
              <Text style={styles.statMetricLabel}>{t("awards.totalWorkouts")}</Text>
            </View>
            <View style={styles.statMetric}>
              <Text style={styles.statMetricValue}>{formatDuration(stats?.totalSeconds || 0)}</Text>
              <Text style={styles.statMetricLabel}>{t("awards.totalTime")}</Text>
            </View>
            <View style={styles.statMetric}>
              <Text style={styles.statMetricValue}>{stats?.totalShares || 0}</Text>
              <Text style={styles.statMetricLabel}>{t("common.share")}</Text>
            </View>
          </View>
        </LinearGradient>

        {/* Invite Friends & Viral Rewards Banner */}
        <Pressable
          testID="awards-invite-banner"
          style={({ pressed }) => [
            styles.inviteBanner,
            { backgroundColor: pressed ? Colors.primaryDark : Colors.primary },
          ]}
          onPress={handleShareApp}
        >
          <View style={styles.inviteBannerIconWrap}>
            <Ionicons name="gift" size={22} color={Colors.white} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.inviteBannerTitle}>{t("awards.inviteBannerTitle")} 🚀</Text>
            <Text style={styles.inviteBannerSubtitle}>
              {t("awards.inviteBannerSubtitle")}
            </Text>
          </View>
          <Ionicons name="share-social" size={18} color={Colors.white} />
        </Pressable>

        {/* Badges Collection Grid */}
        <View style={styles.gridSection}>
          {unlockedBadges.length > 0 && (
            <View testID="unlocked-badges-section" style={styles.badgeSubsection}>
              <Text style={styles.sectionTitle}>{t("awards.unlockedSection")}</Text>
              <View style={styles.badgeGrid}>
                {unlockedBadges.map(renderBadgeCard)}
              </View>
            </View>
          )}

          {lockedBadges.length > 0 && (
            <View testID="locked-badges-section" style={styles.badgeSubsection}>
              <Text style={styles.sectionTitle}>{t("awards.lockedSection")}</Text>
              <View style={styles.badgeGrid}>
                {lockedBadges.map(renderBadgeCard)}
              </View>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Badge Detail & Share Modal */}
      {selectedBadge && (
        <Modal
          visible={Boolean(selectedBadge)}
          transparent
          animationType="fade"
          statusBarTranslucent={true}
          navigationBarTranslucent={true}
          onRequestClose={() => setSelectedBadge(null)}
        >
          <Pressable
            testID="modal-overlay"
            style={[
              styles.modalOverlay,
              {
                paddingTop: insets.top + Spacing.lg,
                paddingBottom: insets.bottom + Spacing.lg,
                paddingLeft: insets.left + Spacing.lg,
                paddingRight: insets.right + Spacing.lg,
              },
            ]}
            onPress={() => setSelectedBadge(null)}
          >
            <Pressable
              testID="awards-modal-content"
              style={styles.modalContent}
              onPress={(e) => e.stopPropagation()}
            >
              <TouchableOpacity
                testID="awards-modal-close-btn"
                accessibilityRole="button"
                accessibilityLabel={t("common.close")}
                style={styles.modalCloseBtn}
                onPress={() => setSelectedBadge(null)}
              >
                <Ionicons name="close" size={24} color={Colors.textScale.secondary} />
              </TouchableOpacity>

              <View testID="awards-modal-medal-wrap" style={styles.modalMedalWrap}>
                <BadgeMedal
                  badge={selectedBadge}
                  size={96}
                  locked={!selectedBadge.unlockedAt}
                  testID={`modal-badge-medal-${selectedBadge.id}`}
                />
              </View>

              <Text style={styles.modalBadgeName}>{selectedBadge.name}</Text>
              <Text style={styles.modalBadgeTagline}>{selectedBadge.tagline}</Text>
              <Text
                testID="awards-modal-badge-desc"
                style={[
                  styles.modalBadgeDesc,
                  !selectedBadge.unlockedAt && styles.modalBadgeDescLocked,
                ]}
              >
                {selectedBadge.description}
              </Text>

              {selectedBadge.unlockedAt && (
                <Pressable
                  testID="awards-modal-share-btn"
                  style={({ pressed }) => [
                    styles.modalShareBtn,
                    { backgroundColor: pressed ? Colors.primaryDark : Colors.primary },
                  ]}
                  onPress={() => handleShareBadge(selectedBadge)}
                >
                  <Ionicons name="share-social" size={20} color={Colors.white} />
                  <Text style={styles.modalShareText}>{t("awards.shareBadge")}</Text>
                </Pressable>
              )}
            </Pressable>
          </Pressable>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.surface.screen,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: Spacing.sm,
    paddingHorizontal: Spacing.md,
    backgroundColor: Colors.surface.screen,
  },
  headerShadowGradient: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 12,
    zIndex: 9,
  },
  backButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    justifyContent: "center",
    alignItems: "center",
    marginLeft: -10,
  },
  headerTitle: {
    fontSize: FontSize.lg,
    lineHeight: FontSize.lineHeight.lg,
    fontFamily: "Poppins-Bold",
    color: Colors.textScale.primary,
  },
  headerRightPlaceholder: {
    width: TOUCH_TARGET.icon,
  },
  scrollContent: {
    padding: Spacing.md,
    paddingBottom: Spacing["2xl"],
  },
  statsCard: {
    borderRadius: RADIUS.md,
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 4,
  },
  streakHero: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  streakIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "rgba(255, 255, 255, 0.12)",
    justifyContent: "center",
    alignItems: "center",
  },
  streakEmoji: {
    fontSize: 28,
  },
  streakCount: {
    fontSize: FontSize["2xl"],
    lineHeight: FontSize.lineHeight["2xl"],
    fontFamily: "Poppins-Bold",
    color: "#FFFFFF",
  },
  streakLabel: {
    fontSize: FontSize.xs,
    lineHeight: FontSize.lineHeight.xs,
    fontFamily: "Poppins-Regular",
    color: "#9CA3AF",
  },
  statDivider: {
    height: 1,
    backgroundColor: "rgba(255, 255, 255, 0.12)",
    marginVertical: Spacing.xs,
    marginBottom: Spacing.md,
  },
  statMetricsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  statMetric: {
    alignItems: "center",
  },
  statMetricValue: {
    fontSize: FontSize.md,
    lineHeight: FontSize.lineHeight.md,
    fontFamily: "Poppins-Bold",
    color: "#F3F4F6",
  },
  statMetricLabel: {
    fontSize: 11,
    fontFamily: "Poppins-Regular",
    color: "#9CA3AF",
    marginTop: 2,
  },
  inviteBanner: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    gap: Spacing.sm,
    backgroundColor: Colors.primary,
    borderRadius: RADIUS.md,
    overflow: "hidden",
    marginBottom: Spacing.lg,
    ...SHADOWS.fab,
  },
  inviteBannerIconWrap: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    borderRadius: RADIUS.full,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    justifyContent: "center",
    alignItems: "center",
  },
  inviteBannerTitle: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.lineHeight.sm,
    fontFamily: "Poppins-Bold",
    color: Colors.white,
  },
  inviteBannerSubtitle: {
    fontSize: 11,
    fontFamily: "Poppins-Regular",
    color: "rgba(255, 255, 255, 0.85)",
    marginTop: 2,
  },
  gridSection: {
    marginTop: Spacing.xs,
  },
  badgeSubsection: {
    marginBottom: Spacing.lg,
  },
  sectionTitle: {
    fontSize: FontSize.md,
    lineHeight: FontSize.lineHeight.md,
    fontFamily: "Poppins-Bold",
    color: Colors.textScale.primary,
    marginBottom: Spacing.sm,
  },
  badgeGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
    justifyContent: "space-between",
  },
  badgeCard: {
    width: "48%",
    backgroundColor: Colors.surface.card,
    borderRadius: RADIUS.md,
    padding: Spacing.md,
    alignItems: "center",
    marginBottom: Spacing.xs,
    ...SHADOWS.card,
  },
  badgeCardLocked: {
    backgroundColor: Colors.surface.screen,
    opacity: 0.85,
  },
  badgeMedalWrap: {
    marginBottom: Spacing.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeName: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.lineHeight.sm,
    fontFamily: "Poppins-Bold",
    color: Colors.textScale.primary,
    textAlign: "center",
    marginBottom: Spacing.xs / 2,
    minHeight: 36,
  },
  badgeNameLocked: {
    color: Colors.textScale.secondary,
  },
  unlockedTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "#ECFDF5",
    paddingHorizontal: Spacing.xs,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
  },
  unlockedTagText: {
    fontSize: 10,
    fontFamily: "Poppins-Bold",
    color: "#059669",
  },
  lockedHintText: {
    fontSize: 10,
    fontFamily: "Poppins-Medium",
    color: Colors.textScale.muted,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: Colors.surface.overlay,
    justifyContent: "center",
    alignItems: "center",
  },
  modalContent: {
    width: "100%",
    maxWidth: MAX_MODAL_WIDTH,
    backgroundColor: Colors.surface.card,
    borderRadius: RADIUS.md,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    alignItems: "center",
    position: "relative",
    ...SHADOWS.modal,
  },
  modalCloseBtn: {
    position: "absolute",
    top: Spacing.sm,
    right: Spacing.sm,
    width: TOUCH_TARGET.min,
    height: TOUCH_TARGET.min,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 10,
  },
  modalMedalWrap: {
    marginBottom: Spacing.md,
    alignItems: "center",
    justifyContent: "center",
  },
  modalBadgeName: {
    fontSize: FontSize.lg,
    lineHeight: FontSize.lineHeight.lg,
    fontFamily: "Poppins-Bold",
    color: Colors.textScale.primary,
    textAlign: "center",
    marginBottom: Spacing.xs,
  },
  modalBadgeTagline: {
    fontSize: FontSize.xs,
    lineHeight: FontSize.lineHeight.xs,
    fontFamily: "Poppins-Bold",
    color: Colors.primary,
    textAlign: "center",
    marginBottom: Spacing.sm,
  },
  modalBadgeDesc: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.lineHeight.sm,
    fontFamily: "Poppins-Regular",
    color: Colors.textScale.secondary,
    textAlign: "center",
    marginBottom: Spacing.md,
  },
  modalBadgeDescLocked: {
    marginBottom: 0,
  },
  modalStatsRow: {
    flexDirection: "row",
    backgroundColor: Colors.surface.screen,
    borderRadius: RADIUS.sm,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    width: "100%",
    justifyContent: "space-around",
    marginBottom: Spacing.lg,
  },
  modalStatItem: {
    alignItems: "center",
  },
  modalStatLabel: {
    fontSize: 10,
    fontFamily: "Poppins-Medium",
    color: Colors.textScale.secondary,
  },
  modalStatValue: {
    fontSize: FontSize.xs,
    fontFamily: "Poppins-Bold",
    color: Colors.textScale.primary,
    marginTop: 2,
  },
  modalShareBtn: {
    width: "100%",
    borderRadius: RADIUS.md,
    backgroundColor: Colors.primary,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    minHeight: TOUCH_TARGET.min,
    ...SHADOWS.card,
  },
  modalShareText: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.lineHeight.sm,
    fontFamily: "Poppins-Bold",
    color: Colors.white,
  },
});
