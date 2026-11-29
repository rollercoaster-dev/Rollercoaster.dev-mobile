import React, { Suspense } from "react";
import {
  ScrollView,
  View,
  ActivityIndicator,
  Alert,
  Platform,
  Linking,
} from "react-native";
import * as Application from "expo-application";
import * as Sentry from "@sentry/react-native";
import { useNavigation } from "@react-navigation/native";
import type { NavigationProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useTranslation } from "react-i18next";
import type {
  RootTabParamList,
  SettingsStackParamList,
} from "../../navigation/types";
import { reportError } from "../../services/sentry-report";
import { buildTutorialTemplate, insertTemplate } from "../../templates";
import { hideTutorialOffer } from "../../db";
import { useUserSettingsRow } from "../../hooks/useUserSettingsRow";
import { runEvoluMutation } from "../../utils/evoluMutation";
import { Text } from "../../components/Text";
import { useTabScreenContentInset } from "../../navigation/useTabScreenContentInset";
import { ErrorBoundary } from "../../components/ErrorBoundary";
import { ScreenHeader } from "../../components/ScreenHeader";
import { SettingsSection } from "../../components/SettingsSection";
import { SettingsRow } from "../../components/SettingsRow";
import { SettingsThemeSection } from "../../components/SettingsThemeSection";
import { useScrollAnchor } from "../../hooks/useScrollAnchor";
import { SettingsDensityRows } from "../../components/SettingsDensityRows";
import { SettingsMotionRows } from "../../components/SettingsMotionRows";
import { useToast } from "../../components/Toast";
import { useDensity } from "../../hooks/useDensity";
import { useAnimationPref } from "../../hooks/useAnimationPref";
import { useThemeContext } from "../../hooks/useTheme";
import { Logger } from "../../shims/rd-logger";
import { styles } from "./SettingsScreen.styles";

const logger = new Logger("SettingsScreen");

export const PRIVACY_POLICY_URL = "https://rollercoaster.dev/privacy";

function openPrivacyPolicy() {
  Linking.openURL(PRIVACY_POLICY_URL).catch((error: unknown) => {
    logger.error("openPrivacyPolicy failed", { error });
  });
}

export function isSentryDebugToolsEnabled(value: string | undefined): boolean {
  return value === "true";
}

const SENTRY_DEBUG_TOOLS_ENABLED = isSentryDebugToolsEnabled(
  process.env.EXPO_PUBLIC_SENTRY_DEBUG_TOOLS,
);

export function triggerSentryNativeCrash(): void {
  if (Platform.OS === "android" && __DEV__) {
    // i18n-skip: dev-only, double-gated by __DEV__ && Platform.OS === "android"
    const message =
      "Android native crash verification requires a release-mode preview build.";
    Alert.alert("Native crash unavailable", message);
    console.warn(`Sentry native crash skipped: ${message}`);
    return;
  }

  Sentry.nativeCrash();
}

/**
 * Owns the density state for `SettingsDensityRows` (#416 D2). `useDensity()`
 * reads an Evolu query and can suspend, so the hook stays INSIDE the screen's
 * Suspense/ErrorBoundary rather than being hoisted to `SettingsScreen` — the
 * boundary placement the old inline picker had.
 */
function DensitySection() {
  const { densityLevel, setDensity } = useDensity();
  const { showToast } = useToast();
  const { t } = useTranslation(["settings"]);

  return (
    <SettingsDensityRows
      selectedLevel={densityLevel}
      onSelect={(level) => {
        // setDensity returns false only when the persist failed; surface a
        // toast so the row doesn't look "saved" while nothing persisted.
        if (!setDensity(level)) {
          showToast({ message: t("settings:errors.densitySaveFailed") });
        }
      }}
    />
  );
}

/**
 * Owns the motion state for `SettingsMotionRows` (#692). Like DensitySection,
 * the hook reads an Evolu query, so it stays inside the Suspense boundary.
 */
function MotionSection() {
  const { userPref, override, setAnimationPref } = useAnimationPref();
  const { showToast } = useToast();
  const { t } = useTranslation(["settings"]);

  return (
    <SettingsMotionRows
      selectedPref={userPref}
      override={override}
      onSelect={(pref) => {
        if (!setAnimationPref(pref)) {
          showToast({ message: t("settings:errors.motionSaveFailed") });
        }
      }}
    />
  );
}

/** Dev-only language switcher. `__DEV__` gates this in production bundles so pseudo can't leak to users. */
function LanguagePicker() {
  const { t, i18n } = useTranslation(["settings"]);
  const isPseudo = i18n.language === "pseudo";

  return (
    <SettingsSection title={t("settings:language.title")}>
      <SettingsRow
        label={t("settings:language.pseudo")}
        toggle={{
          value: isPseudo,
          onValueChange: (next) => {
            i18n
              .changeLanguage(next ? "pseudo" : "en")
              .catch((err: unknown) => {
                const error =
                  err instanceof Error ? err : new Error(String(err));
                logger.error("changeLanguage failed", { error });
              });
          },
        }}
      />
    </SettingsSection>
  );
}

