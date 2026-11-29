import { useRef } from "react";
import { View, Pressable } from "react-native";
import { useTranslation } from "react-i18next";
import { themeOptions } from "../../hooks/useTheme";
import { themes, type ThemeName } from "../../themes/compose";
import { themeA11yLabel } from "../../i18n/labels";
import { getSwatch, stripeWidths } from "./swatch-utils";
import { Text } from "../Text";
import { capFor } from "../../utils/typeScale";
import { styles } from "./ThemeSwatchRail.styles";

// OS-scale caps at the default theme's scale, to match the fixed type metrics
// in the styles (#875): the active theme's scale must not resize the rows.
const TITLE_CAP = capFor("title", false, 1);
const METADATA_CAP = capFor("metadata", false, 1);
const CHECK_CAP = capFor("body", true, 1);

interface ThemeSwatchRailProps {
  selectedThemeId: ThemeName;
  onSelect: (id: ThemeName) => void;
  /**
   * Called with how far (px, down is positive) the tapped row moved on screen
   * once the picked theme is applied, so the parent ScrollView can scroll by
   * the same amount and keep the row under the finger (#875). See
   * `useScrollAnchor`.
   */
  onRowShift?: (dy: number) => void;
}

/** Two frames: one for the theme to apply, one for the new layout to land. */
function afterLayout(fn: () => void) {
  requestAnimationFrame(() => requestAnimationFrame(fn));
}

/**
 * Controlled theme picker: one labeled radio row per theme, each with a
 * 3-stripe swatch, the theme's name and its benefit ("Warm Studio ·
 * Dyslexia-friendly"). Stateless — the parent (Welcome #414 / Settings #415)
 * owns the selected theme; the swatch colors come from the shared
 * `getSwatch`/`stripeWidths`.
 *
 * Every row shows its name and description BEFORE it is picked (#690). The
 * earlier rail showed seven bare circles and only the selected theme's name,
 * so someone looking for dyslexia or low-vision support had to try colors to
 * find it. Rows stack vertically, so all seven stay on screen (no horizontal
 * scroller hiding the 7th) and long names or 1.25x text wrap inside the row.
 */
export function ThemeSwatchRail({
  selectedThemeId,
  onSelect,
  onRowShift,
}: ThemeSwatchRailProps) {
  const { t } = useTranslation(["common"]);
  const rowRefs = useRef(new Map<ThemeName, View>());

  // Previewing a theme can grow everything above the list (header, intro,
  // sample card), pushing the tapped row down. Measure the row before and
  // after and report the move so the parent scrolls it back (#875).
  const handlePress = (id: ThemeName) => {
    const row = rowRefs.current.get(id);
    let selected = false;
    // Fabric answers measureInWindow synchronously, so the "before" position
    // is read before the theme applies. Selecting never waits on it: if the
    // callback doesn't come back synchronously, select without anchoring.
    if (onRowShift && row?.measureInWindow) {
      row.measureInWindow((_x, before) => {
        if (selected) return;
        selected = true;
        onSelect(id);
        afterLayout(() =>
          row.measureInWindow((_x2, after) => onRowShift(after - before)),
        );
      });
    }
    if (!selected) {
      selected = true;
      onSelect(id);
    }
  };

  return (
    <View>
      {/*
        `accessible` is deliberately NOT set here. Setting it collapses every
        descendant Pressable into one a11y node on iOS, so VoiceOver/TalkBack
        can only reach "the rail" and never the individual swatches. This used
        to be branched on EXPO_PUBLIC_E2E_MODE, which meant production screen
        readers got the broken tree while E2E got the good one.

        Known limitation (#500, verified via `maestro hierarchy`): without
        `accessible`, iOS never materialises this wrapper as an accessibility
        element, so the role and label below do NOT reach VoiceOver — the group
        name is announced by the caller's visible section heading instead
        (SettingsThemeSection's `settings:theme.title`). They are kept because
        (a) Android/TalkBack does read container collection semantics, and
        (b) `accessible` is the only thing that would surface them on iOS and
        it is exactly what re-breaks child reachability. Per-swatch labels carry
        the full contract, same as the shipped badge selectors (ShapeSelector /
        ColorPicker / FrameSelector).
      */}
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={t("common:theme.picker.groupLabel")}
      >
        <View testID="theme-swatch-row" style={styles.list}>
          {themeOptions.map(({ id }) => {
            const isSelected = selectedThemeId === id;
            const swatch = getSwatch(id);
            const [w1, w2] = stripeWidths[id];
            const { colors } = themes[id];

            return (
              <Pressable
                key={id}
                ref={(node) => {
                  if (node) rowRefs.current.set(id, node);
                  else rowRefs.current.delete(id);
                }}
                testID={`theme-swatch-${id}`}
                onPress={() => handlePress(id)}
                accessible
                accessibilityRole="radio"
                accessibilityState={{ checked: isSelected }}
                accessibilityLabel={themeA11yLabel(t, id)}
                style={[styles.row, isSelected && styles.rowSelected]}
              >
                <View
                  style={[
                    styles.swatch,
                    {
                      borderWidth: isSelected ? 3 : 1,
                      borderColor: isSelected
                        ? colors.accentPurple
                        : colors.border,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.stripeRow,
                      { backgroundColor: swatch.stripeBg },
                    ]}
                  >
                    <View
                      style={{
                        width: `${w1}%`,
                        backgroundColor: swatch.stripe1,
                      }}
                    />
                    <View
                      style={{
                        width: `${w2}%`,
                        backgroundColor: swatch.stripe2,
                      }}
                    />
                  </View>
                  {isSelected ? (
                    <Text
                      variant="body"
                      chrome
                      maxFontSizeMultiplier={CHECK_CAP}
                      style={[styles.check, { color: colors.accentPurple }]}
                    >
                      ✓
                    </Text>
                  ) : null}
                </View>
                <View style={styles.text}>
                  {/*
                    `selected-theme` is the E2E handle the required theme flows
                    assert on (e2e/flows/settings-theme-switch.yaml,
                    e2e/flows/settings-theme-persists-restart.yaml) with a
                    combined `id` + `text: "Night Ride"` matcher, proving the
                    SELECTED (or persisted) theme, not just that something is
                    selected. It moves with the selection, so it sits on the
                    selected row's name — the row's own a11y label also carries
                    the description and would not match the bare name.
                  */}
                  <Text
                    variant="title"
                    testID={isSelected ? "selected-theme" : undefined}
                    maxFontSizeMultiplier={TITLE_CAP}
                    style={styles.label}
                  >
                    {t(`common:theme.options.${id}.label`)}
                  </Text>
                  <Text
                    variant="metadata"
                    maxFontSizeMultiplier={METADATA_CAP}
                    style={styles.description}
                  >
                    {t(`common:theme.options.${id}.description`)}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}
