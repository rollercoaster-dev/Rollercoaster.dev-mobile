import React, { useEffect, useState } from "react";
import {
  View,
  Pressable,
  FlatList,
  ScrollView,
  useWindowDimensions,
} from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { useTranslation } from "react-i18next";
import { BadgeRenderer } from "../../badges/BadgeRenderer";
import type { BadgeDesign } from "../../badges/types";
import { BadgeWallCell } from "../../components/BadgeWallCell/BadgeWallCell";
import { Button } from "../../components/Button";
import { Text } from "../../components/Text";
import {
  CELL_SIZE,
  CELL_WIDTH,
} from "../../components/BadgeWallCell/BadgeWallCell.styles";
import { useAnimationPref } from "../../hooks/useAnimationPref";
import { useTypeScale } from "../../hooks/useTypeScale";
import { formatDate } from "../../utils/format";
import { palette } from "../../themes/palette";
import {
  styles,
  GALLERY_GAP,
  GALLERY_H_PADDING,
  SPOTLIGHT_NARROW_WIDTH,
  SPOTLIGHT_ART_COMPACT,
  LIST_ART_SIZE,
} from "./BadgesWall.styles";

/**
 * How the populated collection is presented (#689).
 * - `wall`: the fixed dark "wall of proof" — spotlight + dense labeled grid.
 * - `list`: a calmer, theme-aware labeled list (one badge per row, no glow, no
 *   spotlight card) for the reduced-complexity themes. See {@link wallLayoutFor}.
 */
export type BadgesWallLayout = "wall" | "list";

/**
 * Clean Signal (lowInfo) and Loud & Clear (lowVision) get the labeled list:
 * the dense dark gallery is the opposite of "reduced visual complexity", and a
 * one-per-row list gives low-vision users big names instead of a 2-line
 * caption. Every other theme keeps the intentional dark wall (#404 D5/D13).
 */
export function wallLayoutFor(variant: string): BadgesWallLayout {
  return variant === "lowInfo" || variant === "lowVision" ? "list" : "wall";
}

/** Already-resolved most-recently-earned badge for the spotlight card (D7). */
export interface BadgesWallSpotlight {
  id: string;
  design: BadgeDesign | null;
  goalTitle: string;
  /** Resolved ISO date string (container applies `completedAt ?? createdAt`). */
  earnedAt: string | null;
}

/** Already-resolved badge for one dense gallery cell (D7). */
export interface BadgesWallGalleryItem {
  id: string;
  design: BadgeDesign | null;
  title: string;
}

export interface BadgesWallProps {
  /** Total earned-badge count shown in the header tally. */
  count: number;
  /** Most-recently-earned badge, or null (0 badges / no spotlight). */
  spotlight: BadgesWallSpotlight | null;
  /**
   * Every earned badge *except* the spotlight (the container passes
   * `rows.slice(1)`), rendered one cell each — no cap (D9).
   */
  gallery: BadgesWallGalleryItem[];
  onOpenBadge: (id: string) => void;
  /** Empty-state CTA target — container wires this to the Goals tab (D12). */
  onSeeGoals: () => void;
  /**
   * Extra bottom clearance for the gallery, threaded in by the container so the
   * last row clears the floating FocusPillTabBar (`useTabScreenContentInset`).
   * Layout only — omit it and the gallery keeps its own fixed bottom padding.
   */
  contentInset?: { paddingBottom: number };
  /** Populated presentation; defaults to the dark `wall` (#689). */
  layout?: BadgesWallLayout;
}

/** Ghost-badge motif for the empty state — a dashed outline coin with the
 *  Badges-tab lightning glyph, mirroring GoalsCockpit's bespoke TargetIcon (D8).
 *  The colored halo breathes only when the caller's `glowStyle` animates. */
function GhostBadge({
  glowStyle,
}: {
  glowStyle: ReturnType<typeof useAnimatedStyle>;
}) {
  return (
    <View style={styles.ghostWrap}>
      <Animated.View
        style={[styles.ghostGlow, glowStyle]}
        pointerEvents="none"
      />
      <View style={styles.ghostBadge}>
        <Svg width={46} height={46} viewBox="0 0 24 24">
          <Path
            d="M13 2 L4 14 L11 14 L9 22 L20 9 L13 9 Z"
            fill={palette.gray500}
          />
        </Svg>
      </View>
    </View>
  );
}

/** Spotlight badge art — the badge's own shape via BadgeRenderer, or a neutral
 *  rounded-square initial tile when the design isn't set (mirrors BadgeWallCell,
 *  but without its Pressable so it doesn't nest inside the spotlight's). `size`
 *  shrinks on narrow surfaces so the title keeps room (see SpotlightArt caller). */
