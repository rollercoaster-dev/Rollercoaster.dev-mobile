import { StyleSheet } from "react-native-unistyles";

export const styles = StyleSheet.create((theme) => ({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  body: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  loadingIndicator: {
    marginTop: theme.space[8],
  },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: theme.space[4],
  },
  header: {
    paddingHorizontal: theme.space[4],
    paddingVertical: theme.space[3],
    borderBottomWidth: theme.borderWidth.medium,
    borderBottomColor: theme.colors.border,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: theme.space[2],
  },
  // "Edit ›" sits at the end of the header row (back lives in the sub-header
  // above, #695); the title keeps `flex: 1` so it takes the remaining width.
  headerActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: theme.space[2],
  },
  // At accessibility text sizes the actions leave the title a sliver of width
  // and it breaks mid-word, so they drop below the title (#746).
  headerStacked: {
    flexDirection: "column",
    alignItems: "flex-start",
  },
  // flex: 1 (basis 0) collapses the title's height in a column; overriding
  // only flexGrow/flexBasis still left it at zero height on Android.
  titleStacked: {
    flex: 0,
    alignSelf: "stretch",
  },
  title: {
    flex: 1,
    fontSize: 22,
    fontWeight: theme.fontWeight.black,
    color: theme.colors.text,
  },
  description: {
    fontSize: 14,
    color: theme.colors.textSecondary,
    marginTop: theme.space[1],
  },
  // Spacing wrapper only — TimelineBreakdownBar owns its own card chrome and
  // carries no outer margin, so the header holds it off the title/description.
  breakdownContainer: {
    marginTop: theme.space[3],
  },
  scrollContent: {
    padding: theme.space[4],
    paddingBottom: theme.space[8],
  },
  timelineContainer: {
    position: "relative",
  },
  // Large type: the header is the first scroll child and runs edge to edge, so
  // the scroll content drops its padding and the steps carry it instead (#752).
  scrollContentLargeType: {
    paddingBottom: theme.space[8],
  },
  timelineContainerLargeType: {
    padding: theme.space[4],
    paddingBottom: 0,
  },
}));
