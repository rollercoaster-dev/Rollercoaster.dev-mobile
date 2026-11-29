/**
 * Accessibility + behavior contract tests for FocusPillTabBar.
 *
 * The tab bar is the primary navigation surface — a regression here
 * breaks every screen-reader and motor-accessibility user. These tests
 * lock in the contracts called out in docs/accessibility-guidelines.md.
 */

import React from "react";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { renderWithProviders, screen, fireEvent } from "./test-utils";
import { i18n } from "../i18n";
import { composeTheme } from "../themes/compose";
import { FocusPillTabBar } from "../navigation/FocusPillTabBar";
import { AnimatedSheet } from "../components/AnimatedSheet";
import { mockFontScale } from "./fontScale";
import {
  expectAccessibleRole,
  expectAccessibleLabel,
  expectAccessibleState,
} from "./a11y-helpers";

jest.mock("../hooks/useAnimationPref", () => ({
  useAnimationPref: () => ({
    animationPref: "full",
    shouldAnimate: true,
    shouldReduceMotion: false,
    setAnimationPref: jest.fn(),
  }),
}));

interface MockTabBarOpts {
  activeIndex?: number;
}

function buildProps({ activeIndex = 0 }: MockTabBarOpts = {}) {
  const dispatch = jest.fn();
  const emit = jest.fn(() => ({ defaultPrevented: false }));
  const navigate = jest.fn();

  const routes = [
    { key: "GoalsTab-1", name: "GoalsTab" as const, params: undefined },
    { key: "BadgesTab-1", name: "BadgesTab" as const, params: undefined },
    { key: "SettingsTab-1", name: "SettingsTab" as const, params: undefined },
  ];

  // The component only reads a small subset of BottomTabBarProps; the
  // `unknown` cast acknowledges the partial shape without inviting `any`
  // into the surrounding code.
  const props = {
    state: {
      index: activeIndex,
      key: "tab",
      routes,
      routeNames: routes.map((r) => r.name),
      type: "tab",
      stale: false,
      history: [],
    },
    navigation: { dispatch, emit, navigate },
    descriptors: {},
    insets: { top: 0, right: 0, bottom: 0, left: 0 },
  } as unknown as BottomTabBarProps;

  return { props, dispatch, emit };
}