/**
 * Onboarding section. "Replay welcome" re-opens the first-launch welcome as a
 * modal (#416 D3/D6) and never mutates `hasSeenWelcome`. "Start the tutorial
 * goal" seeds the "Find your footing" template (#593) as a new goal and opens
 * it in Focus Mode; it also retires the Goals-screen tutorial offer, which
 * would otherwise keep inviting someone who has already started. Both use the
 * plain `SettingsRow` button affordance.
 */
function OnboardingSection() {
  const navigation =
    useNavigation<NativeStackNavigationProp<SettingsStackParamList>>();
  const { t } = useTranslation(["settings"]);
  const { showToast } = useToast();
  const { settings } = useUserSettingsRow();

  function handleStartTutorial() {
    const result = insertTemplate(buildTutorialTemplate(t));
    if (!result.ok) {
      reportError(result.error, { area: "goal.mutate", kind: "create" });
      showToast({ message: t("settings:errors.tutorialStartFailed") });
      return;
    }
    if (settings) {
      runEvoluMutation(
        () => hideTutorialOffer(settings.id),
        (error) => {
          logger.error("Failed to hide the tutorial offer", { error });
          reportError(error, { area: "db.write" });
        },
      );
    }
    // The goal exists either way; without a tab parent (Storybook, a test
    // host) it is simply waiting on the Goals tab.
    navigation
      .getParent<NavigationProp<RootTabParamList>>()
      ?.navigate("GoalsTab", {
        screen: "FocusMode",
        params: { goalId: result.goalId },
        // Seed Goals beneath Focus Mode so back lands on the Goals list.
        initial: false,
      });
  }

  return (
    <SettingsSection title={t("settings:onboarding.title")}>
      <SettingsRow
        label={t("settings:onboarding.replayWelcome")}
        onPress={() => navigation.navigate("Welcome")}
      />
      <SettingsRow
        label={t("settings:onboarding.startTutorial")}
        onPress={handleStartTutorial}
      />
    </SettingsSection>
  );
}

/**
 * Dev-only tools section. `__DEV__` gates rendering so the probe screens are
 * unreachable in production (the modules are still bundled — gating controls
 * reachability, not bundle exclusion). Copy is intentionally untranslated
 * (i18n-skip).
 */
function DevToolsSection() {
  const navigation =
    useNavigation<NativeStackNavigationProp<SettingsStackParamList>>();

  return (
    <SettingsSection title="Dev tools">
      <SettingsRow
        label="Intl probe (#66)"
        onPress={() => navigation.navigate("IntlProbe")}
      />
    </SettingsSection>
  );
}

export function SettingsScreen({
  sentryDebugToolsEnabled = SENTRY_DEBUG_TOOLS_ENABLED,
}: {
  sentryDebugToolsEnabled?: boolean;
} = {}) {
  const tabInset = useTabScreenContentInset();
  const { t } = useTranslation(["settings"]);
  const { themeName, setTheme } = useThemeContext();
  const { showToast } = useToast();

  // A previewed theme can grow content above the tapped row; keep it put.
  const { scrollRef, onScroll, keepInPlace } = useScrollAnchor();

  return (
    <View style={styles.screen}>
      <ScreenHeader title={t("settings:title")} />
      <ScrollView
        ref={scrollRef}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={[styles.scrollContent, tabInset]}
        style={styles.scrollContainer}
      >
        <SettingsThemeSection
          selectedThemeId={themeName}
          onSelect={(id) => {
            // setTheme applies the theme in-session immediately and returns
            // false only when persisting it failed — the swatch still shows as
            // selected; the toast says the choice won't survive a restart.
            if (!setTheme(id)) {
              showToast({ message: t("settings:errors.themeSaveFailed") });
            }
          }}
          onRowShift={keepInPlace}
        />

        <ErrorBoundary>
          <Suspense fallback={<ActivityIndicator />}>
            <DensitySection />
          </Suspense>
        </ErrorBoundary>

        <ErrorBoundary>
          <Suspense fallback={<ActivityIndicator />}>
            <MotionSection />
          </Suspense>
        </ErrorBoundary>

        {__DEV__ && <LanguagePicker />}

        {__DEV__ && <DevToolsSection />}

        <OnboardingSection />

        <SettingsSection title={t("settings:about.title")}>
          <SettingsRow
            label={t("settings:about.appLabel")}
            value="rollercoaster.dev"
          />
          <SettingsRow
            label={t("settings:about.versionLabel")}
            value={Application.nativeApplicationVersion ?? "unknown"}
            onLongPress={
              sentryDebugToolsEnabled ? triggerSentryNativeCrash : undefined
            }
          />
          <SettingsRow
            label={t("settings:about.privacyLabel")}
            value="rollercoaster.dev/privacy"
            onPress={openPrivacyPolicy}
          />
        </SettingsSection>

        <Text style={styles.version}>{t("settings:about.builtWith")}</Text>
      </ScrollView>
    </View>
  );
}
