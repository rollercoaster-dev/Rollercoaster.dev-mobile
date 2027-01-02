import React from "react";
import { render, screen } from "@testing-library/react-native";

import { PhotoContent } from "../PhotoContent";
import { i18n } from "../../../i18n";
import { mockFontScale } from "../../../__tests__/fontScale";

describe("PhotoContent", () => {
  it("renders the load-failure text from the common namespace when uri is null", () => {
    render(<PhotoContent uri={null} />);
    expect(
      screen.getByText(i18n.t("common:evidenceContent.errors.imageLoadFailed")),
    ).toBeTruthy();
  });

  describe("pseudo locale (proves i18n routing)", () => {
    afterEach(async () => {
      if (i18n.language !== "en") await i18n.changeLanguage("en");
    });

    it("renders the load-failure text as bracketed pseudo copy", async () => {
      await i18n.changeLanguage("pseudo");
      render(<PhotoContent uri={null} />);
      const failed = i18n.t("common:evidenceContent.errors.imageLoadFailed");
      expect(failed.startsWith("[")).toBe(true);
      expect(screen.getByText(failed)).toBeTruthy();
    });
  });

  describe("caption at large type (#752)", () => {
    it("clamps the caption to two lines at default size", () => {
      render(<PhotoContent uri={null} description="Before the repaint" />);
      expect(screen.getByText("Before the repaint").props.numberOfLines).toBe(
        2,
      );
      expect(screen.queryByTestId("photo-caption-scroll")).toBeNull();
    });

    it("shows the whole caption in a capped scrolling strip at large type", () => {
      mockFontScale(1.5);
      render(<PhotoContent uri={null} description="Before the repaint" />);
      expect(
        screen.getByText("Before the repaint").props.numberOfLines,
      ).toBeUndefined();
      expect(screen.getByTestId("photo-caption-scroll")).toBeTruthy();
    });
  });
});