describe("FocusPillTabBar", () => {
  it("renders three tabs with role and label", () => {
    const { props } = buildProps();
    renderWithProviders(<FocusPillTabBar {...props} />);

    const goals = screen.getByTestId("tab-GoalsTab");
    const badges = screen.getByTestId("tab-BadgesTab");
    const settings = screen.getByTestId("tab-SettingsTab");

    expectAccessibleRole(goals, "tab");
    expectAccessibleLabel(goals, "Goals");
    expectAccessibleRole(badges, "tab");
    expectAccessibleLabel(badges, "Badges");
    expectAccessibleRole(settings, "tab");
    expectAccessibleLabel(settings, "Settings");
  });

  it("marks the active tab with selected state and labels every tab", () => {
    const { props } = buildProps({ activeIndex: 1 });
    renderWithProviders(<FocusPillTabBar {...props} />);

    expectAccessibleState(screen.getByTestId("tab-GoalsTab"), {
      selected: false,
    });
    expectAccessibleState(screen.getByTestId("tab-BadgesTab"), {
      selected: true,
    });
    expectAccessibleState(screen.getByTestId("tab-SettingsTab"), {
      selected: false,
    });

    // The active label rides the slide knob, which is decorative (hidden from
    // the a11y tree — each slot already exposes role/label/selected), so that
    // assertion opts into hidden elements.
    expect(
      screen.getByTestId("tab-slide-knob-label", {
        includeHiddenElements: true,
      }),
    ).toHaveTextContent("Badges");
    // Idle destinations keep a visible name too (#695), drawn in their slot.
    expect(screen.getByTestId("tab-GoalsTab-label")).toHaveTextContent("Goals");
    expect(screen.getByTestId("tab-SettingsTab-label")).toHaveTextContent(
      "Settings",
    );
    // The active slot leaves its label to the knob rather than drawing two.
    expect(screen.queryByTestId("tab-BadgesTab-label")).toBeNull();
  });

  it.each([
    { from: 0, to: "BadgesTab", testId: "tab-BadgesTab" },
    { from: 0, to: "SettingsTab", testId: "tab-SettingsTab" },
    { from: 2, to: "GoalsTab", testId: "tab-GoalsTab" },
    { from: 2, to: "BadgesTab", testId: "tab-BadgesTab" },
  ])(
    "pressing inactive $to dispatches navigate (from index $from)",
    ({ from, to, testId }) => {
      const { props, dispatch, emit } = buildProps({ activeIndex: from });
      renderWithProviders(<FocusPillTabBar {...props} />);

      fireEvent.press(screen.getByTestId(testId));

      expect(emit).toHaveBeenCalledWith(
        expect.objectContaining({ type: "tabPress", target: `${to}-1` }),
      );
      expect(dispatch).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "NAVIGATE",
          target: "tab",
          payload: expect.objectContaining({ name: to }),
        }),
      );
    },
  );

  it("pressing the already-active tab does not dispatch navigate", () => {
    const { props, dispatch } = buildProps({ activeIndex: 0 });
    renderWithProviders(<FocusPillTabBar {...props} />);

    fireEvent.press(screen.getByTestId("tab-GoalsTab"));

    // emit fires for tabPress, but navigate dispatch should not.
    const navigateCalls = dispatch.mock.calls.filter(
      ([action]) => action?.type === "NAVIGATE",
    );
    expect(navigateCalls).toHaveLength(0);
  });

  describe("slide knob colour through-line (D9)", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const unistylesMock = require("react-native-unistyles");

    const knobBg = (): string => {
      const knob = screen.getByTestId("tab-slide-knob", {
        includeHiddenElements: true,
      });
      const flat = Array.isArray(knob.props.style)
        ? Object.assign({}, ...knob.props.style.flat(Infinity).filter(Boolean))
        : knob.props.style;
      return flat.backgroundColor;
    };

    afterEach(() => {
      unistylesMock.useUnistyles.mockReturnValue({
        theme: unistylesMock.mockTheme,
      });
    });

    // Through-line themes carry a per-destination hue on the active knob.
    it.each([
      { activeIndex: 0, token: "accentYellow" },
      { activeIndex: 1, token: "accentMint" },
      { activeIndex: 2, token: "accentPurple" },
    ] as const)(
      "through-line theme: active knob uses $token",
      ({ activeIndex, token }) => {
        const theme = composeTheme("light", "default");
        unistylesMock.useUnistyles.mockReturnValue({ theme });
        const { props } = buildProps({ activeIndex });
        renderWithProviders(<FocusPillTabBar {...props} />);
        expect(knobBg()).toBe(theme.colors[token]);
      },
    );

    // Calm variants drop the through-line for one muted brandAccent fill,
    // identical for every destination.
    it.each([0, 1, 2])(
      "calm variant (dyslexia): knob uses brandAccent for slot %i",
      (activeIndex) => {
        const theme = composeTheme("light", "dyslexia");
        unistylesMock.useUnistyles.mockReturnValue({ theme });
        const { props } = buildProps({ activeIndex });
        renderWithProviders(<FocusPillTabBar {...props} />);
        expect(knobBg()).toBe(theme.chrome.brandAccentBg);
      },
    );
  });

  describe("bottom strip surface (#874)", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const unistylesMock = require("react-native-unistyles");

    afterEach(() => {
      unistylesMock.useUnistyles.mockReturnValue({
        theme: unistylesMock.mockTheme,
      });
    });

    // The strip fills the gesture-nav inset under the pill. It must mirror the
    // header band, not brandAccentBg, which is light lavender in Night Ride.
    it.each([
      ["light", "default"],
      ["dark", "default"],
      ["light", "highContrast"],
      ["light", "lowInfo"],
    ] as const)("%s-%s: strip uses the header band colour", (mode, variant) => {
      const theme = composeTheme(mode, variant);
      unistylesMock.useUnistyles.mockReturnValue({ theme });
      const { props } = buildProps();
      renderWithProviders(<FocusPillTabBar {...props} />);
      const strip = screen.getByTestId("tab-bar-strip");
      const flat = Object.assign(
        {},
        ...[strip.props.style].flat(Infinity).filter(Boolean),
      );
      expect(flat.backgroundColor).toBe(theme.chrome.screenHeaderBg);
      expect(flat.borderTopColor).toBe(theme.chrome.screenHeaderBorder);
    });
  });

  // The bar renders outside every screen, so a screen's sheet can't isolate it
  // on its own (#686).
  it("leaves the assistive-tech tree while any sheet is open", () => {
    const { props } = buildProps();
    const withSheet = (visible: boolean) => (
      <>
        <FocusPillTabBar {...props} />
        <AnimatedSheet
          visible={visible}
          onClose={jest.fn()}
          title="Sheet"
          closeLabel="Close"
        >
          {null}
        </AnimatedSheet>
      </>
    );
    const { rerender } = renderWithProviders(withSheet(false));
    expect(screen.getAllByRole("tab")).toHaveLength(3);

    rerender(withSheet(true));
    expect(screen.queryAllByRole("tab")).toHaveLength(0);

    rerender(withSheet(false));
    expect(screen.getAllByRole("tab")).toHaveLength(3);
  });

  // #746: at accessibility sizes the knob label clipped to "Bad…" / spilled
  // out of the pill. It now caps at the chrome scale and drops to icon-only.
  describe("large type", () => {
    it("caps the knob label at the chrome scale", () => {
      const { props } = buildProps();
      renderWithProviders(<FocusPillTabBar {...props} />);
      expect(
        screen.getByTestId("tab-slide-knob-label", {
          includeHiddenElements: true,
        }).props.maxFontSizeMultiplier,
      ).toBe(1.3);
    });

    it("renders the knob icon-only at accessibility sizes, keeping tab labels", () => {
      const { props } = buildProps({ activeIndex: 1 });
      renderWithProviders(<FocusPillTabBar {...props} />);
      mockFontScale(2.35);
      expect(
        screen.queryByTestId("tab-slide-knob-label", {
          includeHiddenElements: true,
        }),
      ).toBeNull();
      expectAccessibleLabel(screen.getByTestId("tab-BadgesTab"), "Badges");
    });

    it("drops idle slot labels at accessibility sizes, keeping tab labels", () => {
      const { props } = buildProps({ activeIndex: 1 });
      renderWithProviders(<FocusPillTabBar {...props} />);
      mockFontScale(2.35);
      expect(screen.queryByTestId("tab-GoalsTab-label")).toBeNull();
      expectAccessibleLabel(screen.getByTestId("tab-GoalsTab"), "Goals");
    });
  });

  describe("pseudo locale", () => {
    afterEach(async () => {
      if (i18n.language !== "en") await i18n.changeLanguage("en");
    });

    it.each([
      "common:navigation.tabs.goals",
      "common:navigation.tabs.badges",
      "common:navigation.tabs.settings",
    ] as const)("renders %s under pseudo locale", async (key) => {
      await i18n.changeLanguage("pseudo");
      const { props } = buildProps();
      renderWithProviders(<FocusPillTabBar {...props} />);
      const pseudo = i18n.t(key);
      expect(pseudo.startsWith("[")).toBe(true);
      expect(screen.getByLabelText(pseudo)).toBeOnTheScreen();
    });
  });
});
