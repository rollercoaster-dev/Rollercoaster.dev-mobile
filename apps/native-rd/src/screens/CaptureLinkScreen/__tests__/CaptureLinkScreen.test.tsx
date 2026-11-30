import React from "react";
import { AccessibilityInfo, Alert, StyleSheet, TextInput } from "react-native";
import { usePreventRemove } from "@react-navigation/native";
import {
  renderWithProviders,
  screen,
  fireEvent,
  act,
  within,
} from "../../../__tests__/test-utils";
import { i18n } from "../../../i18n";
import { mockFontScale } from "../../../__tests__/fontScale";
import { CaptureLinkScreen } from "../CaptureLinkScreen";
import { createEvidence, EvidenceType } from "../../../db";
import { STRING_1000_MAX_LENGTH } from "../../../db/schema";

// Mock navigation
const mockGoBack = jest.fn();
const mockNavigate = jest.fn();
jest.mock("@react-navigation/native", () => {
  const actual = jest.requireActual("@react-navigation/native");
  return {
    ...actual,
    useNavigation: () => ({
      goBack: mockGoBack,
      navigate: mockNavigate,
      dispatch: jest.fn(),
    }),
    usePreventRemove: jest.fn(),
  };
});

// Mock createEvidence
jest.mock("../../../db", () => {
  const actual = jest.requireActual("../../../db");
  return {
    ...actual,
    createEvidence: jest.fn(),
  };
});

// Pin a distinctive inset so the test proves the screen merges the hook's
// value into the scroll content, not just that some padding exists.
const TAB_INSET = 123;
jest.mock("../../../navigation/useTabScreenContentInset", () => ({
  useTabScreenContentInset: () => ({ paddingBottom: TAB_INSET }),
}));

const mockCreateEvidence = createEvidence as jest.MockedFunction<
  typeof createEvidence
>;

const defaultRoute = {
  key: "CaptureLink-test",
  name: "CaptureLink" as const,
  params: { goalId: "goal_test_123" },
};

function renderScreen(params?: { goalId: string; stepId?: string }) {
  const route = {
    ...defaultRoute,
    params: params ?? defaultRoute.params,
  };
  return renderWithProviders(
    <CaptureLinkScreen route={route as any} navigation={{} as any} />,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockCreateEvidence.mockReturnValue({
    ok: true,
    value: { id: "evidence_test" },
  } as ReturnType<typeof createEvidence>);
});

