import { useMemo } from "react";
import {
  TopInsetColorProvider,
  useTopInsetColorState,
} from "./src/navigation/TopInsetColor";
import { StatusBar } from "expo-status-bar";
import { LogBox, View } from "react-native";
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { NavigationContainer } from "@react-navigation/native";
import { navigationTheme } from "./src/navigation/navigationTheme";
import { EvoluAppProvider } from "./src/db";
import { TabNavigator } from "./src/navigation";
import { ToastProvider } from "./src/components/Toast";
import { ErrorBoundary } from "./src/components/ErrorBoundary";
import { StartupGate } from "./src/components/StartupGate";
import { useFonts } from "./src/hooks/useFonts";
import { useTheme, ThemeProvider, useThemeContext } from "./src/hooks/useTheme";
import { useThemePersistence } from "./src/hooks/useThemePersistence";
import { useDensity } from "./src/hooks/useDensity";
import { useAnimationPref } from "./src/hooks/useAnimationPref";
import { useFirstLaunch } from "./src/hooks/useFirstLaunch";
import { WelcomeScreen } from "./src/screens/WelcomeScreen";
import { getContrastRatio } from "./src/utils/accessibility";

const STORYBOOK_ENABLED = process.env.EXPO_PUBLIC_STORYBOOK_ENABLED === "true";

// LogBox is a native overlay in its own window: `maestro hierarchy` does not
// show it, but it intercepts every tap — so a flow fails "element not found"
// while the element is right there behind it. Any console.error raises it, and
// bake-recovery.yaml provokes one deliberately. Same reasoning (and same E2E
// gate) as run-e2e.sh's dev-menu suppression; dev builds keep LogBox (#502).
if (process.env.EXPO_PUBLIC_E2E_MODE === "true") {
  LogBox.ignoreAllLogs(true);
}

let StorybookUI: React.ComponentType | null = null;
if (STORYBOOK_ENABLED) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  StorybookUI = require("./.storybook").default;
}

/**
 * Inner app that consumes the theme context and re-renders when theme changes.
 *
 * Wraps children in a nested ThemeProvider whose setTheme persists to Evolu
 * (via useThemePersistence). The outer provider in App() exists before
 * EvoluAppProvider mounts and has only the Unistyles-only setTheme — this
 * override applies once we're inside EvoluAppProvider's scope.
 */
function ThemedApp() {
  const themeContext = useThemeContext();
  const { theme, isDark } = themeContext;
  const { isFirstLaunch, markSeen } = useFirstLaunch();
  const { setTheme: persistingSetTheme, isThemeRestored } =
    useThemePersistence();
  const insets = useSafeAreaInsets();
  const { topInsetColor, setTopInsetColor } = useTopInsetColorState();
  useDensity(); // Apply saved density to all themes on mount
  useAnimationPref(); // Initialize OS reduceMotion listener

  const persistingThemeContext = useMemo(
    () => ({ ...themeContext, setTheme: persistingSetTheme }),
    [themeContext, persistingSetTheme],
  );

  const navTheme = navigationTheme(theme, isDark);

  // Status-bar glyph polarity follows the header foreground, so the
  // clock/wifi/battery read as part of the header band on every theme. Welcome
  // sits on the same band and previews themes live, so it needs this too.
  const headerFgIsLight =
    getContrastRatio(theme.chrome.screenHeaderFg, "#000000") >
    getContrastRatio(theme.chrome.screenHeaderFg, "#ffffff");

  let body: React.ReactNode;
  if (isFirstLaunch === null || !isThemeRestored) {
    // Loading: Evolu answered but the first settings row hasn't landed yet, or
    // it has and the saved theme is not applied yet. Screens must not mount
    // before the theme is: one that mounts in the default theme and is
    // switched a tick later keeps stale ink (see useThemePersistence).
    // StartupGate (above) owns the timeout and failure screen for this state.
    body = (
      <View
        testID="app-loading"
        style={{ flex: 1, backgroundColor: theme.colors.background }}
      />
    );
  } else if (isFirstLaunch) {
    // First launch — show WelcomeScreen above NavigationContainer.
    // Its own ToastProvider: the else-branch's lives inside NavigationContainer
    // and is out of scope here, but the welcome theme picker needs `useToast`
    // to report a failed persist (#503), and `useToast` throws without one.
    body = (
      <ToastProvider>
        <StatusBar style={headerFgIsLight ? "light" : "dark"} />
        <WelcomeScreen onGetStarted={markSeen} />
      </ToastProvider>
    );
  } else {
    // Outer view paints the device top-inset strip; the inner view offsets the
    // navigator by that inset and paints the regular background. The exposed
    // strip above the inner view must read as a continuation of the header
    // band, so it uses the same token the band does (chrome.screenHeaderBg).
    // accentPurple only coincided with the header in light-default and diverged
    // in every other theme. Keeping the inset painter strictly behind
    // navigation content lets a screen with its own top inset (e.g. a
    // fullScreen modal) fully cover it.
    //
    // Status-bar icon polarity follows the header foreground so the
    // clock/wifi/battery glyphs read as part of the header on every theme —
    // light glyphs on the near-black high-contrast/low-info headers, dark
    // glyphs on the light default header.
    // A focused screen may claim the strip (useTopInsetColor) when it renders a
    // full-bleed surface instead of a header band — then the glyph polarity
    // follows that surface rather than the header foreground.
    const stripNeedsLightGlyphs = topInsetColor
      ? getContrastRatio(topInsetColor, "#ffffff") >
        getContrastRatio(topInsetColor, "#000000")
      : headerFgIsLight;
    body = (
      <View
        style={{
          flex: 1,
          backgroundColor: topInsetColor ?? theme.chrome.screenHeaderBg,
        }}
      >
        <StatusBar style={stripNeedsLightGlyphs ? "light" : "dark"} />
        <View
          style={{
            flex: 1,
            marginTop: insets.top,
            backgroundColor: theme.colors.background,
          }}
        >
          <NavigationContainer theme={navTheme}>
            <TopInsetColorProvider onChange={setTopInsetColor}>
              <ToastProvider>
                <TabNavigator />
              </ToastProvider>
            </TopInsetColorProvider>
          </NavigationContainer>
        </View>
      </View>
    );
  }

  return <ThemeProvider value={persistingThemeContext}>{body}</ThemeProvider>;
}

/**
 * Root App component
 *
 * Set EXPO_PUBLIC_STORYBOOK_ENABLED=true to launch Storybook instead of the app.
 * Unistyles handles theming globally via StyleSheet.configure()
 *
 * The last-resort ErrorBoundary sits above every provider and above AppRoot's
 * own hooks, so a throw in fonts, theme, Evolu or the navigator shell shows a
 * Retry card instead of closing the app. Its fallback needs only the Unistyles
 * runtime and the i18n singleton, both set up in index.ts before App loads.
 */
export function App() {
  return (
    <ErrorBoundary variant="root">
      <AppRoot />
    </ErrorBoundary>
  );
}

function AppRoot() {
  const { isReady } = useFonts();
  const themeState = useTheme();

  if (!isReady) return null;

  if (StorybookUI) {
    return <StorybookUI />;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={themeState}>
        <EvoluAppProvider>
          <SafeAreaProvider>
            <KeyboardProvider>
              <StartupGate>
                <ThemedApp />
              </StartupGate>
            </KeyboardProvider>
          </SafeAreaProvider>
        </EvoluAppProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
