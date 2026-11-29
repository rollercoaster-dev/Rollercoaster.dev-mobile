import React from "react";
import {
  Pressable,
  View,
  Switch,
  type AccessibilityActionEvent,
} from "react-native";
import { useUnistyles } from "react-native-unistyles";
import { useTypeScale } from "../../hooks/useTypeScale";
import { styles } from "./SettingsRow.styles";
import { Text } from "../Text";

export interface SettingsRowProps {
  label: string;
  value?: string;
  onPress?: () => void;
  onLongPress?: () => void;
  /**
   * Accessibility role for the pressable row. Defaults to `"button"` (the
   * historical behavior). Pass `"radio"` — together with `checked` — when the
   * row is one option in a `radiogroup` (e.g. SettingsDensityRows), so screen
   * readers announce it as a selectable radio instead of a plain button.
   */
  accessibilityRole?: "button" | "radio";
  /** Selected state for `accessibilityRole="radio"`; ignored for buttons. */
  checked?: boolean;
  /**
   * Overrides the row's accessible name — on the pressable row and on the
   * `toggle` Switch alike. Defaults to `label`. Pass a composite string (e.g.
   * `"Compact. Tighter spacing"`) when the visible label alone is too terse for
   * a screen reader but the extra copy must not change the on-screen text.
   */
  accessibilityLabel?: string;
  toggle?: {
    value: boolean;
    onValueChange: (value: boolean) => void;
  };
}

export function SettingsRow({
  label,
  value,
  onPress,
  onLongPress,
  accessibilityRole = "button",
  checked,
  accessibilityLabel,
  toggle,
}: SettingsRowProps) {
  const { theme } = useUnistyles();
  // At large type a value beside the label squeezes it into mid-word breaks
  // ("Co/m/pa/ct"); stack the value under the label instead (#753).
  const { isLargeType } = useTypeScale();
  const accessibleName = accessibilityLabel ?? label;
  const longPressAccessibilityProps = onLongPress
    ? {
        accessibilityActions: [{ name: "longpress", label: "Long press" }],
        onAccessibilityAction: (event: AccessibilityActionEvent) => {
          if (event.nativeEvent.actionName === "longpress") {
            onLongPress();
          }
        },
      }
    : {};

  const content = (
    <>
      {isLargeType && value ? (
        <View style={styles.stack} testID="settings-row-stack">
          <Text variant="body" style={[styles.label, styles.stackedLabel]}>
            {label}
          </Text>
          <Text variant="metadata" style={[styles.value, styles.stackedValue]}>
            {value}
          </Text>
        </View>
      ) : (
        <>
          <Text variant="body" style={styles.label}>
            {label}
          </Text>
          {value && (
            <Text variant="metadata" style={styles.value}>
              {value}
            </Text>
          )}
        </>
      )}
      {toggle && (
        <Switch
          value={toggle.value}
          onValueChange={toggle.onValueChange}
          accessibilityLabel={accessibleName}
          accessibilityRole="switch"
          trackColor={{
            false: theme.colors.backgroundTertiary,
            true: theme.colors.accentPrimary,
          }}
        />
      )}
      {/* The chevron means "opens another screen". Radio rows select in place,
          so they show only the ✓ their parent renders (#876). */}
      {onPress && !toggle && accessibilityRole !== "radio" && (
        <Text variant="metadata" style={styles.chevron}>
          ›
        </Text>
      )}
    </>
  );

  if (onPress || onLongPress) {
    const roleA11yProps =
      accessibilityRole === "radio"
        ? {
            accessibilityRole: "radio" as const,
            accessibilityState: { checked: checked ?? false },
          }
        : { accessibilityRole: "button" as const };

    return (
      <Pressable
        onPress={onPress}
        onLongPress={onLongPress}
        accessible
        accessibilityLabel={accessibleName}
        {...roleA11yProps}
        {...longPressAccessibilityProps}
        style={({ pressed }) => [styles.container, pressed && styles.pressed]}
      >
        {content}
      </Pressable>
    );
  }

  return <View style={styles.container}>{content}</View>;
}
