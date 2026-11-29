import React from "react";
import {
  renderWithProviders,
  screen,
  fireEvent,
} from "../../../__tests__/test-utils";
import { mockFontScale } from "../../../__tests__/fontScale";

import { SettingsRow } from "../SettingsRow";

// Mock Switch's internal RN module to avoid ESM parse errors in test-renderer.
// Same pattern used in SettingsScreen tests for ScrollView/ActivityIndicator.
jest.mock("react-native/Libraries/Components/Switch/Switch", () => {
  const mockReact = require("react");
  const { View: MockView } = require("react-native");
  const MockSwitch = (props: Record<string, unknown>) =>
    mockReact.createElement(MockView, {
      testID: "mock-switch",
      accessible: true,
      accessibilityRole: "switch",
      accessibilityLabel: props.accessibilityLabel,
      accessibilityState: { checked: props.value },
      onValueChange: props.onValueChange,
    });
  return { __esModule: true, default: MockSwitch };
});

describe("SettingsRow", () => {
  describe("rendering modes", () => {
    it("renders as a plain View when no onPress or toggle is provided", () => {
      renderWithProviders(<SettingsRow label="Language" />);
      expect(screen.getByText("Language")).toBeOnTheScreen();
      expect(screen.queryByRole("button")).toBeNull();
    });

    it("renders as a Pressable with onPress", () => {
      const onPress = jest.fn();
      renderWithProviders(<SettingsRow label="Account" onPress={onPress} />);
      fireEvent.press(screen.getByRole("button", { name: "Account" }));
      expect(onPress).toHaveBeenCalledTimes(1);
    });

    it("renders a Switch when toggle is provided", () => {
      renderWithProviders(
        <SettingsRow
          label="Notifications"
          toggle={{ value: false, onValueChange: jest.fn() }}
        />,
      );
      expect(screen.getByRole("switch")).toBeOnTheScreen();
    });
  });

  it('has accessibilityRole "button" only when onPress is provided', () => {
    const { unmount } = renderWithProviders(
      <SettingsRow label="Theme" onPress={() => {}} />,
    );
    expect(screen.getByRole("button")).toBeOnTheScreen();
    unmount();

    renderWithProviders(<SettingsRow label="Theme" />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows chevron for pressable non-toggle rows", () => {
    renderWithProviders(<SettingsRow label="About" onPress={() => {}} />);
    expect(screen.getByText("›")).toBeOnTheScreen();
  });

  it("does not show chevron when toggle is provided", () => {
    renderWithProviders(
      <SettingsRow
        label="Dark Mode"
        toggle={{ value: true, onValueChange: jest.fn() }}
      />,
    );
    expect(screen.queryByText("›")).toBeNull();
  });

  it("fires toggle.onValueChange when switch is toggled", () => {
    const onValueChange = jest.fn();
    renderWithProviders(
      <SettingsRow
        label="Notifications"
        toggle={{ value: false, onValueChange }}
      />,
    );
    fireEvent(screen.getByRole("switch"), "onValueChange", true);
    expect(onValueChange).toHaveBeenCalledWith(true);
  });

  it("fires onLongPress when long-pressed", () => {
    const onLongPress = jest.fn();
    renderWithProviders(
      <SettingsRow label="Version" onLongPress={onLongPress} />,
    );
    fireEvent(screen.getByRole("button", { name: "Version" }), "longPress");
    expect(onLongPress).toHaveBeenCalledTimes(1);
  });

  it("renders as a Pressable when only onLongPress is provided", () => {
    renderWithProviders(<SettingsRow label="Version" onLongPress={() => {}} />);
    expect(screen.getByRole("button", { name: "Version" })).toBeOnTheScreen();
  });

  it("exposes long press as an accessibility action", () => {
    const onLongPress = jest.fn();
    renderWithProviders(
      <SettingsRow label="Version" onLongPress={onLongPress} />,
    );
    const button = screen.getByRole("button", { name: "Version" });

    expect(button.props.accessibilityActions).toEqual([
      { name: "longpress", label: "Long press" },
    ]);
    fireEvent(button, "accessibilityAction", {
      nativeEvent: { actionName: "longpress" },
    });
    expect(onLongPress).toHaveBeenCalledTimes(1);
  });

  describe("radio role (opt-in)", () => {
    it('exposes accessibilityRole "radio" with checked state when selected', () => {
      renderWithProviders(
        <SettingsRow
          label="Compact"
          accessibilityRole="radio"
          checked
          onPress={() => {}}
        />,
      );
      const radio = screen.getByRole("radio", { name: "Compact" });
      expect(radio.props.accessibilityState).toEqual({ checked: true });
    });

    it("reports checked false for an unselected radio row", () => {
      renderWithProviders(
        <SettingsRow
          label="Default"
          accessibilityRole="radio"
          checked={false}
          onPress={() => {}}
        />,
      );
      const radio = screen.getByRole("radio", { name: "Default" });
      expect(radio.props.accessibilityState).toEqual({ checked: false });
    });

    // Radio rows select in place; a chevron would promise a new screen (#876).
    it("shows no chevron on a pressable radio row", () => {
      renderWithProviders(
        <SettingsRow
          label="Compact"
          accessibilityRole="radio"
          checked
          onPress={jest.fn()}
        />,
      );
      expect(screen.getByRole("radio", { name: "Compact" })).toBeOnTheScreen();
      expect(screen.queryByText("›")).toBeNull();
    });

    it("defaults checked to false when a radio row omits the prop", () => {
      renderWithProviders(
        <SettingsRow
          label="Comfortable"
          accessibilityRole="radio"
          onPress={() => {}}
        />,
      );
      const radio = screen.getByRole("radio", { name: "Comfortable" });
      expect(radio.props.accessibilityState).toEqual({ checked: false });
    });

    it('still renders as a "button" when accessibilityRole is omitted', () => {
      renderWithProviders(<SettingsRow label="Account" onPress={() => {}} />);
      expect(screen.getByRole("button", { name: "Account" })).toBeOnTheScreen();
      expect(screen.queryByRole("radio")).toBeNull();
    });
  });

  describe("accessible name override", () => {
    it("uses label as the accessible name when accessibilityLabel is unset", () => {
      renderWithProviders(<SettingsRow label="Account" onPress={() => {}} />);
      expect(
        screen.getByRole("button", { name: "Account" }).props
          .accessibilityLabel,
      ).toBe("Account");
    });

    it("uses accessibilityLabel as the accessible name while the visible text stays label", () => {
      renderWithProviders(
        <SettingsRow
          label="Compact"
          accessibilityLabel="Compact. Tighter spacing (0.75×)"
          accessibilityRole="radio"
          checked
          onPress={() => {}}
        />,
      );
      const radio = screen.getByRole("radio", {
        name: "Compact. Tighter spacing (0.75×)",
      });
      expect(radio.props.accessibilityLabel).toBe(
        "Compact. Tighter spacing (0.75×)",
      );
      // Visible copy is unchanged — only the accessible name is composed.
      expect(screen.getByText("Compact")).toBeOnTheScreen();
    });

    it("applies the override to the toggle Switch too", () => {
      renderWithProviders(
        <SettingsRow
          label="Reduce motion"
          accessibilityLabel="Reduce motion. Disables screen transitions"
          toggle={{ value: true, onValueChange: jest.fn() }}
        />,
      );
      expect(screen.getByRole("switch").props.accessibilityLabel).toBe(
        "Reduce motion. Disables screen transitions",
      );
    });

    it("falls back to label on the Switch when no override is passed", () => {
      renderWithProviders(
        <SettingsRow
          label="Reduce motion"
          toggle={{ value: false, onValueChange: jest.fn() }}
        />,
      );
      expect(screen.getByRole("switch").props.accessibilityLabel).toBe(
        "Reduce motion",
      );
    });
  });

  it("renders value text only when value prop is provided", () => {
    const { unmount } = renderWithProviders(
      <SettingsRow label="Version" value="1.2.3" />,
    );
    expect(screen.getByText("1.2.3")).toBeOnTheScreen();
    unmount();

    renderWithProviders(<SettingsRow label="Version" />);
    expect(screen.queryByText("1.2.3")).toBeNull();
  });

  // #753: at large type the value beside the label squeezed "Compact" to one
  // letter per line; the value stacks under the label instead.
  it.each([
    { fontScale: 1, stacked: false },
    { fontScale: 1.3, stacked: true },
  ])(
    "stacks label and value at fontScale $fontScale: $stacked",
    ({ fontScale, stacked }) => {
      renderWithProviders(
        <SettingsRow
          label="Compact"
          value="Tighter spacing"
          onPress={() => {}}
        />,
      );
      mockFontScale(fontScale);
      expect(screen.queryByTestId("settings-row-stack") !== null).toBe(stacked);
      expect(screen.getByText("Tighter spacing")).toBeOnTheScreen();
    },
  );
});
