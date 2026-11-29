import { StyleSheet } from "react-native-unistyles";
import { themes } from "../../themes/compose";

const SWATCH_SIZE = 40;

/**
 * Type metrics for the picker rows, fixed to the default theme (#875). The
 * picker previews a theme by applying it app-wide, so rows styled from the
 * active theme grew under Warm Studio (Lexend + roomier line height) and Loud
 * & Clear (1.25x sizes), shifting the next row out from under the finger.
 * Colours still follow the active theme; only size, line height and font stay
 * put. The OS font scale still applies.
 */
const PICKER_TYPE = themes["light-default"];

export const styles = StyleSheet.create((theme) => ({
  // One labeled radio row per theme, stacked. Rows (not a wrapping set of
  // circles) so every option shows its name and benefit before it is picked
  // (#690), and long names / 1.25x text wrap inside the row instead of
  // pushing a swatch off-screen.
  list: {
    gap: theme.space[2],
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.space[3],
    minHeight: 44,
    paddingVertical: theme.space[2],
    paddingHorizontal: theme.space[3],
    borderRadius: theme.radius.sm,
    borderWidth: theme.borderWidth.thin,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.background,
  },
  // Selected = thicker border in the text color (max contrast in every theme)
  // plus the ✓ on the swatch, so selection never relies on color alone.
  rowSelected: {
    borderWidth: theme.borderWidth.thick,
    // Padding gives back the extra border so the selected row keeps the same
    // outer size and the rows below don't shift when selection moves (#875).
    paddingVertical:
      theme.space[2] - (theme.borderWidth.thick - theme.borderWidth.thin),
    paddingHorizontal:
      theme.space[3] - (theme.borderWidth.thick - theme.borderWidth.thin),
    borderColor: theme.colors.text,
    backgroundColor: theme.colors.backgroundSecondary,
  },
  swatch: {
    width: SWATCH_SIZE,
    height: SWATCH_SIZE,
    borderRadius: SWATCH_SIZE / 2,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  // Fills the circle behind the (centered) check overlay. Absolute so it stays
  // out of the swatch's flow and the check can center over it.
  stripeRow: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
  },
  check: {
    fontSize: PICKER_TYPE.size.md,
    fontFamily: PICKER_TYPE.fontFamily.body,
    fontWeight: theme.fontWeight.bold,
  },
  text: {
    flex: 1,
    flexShrink: 1,
  },
  label: {
    fontSize: PICKER_TYPE.size.md,
    lineHeight: PICKER_TYPE.lineHeight.md,
    fontWeight: theme.fontWeight.bold,
    fontFamily: PICKER_TYPE.fontFamily.body,
    color: theme.colors.text,
  },
  description: {
    fontSize: PICKER_TYPE.size.sm,
    lineHeight: PICKER_TYPE.lineHeight.sm,
    fontFamily: PICKER_TYPE.fontFamily.body,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
}));