describe("CaptureLinkScreen", () => {
  it("renders URL and caption input fields", () => {
    renderScreen();

    expect(screen.getByText(i18n.t("captureLink:title"))).toBeTruthy();
    expect(
      screen.getByLabelText(i18n.t("captureLink:urlInput.label")),
    ).toBeTruthy();
    expect(
      screen.getByLabelText(i18n.t("captureLink:captionInput.label")),
    ).toBeTruthy();
    expect(screen.getByText(i18n.t("captureLink:actions.save"))).toBeTruthy();
    expect(screen.getByText(i18n.t("common:actions.cancel"))).toBeTruthy();
  });

  // #565: at large Dynamic Type the inputs + preview card + buttons outgrow
  // the viewport. The actions must live inside a scroll container that keeps
  // taps alive with the keyboard up.
  it("renders Save and Cancel inside a scroll container that persists taps", () => {
    renderScreen();

    const scroll = screen.getByTestId("capture-link-scroll");
    expect(scroll.props.keyboardShouldPersistTaps).toBe("handled");

    const inside = within(scroll);
    expect(inside.getByTestId("capture-link-save")).toBeOnTheScreen();
    expect(inside.getByText(i18n.t("common:actions.cancel"))).toBeOnTheScreen();
  });

  it("pads the scroll content by the floating tab-bar inset", () => {
    renderScreen();

    const content = StyleSheet.flatten(
      screen.getByTestId("capture-link-scroll").props.contentContainerStyle,
    );
    expect(content.paddingBottom).toBe(TAB_INSET);
  });

  // #565: the URL input wires no onSubmitEditing/ref, so its return key can
  // only blur. Labelling it "next" promised focus advancement that never came.
  it("labels the URL input's return key as done", () => {
    renderScreen();

    expect(screen.getByTestId("capture-link-url").props.returnKeyType).toBe(
      "done",
    );
  });

  // The URL is stored verbatim in the 1000-character evidence `uri` column.
  // Uncapped, a longer paste passed validation and then failed to save with
  // a generic error.
  it("caps the URL input at what the uri column can store", () => {
    renderScreen();

    expect(screen.getByTestId("capture-link-url").props.maxLength).toBe(
      STRING_1000_MAX_LENGTH,
    );
  });

  it("shows validation error for empty URL on save", () => {
    renderScreen();

    fireEvent.press(screen.getByText(i18n.t("captureLink:actions.save")));

    expect(
      screen.getByText(i18n.t("captureLink:validation.urlRequired")),
    ).toBeTruthy();
    expect(mockCreateEvidence).not.toHaveBeenCalled();
  });

  it("shows validation error for invalid URL", () => {
    renderScreen();

    fireEvent.changeText(
      screen.getByLabelText(i18n.t("captureLink:urlInput.label")),
      "not-a-url",
    );
    fireEvent.press(screen.getByText(i18n.t("captureLink:actions.save")));

    expect(
      screen.getByText(i18n.t("captureLink:validation.urlInvalid")),
    ).toBeTruthy();
    expect(mockCreateEvidence).not.toHaveBeenCalled();
  });

  // #693: a failed save puts focus back on the field that needs the fix.
  // Relies on the RN jest TextInput mock (@react-native/jest-preset) sharing
  // one `focus` jest.fn across instances; `mock.contexts` (the `this` of each
  // call) says which field was focused. The isMockFunction guard fails loudly
  // if an RN upgrade changes that mock.
  it("moves focus to the URL field when save fails validation", () => {
    const focus = (TextInput.prototype as unknown as { focus: jest.Mock })
      .focus;
    expect(jest.isMockFunction(focus)).toBe(true);
    focus.mockClear();
    renderScreen();

    fireEvent.press(screen.getByText(i18n.t("captureLink:actions.save")));

    expect(focus).toHaveBeenCalledTimes(1);
    expect(focus.mock.contexts[0].props.testID).toBe("capture-link-url");
  });

  // #693: tapping Save again with the same problem re-renders nothing, so
  // the screen repeats the message or a screen-reader user hears silence.
  it("re-announces the error when Save fails again unchanged", () => {
    const announce = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => {});
    renderScreen();
    const message = i18n.t("captureLink:validation.urlRequired");

    fireEvent.press(screen.getByText(i18n.t("captureLink:actions.save")));
    fireEvent.press(screen.getByText(i18n.t("captureLink:actions.save")));

    expect(
      announce.mock.calls.filter(([text]) => text === message),
    ).toHaveLength(2);
    announce.mockRestore();
  });

  it("clears validation error when user types", () => {
    renderScreen();

    // Trigger the error first
    fireEvent.press(screen.getByText(i18n.t("captureLink:actions.save")));
    expect(
      screen.getByText(i18n.t("captureLink:validation.urlRequired")),
    ).toBeTruthy();

    // Start typing to clear error
    fireEvent.changeText(screen.getByTestId("capture-link-url"), "h");

    expect(
      screen.queryByText(i18n.t("captureLink:validation.urlRequired")),
    ).toBeNull();
    // The field's name drops the error too, once it is fixed.
    expect(
      screen.getByLabelText(i18n.t("captureLink:urlInput.label")),
    ).toBeOnTheScreen();
  });

  it("saves link evidence with goalId and navigates back", () => {
    renderScreen();

    fireEvent.changeText(
      screen.getByLabelText(i18n.t("captureLink:urlInput.label")),
      "https://example.com",
    );
    fireEvent.press(screen.getByText(i18n.t("captureLink:actions.save")));

    expect(mockCreateEvidence).toHaveBeenCalledWith({
      goalId: "goal_test_123",
      stepId: undefined,
      type: EvidenceType.link,
      uri: "https://example.com",
      description: undefined,
    });
    expect(mockGoBack).toHaveBeenCalled();
  });

  it("keeps a link when the database rejects its save", () => {
    const alert = jest
      .spyOn(Alert, "alert")
      .mockImplementation(() => undefined);
    mockCreateEvidence.mockReturnValueOnce({
      ok: false,
      error: new Error("write failed"),
    } as unknown as ReturnType<typeof createEvidence>);
    try {
      renderScreen();
      fireEvent.changeText(
        screen.getByTestId("capture-link-url"),
        "https://example.com",
      );
      fireEvent.press(screen.getByTestId("capture-link-save"));

      expect(mockGoBack).not.toHaveBeenCalled();
      expect(screen.getByTestId("capture-link-url").props.value).toBe(
        "https://example.com",
      );
      expect(alert).toHaveBeenCalledWith(
        i18n.t("captureLink:errors.couldNotSaveTitle"),
        i18n.t("captureLink:errors.couldNotSaveMessage"),
      );
    } finally {
      alert.mockRestore();
    }
  });

  it("saves link evidence with caption when provided", () => {
    renderScreen();

    fireEvent.changeText(
      screen.getByLabelText(i18n.t("captureLink:urlInput.label")),
      "https://example.com/article",
    );
    fireEvent.changeText(
      screen.getByLabelText(i18n.t("captureLink:captionInput.label")),
      "Great article",
    );
    fireEvent.press(screen.getByText(i18n.t("captureLink:actions.save")));

    expect(mockCreateEvidence).toHaveBeenCalledWith({
      goalId: "goal_test_123",
      stepId: undefined,
      type: EvidenceType.link,
      uri: "https://example.com/article",
      description: "Great article",
    });
  });

  it("saves with stepId when provided (goal-level evidence omits goalId)", () => {
    renderScreen({ goalId: "goal_test_123", stepId: "step_test_456" });

    fireEvent.changeText(
      screen.getByLabelText(i18n.t("captureLink:urlInput.label")),
      "https://example.com",
    );
    fireEvent.press(screen.getByText(i18n.t("captureLink:actions.save")));

    expect(mockCreateEvidence).toHaveBeenCalledWith({
      goalId: undefined,
      stepId: "step_test_456",
      type: EvidenceType.link,
      uri: "https://example.com",
      description: undefined,
    });
  });

  it("navigates back when Cancel is pressed", () => {
    renderScreen();

    fireEvent.press(screen.getByText(i18n.t("common:actions.cancel")));

    expect(mockGoBack).toHaveBeenCalled();
  });

  it("confirms Cancel on a partial link and retains it after Keep editing", () => {
    const alert = jest
      .spyOn(Alert, "alert")
      .mockImplementation(() => undefined);
    try {
      renderScreen();
      fireEvent.changeText(screen.getByTestId("capture-link-url"), "example");
      fireEvent.press(screen.getByText(i18n.t("common:actions.cancel")));

      expect(mockGoBack).not.toHaveBeenCalled();
      expect(usePreventRemove).toHaveBeenLastCalledWith(
        true,
        expect.any(Function),
      );
      const buttons = alert.mock.calls.at(-1)?.[2] ?? [];
      expect(buttons.map((button) => button.text)).toEqual([
        i18n.t("common:unsavedChanges.keep"),
        i18n.t("common:unsavedChanges.discard"),
      ]);
      act(() => buttons[0]?.onPress?.());
      expect(screen.getByTestId("capture-link-url").props.value).toBe(
        "example",
      );
      expect(mockGoBack).not.toHaveBeenCalled();
      fireEvent.press(screen.getByText(i18n.t("common:actions.cancel")));
      const secondButtons = alert.mock.calls.at(-1)?.[2] ?? [];
      expect(alert).toHaveBeenCalledTimes(2);
      act(() => secondButtons[1]?.onPress?.());
      expect(mockGoBack).toHaveBeenCalledTimes(1);
    } finally {
      alert.mockRestore();
    }
  });

  it("protects a caption-only link draft", () => {
    renderScreen();
    fireEvent.changeText(screen.getByTestId("capture-link-caption"), "Why");
    expect(usePreventRemove).toHaveBeenLastCalledWith(
      true,
      expect.any(Function),
    );
  });

  it("navigates back when back button is pressed", () => {
    renderScreen();

    fireEvent.press(screen.getByLabelText("Go back"));

    expect(mockGoBack).toHaveBeenCalled();
  });

  it("shows link preview when a valid URL is entered", () => {
    renderScreen();

    fireEvent.changeText(
      screen.getByLabelText(i18n.t("captureLink:urlInput.label")),
      "https://example.com/path",
    );

    expect(
      screen.getByLabelText(
        i18n.t("captureLink:preview.a11y", {
          url: "https://example.com/path",
        }),
      ),
    ).toBeTruthy();
  });

  it("does not show link preview for invalid URL", () => {
    renderScreen();

    fireEvent.changeText(
      screen.getByLabelText(i18n.t("captureLink:urlInput.label")),
      "not-a-url",
    );

    expect(screen.queryByLabelText(/Link preview:/)).toBeNull();
  });

  describe("URL preview at large type (#752)", () => {
    const previewUrl = () =>
      screen.getByLabelText(
        i18n.t("captureLink:preview.a11y", { url: "https://example.com" }),
      );
    const typeUrl = () =>
      fireEvent.changeText(
        screen.getByLabelText(i18n.t("captureLink:urlInput.label")),
        "https://example.com",
      );

    it("clamps the preview to two lines at default size", () => {
      renderScreen();
      typeUrl();
      expect(previewUrl().props.numberOfLines).toBe(2);
    });

    it("shows the whole pasted URL at large type", () => {
      mockFontScale(1.5);
      renderScreen();
      typeUrl();
      expect(previewUrl().props.numberOfLines).toBeUndefined();
    });
  });

  describe("pseudo locale", () => {
    afterEach(async () => {
      if (i18n.language !== "en") await i18n.changeLanguage("en");
    });

    // Representative spread: header (text), URL input label (a11y), save
    // button (text), and the cross-namespace Cancel button (text, common).
    // A reverted t() call on any of these surfaces shows up as plain English
    // under pseudo.
    it.each([
      { key: "captureLink:title", query: "text" },
      { key: "captureLink:urlInput.label", query: "label" },
      { key: "captureLink:actions.save", query: "text" },
      { key: "common:actions.cancel", query: "text" },
    ] as const)(
      "renders $key as bracketed copy under pseudo locale",
      async ({ key, query }) => {
        await i18n.changeLanguage("pseudo");
        renderScreen();
        const pseudo = i18n.t(key);
        expect(pseudo.startsWith("[")).toBe(true);
        const get = query === "text" ? screen.getByText : screen.getByLabelText;
        expect(get(pseudo)).toBeOnTheScreen();
      },
    );

    it("renders interpolated preview.a11y under pseudo locale", async () => {
      await i18n.changeLanguage("pseudo");
      renderScreen();
      fireEvent.changeText(
        screen.getByLabelText(i18n.t("captureLink:urlInput.label")),
        "https://example.com/path",
      );
      const pseudo = i18n.t("captureLink:preview.a11y", {
        url: "https://example.com/path",
      });
      expect(pseudo.startsWith("[")).toBe(true);
      expect(pseudo).toContain("https://example.com/path");
      expect(screen.getByLabelText(pseudo)).toBeOnTheScreen();
    });
  });
});