function SpotlightArt({
  design,
  title,
  size,
}: {
  design: BadgeDesign | null;
  title: string;
  size: number;
}) {
  if (design) return <BadgeRenderer design={design} size={size} />;
  return (
    <View style={[styles.spotlightArtFallback, { width: size, height: size }]}>
      <Text variant="headline" style={styles.spotlightArtFallbackText}>
        {(title.charAt(0) || "?").toUpperCase()}
      </Text>
    </View>
  );
}

/**
 * BadgesWall — the pure, prop-driven "wall of proof" view for the Badges tab
 * (#404). A fixed dark full-bleed surface with a count header, a most-recent
 * badge spotlight, and a dense uncapped gallery of {@link BadgeWallCell}s; the
 * redesigned empty state replaces all of that when `count === 0`.
 *
 * No queries, navigation, or DB row types — the container (#405) resolves data
 * (parsed `design`, resolved `earnedAt`) and wires `onOpenBadge` / `onSeeGoals`.
 */
export function BadgesWall({
  count,
  spotlight,
  gallery,
  onOpenBadge,
  onSeeGoals,
  contentInset,
  layout = "wall",
}: BadgesWallProps) {
  const { t, i18n } = useTranslation(["badges"]);
  const { animationPref } = useAnimationPref();
  const { isLargeType } = useTypeScale();
  // Lay the grid out against the surface's OWN width (measured via onLayout),
  // not the window — so the columns fit inside whatever container the wall sits
  // in (full-bleed screen, a Storybook preview frame, a tablet split view) and
  // nothing spills past the right edge. `windowWidth` is the pre-layout seed.
  const { width: windowWidth } = useWindowDimensions();
  const [surfaceWidth, setSurfaceWidth] = useState(0);
  const width = surfaceWidth || windowWidth;

  // Decorative celebration glow — loops only under the "full" animation pref;
  // "reduced"/"none" leave it static (opacity 0 → no halo, nothing pulses).
  // Gated identically for the spotlight and the empty-state ghost badge (D10).
  // `glowOn` mirrors the pref as a shared value so the worklet below reacts on
  // the UI thread when the pref flips at runtime — reading the JS `animationPref`
  // directly would risk a stale closure leaving the halo stuck at 0.35 opacity.
  const glow = useSharedValue(0);
  const glowOn = useSharedValue(animationPref === "full");
  useEffect(() => {
    glowOn.value = animationPref === "full";
    if (animationPref === "full") {
      glow.value = withRepeat(withTiming(1, { duration: 1700 }), -1, true);
    } else {
      glow.value = 0;
    }
  }, [animationPref, glow, glowOn]);
  const glowStyle = useAnimatedStyle(() => ({
    opacity: glowOn.value ? 0.35 + glow.value * 0.65 : 0,
  }));

  if (count === 0) {
    return (
      <ScrollView
        style={styles.surface}
        contentContainerStyle={[styles.empty, contentInset]}
        testID="badges-wall-empty-scroll"
      >
        <GhostBadge glowStyle={glowStyle} />
        <Text
          variant="headline"
          style={styles.emptyTitle}
          accessibilityRole="header"
        >
          {t("badges:wall.empty.title")}
        </Text>
        <Text variant="body" style={styles.emptyBody}>
          {t("badges:wall.empty.body")}
        </Text>
        <View style={styles.emptyAction}>
          <Button
            label={t("badges:wall.empty.action")}
            onPress={onSeeGoals}
            surface="celebration"
            size="lg"
            testID="badges-wall-see-goals"
          />
        </View>
      </ScrollView>
    );
  }

  if (layout === "list") {
    // Spotlight first (newest), then the rest — same order as the wall, but as
    // plain rows: the theme's own surface and ink, no glow, no dark panel.
    const rows: BadgesWallGalleryItem[] = spotlight
      ? [
          {
            id: spotlight.id,
            title: spotlight.goalTitle,
            design: spotlight.design,
          },
          ...gallery,
        ]
      : gallery;
    return (
      <FlatList
        style={styles.listSurface}
        data={rows}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.listContent, contentInset]}
        testID="badges-wall-list"
        ListHeaderComponent={
          <View style={styles.listHeader}>
            <Text
              variant="screenTitle"
              style={styles.listHeaderCount}
              testID="badges-wall-count"
            >
              {t("badges:wall.count", { count })}
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          // eslint-disable-next-line local/no-shared-component-reimplementation -- tappable content row (a badge), not a Button lookalike
          <Pressable
            onPress={() => onOpenBadge(item.id)}
            accessible
            accessibilityRole="button"
            accessibilityLabel={item.title}
            testID={`badge-list-row-${item.id}`}
            style={styles.listRow}
          >
            <SpotlightArt
              design={item.design}
              title={item.title}
              size={LIST_ART_SIZE}
            />
            <Text variant="title" style={styles.listRowTitle}>
              {item.title}
            </Text>
          </Pressable>
        )}
      />
    );
  }

  // Below SPOTLIGHT_NARROW_WIDTH the spotlight row can't hold 60pt art + a
  // trailing arrow AND a readable title, so it switches to a compact layout
  // (smaller art, tighter gaps, no arrow) that hands the reclaimed width to the
  // title. `width` is the surface's own measured width (window seed pre-layout),
  // so this reacts to embedded/split containers, not just the device size.
  // Large type starves the title the same way a narrow surface does, so it
  // takes the compact layout too, and the title wraps in full (#752).
  const isNarrow = isLargeType || (width > 0 && width < SPOTLIGHT_NARROW_WIDTH);
  const spotlightArtSize = isNarrow ? SPOTLIGHT_ART_COMPACT : CELL_SIZE;

  // Pack as many fixed-width labeled cells as fit across the measured surface width;
  // floor of 3 so a narrow/zero-width (test) viewport still lays out a grid.
  // `galleryRow` centers each row, so the leftover space (cells rarely divide
  // the width evenly) splits symmetrically instead of trailing off the right.
  const numColumns = Math.max(
    3,
    Math.floor(
      (width - GALLERY_H_PADDING * 2 + GALLERY_GAP) /
        (CELL_WIDTH + GALLERY_GAP),
    ),
  );

  // The App Shell prototype's `☰` sort control was deliberately not built:
  // #405 hardcodes newest-first (`badgesWithGoalsQuery` orders by
  // `badge.createdAt desc`), so there is nothing to toggle between yet.
  const listHeader = (
    <View>
      <View style={styles.header}>
        <Text
          variant="screenTitle"
          style={styles.headerCount}
          testID="badges-wall-count"
        >
          {t("badges:wall.count", { count })}
        </Text>
        <Text variant="metadata" chrome style={styles.headerOverline}>
          {t("badges:wall.allVerifiable")}
        </Text>
      </View>
      {spotlight ? (
        // eslint-disable-next-line local/no-shared-component-reimplementation -- tappable content card (the spotlight), not a Button lookalike
        <Pressable
          onPress={() => onOpenBadge(spotlight.id)}
          accessible
          accessibilityRole="button"
          accessibilityLabel={spotlight.goalTitle}
          testID="badges-wall-spotlight"
          style={[
            styles.spotlightPressable,
            isNarrow && styles.spotlightPressableCompact,
          ]}
        >
          <Animated.View
            style={[styles.glowOverlay, glowStyle]}
            pointerEvents="none"
          />
          <View
            style={[
              styles.spotlightCard,
              isNarrow && styles.spotlightCardCompact,
            ]}
          >
            <SpotlightArt
              design={spotlight.design}
              title={spotlight.goalTitle}
              size={spotlightArtSize}
            />
            <View style={styles.spotlightBody}>
              <Text variant="metadata" chrome style={styles.spotlightOverline}>
                {t("badges:wall.justEarned")}
              </Text>
              <Text
                variant="title"
                style={styles.spotlightTitle}
                numberOfLines={isLargeType ? undefined : 2}
              >
                {spotlight.goalTitle}
              </Text>
              {spotlight.earnedAt ? (
                <Text variant="metadata" style={styles.spotlightDate}>
                  {formatDate(spotlight.earnedAt, i18n.language)}
                </Text>
              ) : null}
            </View>
            {/* Decorative "open" arrow — the whole card is already a button, so
                it's dropped on narrow surfaces to give the title its width. */}
            {isNarrow ? null : (
              <Text variant="title" chrome style={styles.spotlightArrow}>
                →
              </Text>
            )}
          </View>
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <View
      style={styles.surface}
      onLayout={(e) => setSurfaceWidth(e.nativeEvent.layout.width)}
    >
      <FlatList
        // Remount when the column count changes (rotation/resize): FlatList
        // throws if numColumns changes without a new key.
        key={`badges-wall-cols-${numColumns}`}
        data={gallery}
        keyExtractor={(item) => item.id}
        numColumns={numColumns}
        columnWrapperStyle={styles.galleryRow}
        contentContainerStyle={[styles.galleryContent, contentInset]}
        ListHeaderComponent={listHeader}
        renderItem={({ item }) => (
          <BadgeWallCell
            badge={{ title: item.title, design: item.design }}
            onPress={() => onOpenBadge(item.id)}
            testID={`badge-wall-cell-${item.id}`}
          />
        )}
      />
    </View>
  );
}
