import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  type LayoutChangeEvent,
  Pressable,
  View,
} from "react-native";
import { StyleSheet, useUnistyles } from "react-native-unistyles";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { CommonActions } from "@react-navigation/native";
import { GearSix, Medal, Target } from "phosphor-react-native";
import { useTranslation } from "react-i18next";
import { shadowStyle } from "../styles/shadows";
import { borderWidth } from "../themes/tokens";
import { useAnimationPref } from "../hooks/useAnimationPref";
import { useTypeScale } from "../hooks/useTypeScale";
import { useSheetBackgroundA11yProps } from "../components/AnimatedSheet";
import { Text } from "../components/Text";
import type { RootTabParamList } from "./types";

type RouteName = keyof RootTabParamList;

const ICON_SIZE = 20;
const ICON_WEIGHT = "bold" as const;
const SLIDE_DURATION = 200;
export const PILL_HEIGHT = 64;

/** Distance the pill's outer edge sits above the tab bar slot — the bar
 * uses this as a negative top margin so its top half breaks above the
 * slot. Consumers (`useTabScreenContentInset`, and screens that pad their
 * own footer: FocusModeScreen, BadgeDetailScreen) need the same value to
 * clear the lifted half. */
export const PILL_LIFT = PILL_HEIGHT / 2 + borderWidth.medium;

/** Fixed visual order of the three destinations in the track (#379). */
const DEST_ORDER: RouteName[] = ["GoalsTab", "BadgesTab", "SettingsTab"];

/** Calm variants drop the per-destination colour through-line for a single
 * muted `brandAccent` knob: the bright accents don't mute here and the chip
 * edge dissolves, so the through-line breaks the reduced-noise mandate (D9). */
const CALM_VARIANTS: ReadonlySet<string> = new Set([
  "dyslexia",
  "autismFriendly",
  "lowInfo",
]);

function TabIcon({ name, color }: { name: RouteName; color: string }) {
  if (name === "GoalsTab")
    return <Target color={color} size={ICON_SIZE} weight={ICON_WEIGHT} />;
  if (name === "BadgesTab")
    return <Medal color={color} size={ICON_SIZE} weight={ICON_WEIGHT} />;
  return <GearSix color={color} size={ICON_SIZE} weight={ICON_WEIGHT} />;
}

