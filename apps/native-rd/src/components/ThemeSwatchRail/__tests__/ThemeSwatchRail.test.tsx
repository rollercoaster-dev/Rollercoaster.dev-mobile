import React from "react";
import { ScrollView, View } from "react-native";
import {
  renderWithProviders,
  screen,
  fireEvent,
  act,
} from "../../../__tests__/test-utils";
import { themeOptions } from "../../../hooks/useTheme";
import type { ThemeName } from "../../../themes/compose";
import { i18n } from "../../../i18n";
import { themeA11yLabel } from "../../../i18n/labels";

import { ThemeSwatchRail } from "../ThemeSwatchRail";

const t = i18n.t.bind(i18n);
const themeLabelOf = (id: ThemeName) => themeA11yLabel(t, id);
const captionLabelOf = (id: ThemeName) => t(`common:theme.options.${id}.label`);
const captionDescriptionOf = (id: ThemeName) =>
  t(`common:theme.options.${id}.description`);
const groupLabel = () => t("common:theme.picker.groupLabel");

describe("ThemeSwatchRail", () => {
  it("renders one radio per theme option with descriptive labels", () => {
    renderWithProviders(
      <ThemeSwatchRail selectedThemeId="light-default" onSelect={jest.fn()} />,
    );
    const radios = screen.getAllByRole("radio");
    expect(radios.length).toBe(themeOptions.length);

    for (const option of themeOptions) {
      expect(screen.getByLabelText(themeLabelOf(option.id))).toBeOnTheScreen();
    }
  });

  it("marks only the selected theme as checked", () => {
    renderWithProviders(
      <ThemeSwatchRail selectedThemeId="dark-default" onSelect={jest.fn()} />,
    );
    const radios = screen.getAllByRole("radio");
    const checked = radios.filter(
      (r) => r.props.accessibilityState?.checked === true,
    );
    expect(checked.length).toBe(1);
    expect(checked[0].props.accessibilityLabel).toBe(
      themeLabelOf("dark-default"),
    );
  });

  it("calls onSelect with the correct theme ID when a swatch is pressed", () => {
    const onSelect = jest.fn();
    renderWithProviders(
      <ThemeSwatchRail selectedThemeId="light-default" onSelect={onSelect} />,
    );
    const target = themeOptions[2]; // Bold Ink
    fireEvent.press(screen.getByLabelText(themeLabelOf(target.id)));
    expect(onSelect).toHaveBeenCalledWith(target.id);
  });

  it('exposes the rail as accessibilityRole "radiogroup" with a localized label', () => {
    renderWithProviders(
      <ThemeSwatchRail selectedThemeId="light-default" onSelect={jest.fn()} />,
    );
    // Queried via label, not getByRole: the rail deliberately omits
    // `accessible` (so it doesn't swallow its radios) and RNTL's role query
    // only matches elements whose `accessible` prop is truthy.
    const rail = screen.getByLabelText(groupLabel());
    expect(rail.props.accessibilityRole).toBe("radiogroup");
  });

  // Regression guard for #500: the wrapper used to set `accessible={true}`
  // outside E2E mode, collapsing all 7 swatches into one VoiceOver node. The
  // component must now render the same tree either way — hence both cases.
  it.each([
    ["unset", undefined],
    ['"true"', "true"],
  ])(
    "keeps every swatch individually reachable with EXPO_PUBLIC_E2E_MODE %s",
    (_name, value) => {
      const original = process.env.EXPO_PUBLIC_E2E_MODE;
      if (value === undefined) {
        delete process.env.EXPO_PUBLIC_E2E_MODE;
      } else {
        process.env.EXPO_PUBLIC_E2E_MODE = value;
      }
      try {
        renderWithProviders(
          <ThemeSwatchRail
            selectedThemeId="light-default"
            onSelect={jest.fn()}
          />,
        );
        expect(screen.getAllByRole("radio")).toHaveLength(themeOptions.length);
        for (const option of themeOptions) {
          expect(
            screen.getByLabelText(themeLabelOf(option.id)),
          ).toBeOnTheScreen();
        }
      } finally {
        if (original === undefined) {
          delete process.env.EXPO_PUBLIC_E2E_MODE;
        } else {
          process.env.EXPO_PUBLIC_E2E_MODE = original;
        }
      }
    },
  );

  // Regression guard: the swatches used to sit in a horizontal ScrollView with
  // no scroll indicator, hiding the 7th theme. The options must stay in a
  // plain stacked list so every one is on screen on every device.
  it("lists every option without a horizontal scroller", () => {
    renderWithProviders(
      <ThemeSwatchRail selectedThemeId="light-default" onSelect={jest.fn()} />,
    );
    expect(screen.UNSAFE_queryAllByType(ScrollView)).toHaveLength(0);
  });

  // #690: a first-time user must be able to find the reading / contrast
  // option before picking it, so every row shows its name and benefit, not
  // just the selected one.
  it("shows every theme's name and benefit before it is selected", () => {
    renderWithProviders(
      <ThemeSwatchRail selectedThemeId="light-default" onSelect={jest.fn()} />,
    );
    for (const option of themeOptions) {
      expect(screen.getByText(captionLabelOf(option.id))).toBeOnTheScreen();
      expect(
        screen.getByText(captionDescriptionOf(option.id)),
      ).toBeOnTheScreen();
    }
  });

  it("renders the ✓ overlay on exactly the selected swatch", () => {
    renderWithProviders(
      <ThemeSwatchRail selectedThemeId="dark-default" onSelect={jest.fn()} />,
    );
    expect(screen.getAllByText("✓")).toHaveLength(1);
  });

  it("puts the selected-theme handle on the selected row's name", () => {
    const { rerender } = renderWithProviders(
      <ThemeSwatchRail selectedThemeId="light-default" onSelect={jest.fn()} />,
    );
    expect(screen.getByTestId("selected-theme")).toHaveTextContent(
      captionLabelOf("light-default"),
    );

    rerender(
      <ThemeSwatchRail selectedThemeId="dark-default" onSelect={jest.fn()} />,
    );
    expect(screen.getAllByTestId("selected-theme")).toHaveLength(1);
    expect(screen.getByTestId("selected-theme")).toHaveTextContent(
      captionLabelOf("dark-default"),
    );
  });

  describe("pseudo locale (proves the group label is routed through i18n)", () => {
    afterEach(async () => {
      if (i18n.language !== "en") {
        await act(async () => {
          await i18n.changeLanguage("en");
        });
      }
    });

    it("renders the radiogroup label as bracketed pseudo copy", async () => {
      await act(async () => {
        await i18n.changeLanguage("pseudo");
      });
      renderWithProviders(
        <ThemeSwatchRail
          selectedThemeId="light-default"
          onSelect={jest.fn()}
        />,
      );
      const label = i18n.t("common:theme.picker.groupLabel");
      expect(label.startsWith("[")).toBe(true);
      expect(screen.getByLabelText(label)).toBeOnTheScreen();
    });
  });

  // Previewing a theme applies it app-wide, including to this list. Rows sized
  // from the active theme grew under Warm Studio / Loud & Clear and moved the
  // next row out from under the finger (#875).
  describe("row type metrics stay fixed while previewing (#875)", () => {
    // Build the stylesheet with the given theme active: swap the unistyles
    // mock's create() for one that feeds the factory that theme.
    const stylesUnder = (variant: "dyslexia" | "lowVision") => {
      const unistyles = jest.requireMock("react-native-unistyles") as {
        StyleSheet: { create: (fn: unknown) => unknown };
      };
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { composeTheme } = require("../../../themes/compose");
      const active = composeTheme("light", variant);
      const original = unistyles.StyleSheet.create;
      let styles: Record<string, Record<string, unknown>> = {};
      jest.isolateModules(() => {
        unistyles.StyleSheet.create = (fn) =>
          (fn as (t: unknown) => unknown)(active);
        try {
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          styles = require("../ThemeSwatchRail.styles").styles;
        } finally {
          unistyles.StyleSheet.create = original;
        }
      });
      return styles;
    };

    it.each(["dyslexia", "lowVision"] as const)(
      "%s active: name and description use the default theme's type",
      (variant) => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { themes } = require("../../../themes/compose");
        const base = themes["light-default"];
        const styles = stylesUnder(variant);
        expect(styles.label).toMatchObject({
          fontSize: base.size.md,
          lineHeight: base.lineHeight.md,
          fontFamily: base.fontFamily.body,
        });
        expect(styles.description).toMatchObject({
          fontSize: base.size.sm,
          lineHeight: base.lineHeight.sm,
          fontFamily: base.fontFamily.body,
        });
      },
    );
  });

  // A previewed theme can grow the header/intro above the list; the rail
  // reports how far the tapped row moved so the parent can scroll it back.
  describe("tapped row anchoring (#875)", () => {
    let rafSpy: jest.SpyInstance;
    beforeEach(() => {
      rafSpy = jest
        .spyOn(global, "requestAnimationFrame")
        .mockImplementation((cb) => {
          cb(0);
          return 0;
        });
    });
    afterEach(() => rafSpy.mockRestore());

    it("selects the theme and reports the row's on-screen move", () => {
      const ys = [1245, 1395];
      // Rows are host Views; RN's jest preset stubs their measure methods on
      // the View prototype.
      const measureSpy = jest
        .spyOn(
          View.prototype as unknown as {
            measureInWindow: (
              cb: (x: number, y: number, w: number, h: number) => void,
            ) => void;
          },
          "measureInWindow",
        )
        .mockImplementation((cb) => cb(0, ys.shift() ?? 0, 0, 0));
      const onSelect = jest.fn();
      const onRowShift = jest.fn();
      renderWithProviders(
        <ThemeSwatchRail
          selectedThemeId="light-default"
          onSelect={onSelect}
          onRowShift={onRowShift}
        />,
      );
      fireEvent.press(screen.getByTestId("theme-swatch-light-dyslexia"));
      expect(onSelect).toHaveBeenCalledWith("light-dyslexia");
      expect(onRowShift).toHaveBeenCalledWith(150);
      // Measured before selecting, so the "before" is the pre-theme position.
      expect(onSelect.mock.invocationCallOrder[0]).toBeLessThan(
        onRowShift.mock.invocationCallOrder[0],
      );
      measureSpy.mockRestore();
    });
  });
});
