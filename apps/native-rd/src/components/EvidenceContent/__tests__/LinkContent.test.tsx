import React from "react";
import { render, screen } from "@testing-library/react-native";
import { LinkContent } from "../LinkContent";
import { mockFontScale } from "../../../__tests__/fontScale";

jest.mock("../../../utils/evidenceViewers", () => ({
  openLinkInBrowser: jest.fn(() => Promise.resolve()),
}));

const URI = "https://example.com/a/very/long/path/to/the/article";

describe("LinkContent at large type (#752)", () => {
  it("clamps the title and URL in a fixed card at default size", () => {
    render(<LinkContent uri={URI} description="Useful article" />);
    expect(screen.getByText("Useful article").props.numberOfLines).toBe(3);
    expect(screen.getByText(URI).props.numberOfLines).toBe(3);
    expect(screen.getByTestId("link-content").type).toBe("View");
  });

  it("shows the whole title and URL in a scrolling card at large type", () => {
    mockFontScale(1.5);
    render(<LinkContent uri={URI} description="Useful article" />);
    expect(
      screen.getByText("Useful article").props.numberOfLines,
    ).toBeUndefined();
    expect(screen.getByText(URI).props.numberOfLines).toBeUndefined();
    expect(screen.getByTestId("link-content").type).toBe("RCTScrollView");
  });
});