export function FocusPillTabBar({ state, navigation }: BottomTabBarProps) {
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets();
  const { shouldAnimate } = useAnimationPref();
  const { t } = useTranslation();
  // At accessibility sizes no label fits a third of the pill, so the bar goes
  // icon-only; each slot's accessibilityLabel still names the tab (#746).
  const { isAccessibilitySize } = useTypeScale();
  // Rendered by the navigator outside every screen, so a screen's sheet can't
  // isolate it; hide it from assistive tech while any sheet is open (#686).
  const sheetA11yProps = useSheetBackgroundA11yProps();

  const tabLabels = useMemo<Record<RouteName, string>>(
    () => ({
      GoalsTab: t("navigation.tabs.goals"),
      BadgesTab: t("navigation.tabs.badges"),
      SettingsTab: t("navigation.tabs.settings"),
    }),
    [t],
  );

  const inactiveColor = theme.colors.textSecondary;

  // Per-destination knob colour. Through-line themes carry a hue per slot via
  // on-accent tokens; calm themes share one muted brandAccent fill (D9). The
  // accent tokens already resolve to the correct light/dark value, so gating
  // on the variant alone is enough.
  const knobColorsFor = (name: RouteName): { bg: string; fg: string } => {
    if (CALM_VARIANTS.has(theme.variant)) {
      return { bg: theme.chrome.brandAccentBg, fg: theme.chrome.brandAccentFg };
    }
    if (name === "GoalsTab")
      return { bg: theme.colors.accentYellow, fg: theme.colors.accentYellowFg };
    if (name === "BadgesTab")
      return { bg: theme.colors.accentMint, fg: theme.colors.accentMintFg };
    return { bg: theme.colors.accentPurple, fg: theme.colors.accentPurpleFg };
  };

  const findRoute = (name: RouteName) => {
    const idx = state.routes.findIndex((r) => r.name === name);
    if (idx === -1) return null;
    return { route: state.routes[idx], index: idx };
  };

  const navigateTo = (entry: NonNullable<ReturnType<typeof findRoute>>) => {
    const isActive = state.index === entry.index;
    const event = navigation.emit({
      type: "tabPress",
      target: entry.route.key,
      canPreventDefault: true,
    });
    if (!isActive && !event.defaultPrevented) {
      navigation.dispatch({
        ...CommonActions.navigate(entry.route.name, entry.route.params),
        target: state.key,
      });
    }
  };

  // Visible slots in fixed order, skipping any destination the navigator
  // didn't register (defensive — the tab navigator always has all three).
  const slots = DEST_ORDER.map((name) => {
    const entry = findRoute(name);
    return entry
      ? { name, entry, isActive: state.index === entry.index }
      : null;
  }).filter((s): s is NonNullable<typeof s> => s !== null);

  const activeSlotIndex = Math.max(
    0,
    slots.findIndex((s) => s.isActive),
  );
  const activeSlot = slots[activeSlotIndex];
  const activeKnob = activeSlot
    ? knobColorsFor(activeSlot.name)
    : { bg: theme.colors.transparent, fg: theme.colors.transparent };

  // The knob is absolutely positioned and slides between slot centres; its
  // width is one slot, so translateX = slotIndex * slotWidth.
  const [trackWidth, setTrackWidth] = useState(0);
  const slotWidth = slots.length > 0 ? trackWidth / slots.length : 0;
  // Lazy init keeps one stable Animated.Value across renders without reading a
  // ref's `current` during render (it never drives a re-render — we only
  // setValue / animate it).
  const [translateX] = useState(() => new Animated.Value(0));
  const measured = useRef(false);

  useEffect(() => {
    if (slotWidth <= 0) return;
    const toValue = activeSlotIndex * slotWidth;
    // Snap into place on the first real measure; animate only on later
    // destination changes (and only when motion is allowed).
    if (!measured.current || !shouldAnimate) {
      measured.current = true;
      translateX.setValue(toValue);
      return;
    }
    Animated.timing(translateX, {
      toValue,
      duration: SLIDE_DURATION,
      useNativeDriver: true,
    }).start();
  }, [activeSlotIndex, slotWidth, shouldAnimate, translateX]);

  const onTrackLayout = (e: LayoutChangeEvent) =>
    setTrackWidth(e.nativeEvent.layout.width);

  return (
    <View
      {...sheetA11yProps}
      testID="tab-bar-strip"
      style={[
        styles.container,
        {
          // The strip under the pill fills the bottom inset, so it mirrors the
          // header band (one surface top and bottom). brandAccentBg is light
          // lavender in Night Ride and read as a stray bar there (#874).
          backgroundColor: theme.chrome.screenHeaderBg,
          borderTopColor: theme.chrome.screenHeaderBorder,
          paddingBottom: Math.max(insets.bottom, 4),
          paddingLeft: Math.max(insets.left, 0) + 16,
          paddingRight: Math.max(insets.right, 0) + 16,
        },
      ]}
    >
      <View style={styles.bar}>
        <View style={styles.pill}>
          <View style={styles.track} onLayout={onTrackLayout}>
            {activeSlot ? (
              <Animated.View
                testID="tab-slide-knob"
                pointerEvents="none"
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={[
                  styles.knob,
                  {
                    width: slotWidth,
                    backgroundColor: activeKnob.bg,
                    opacity: slotWidth > 0 ? 1 : 0,
                    transform: [{ translateX }],
                  },
                ]}
              >
                <TabIcon name={activeSlot.name} color={activeKnob.fg} />
                {isAccessibilitySize ? null : (
                  <Text
                    variant="label"
                    chrome
                    testID="tab-slide-knob-label"
                    numberOfLines={1}
                    style={[styles.label, { color: activeKnob.fg }]}
                  >
                    {tabLabels[activeSlot.name]}
                  </Text>
                )}
              </Animated.View>
            ) : null}

            {slots.map((slot) => (
              <Pressable
                key={slot.name}
                accessibilityRole="tab"
                accessibilityLabel={tabLabels[slot.name]}
                accessibilityState={{ selected: slot.isActive }}
                testID={`tab-${slot.name}`}
                onPress={() => navigateTo(slot.entry)}
                style={styles.slot}
              >
                {/* The active slot's icon and label are drawn by the knob
                    above it. Idle slots keep their label too, so every
                    destination is named without having to visit it (#695). */}
                {slot.isActive ? null : (
                  <>
                    <TabIcon name={slot.name} color={inactiveColor} />
                    {isAccessibilitySize ? null : (
                      <Text
                        variant="label"
                        chrome
                        testID={`tab-${slot.name}-label`}
                        numberOfLines={1}
                        style={[styles.label, { color: inactiveColor }]}
                      >
                        {tabLabels[slot.name]}
                      </Text>
                    )}
                  </>
                )}
              </Pressable>
            ))}
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    borderTopWidth: theme.borderWidth.medium,
    overflow: "visible" as const,
  },
  bar: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    marginTop: -PILL_LIFT,
  },
  pill: {
    flex: 1,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    height: PILL_HEIGHT,
    paddingHorizontal: 6,
    borderRadius: 999,
    borderColor: theme.colors.border,
    borderWidth: theme.borderWidth.medium,
    backgroundColor: theme.colors.background,
    ...shadowStyle(theme, "cardElevation"),
  },
  track: {
    flex: 1,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    height: 48,
    position: "relative" as const,
  },
  slot: {
    flex: 1,
    height: 48,
    // Icon over label, like the knob, so the label gets the slot's full width
    // ("Einstellungen" at 320pt) and nothing shifts when a slot activates.
    alignItems: "center" as const,
    justifyContent: "center" as const,
    gap: 2,
    paddingHorizontal: 4,
  },
  knob: {
    position: "absolute" as const,
    height: 48,
    borderRadius: 999,
    borderColor: theme.colors.border,
    borderWidth: theme.borderWidth.medium,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    gap: 2,
    // Keeps a long label ("Einstellungen" at 1.3x) inside the knob's border.
    paddingHorizontal: 4,
    ...shadowStyle(theme, "cardElevation"),
  },
  label: {
    // Shrink and ellipsize rather than spill past the knob.
    flexShrink: 1,
    fontFamily: theme.fontFamily.body,
    fontWeight: theme.fontWeight.bold,
    // xs so icon + label stack inside the 48pt knob, even at the 1.3x cap.
    fontSize: theme.size.xs,
    letterSpacing: theme.letterSpacing.tight,
  },
}));
