import React from "react";
import {
  renderWithProviders,
  screen,
  fireEvent,
  within,
} from "../../../__tests__/test-utils";
import { i18n } from "../../../i18n";
import { TimelineStep } from "../TimelineStep";
import type { TimelineStepChild } from "../TimelineStep";
import type { EvidenceItemData } from "../../../types/evidence";
import { StyleSheet } from "react-native";
import { mockFontScale } from "../../../__tests__/fontScale";

const baseStep = {
  id: "step-1",
  title: "Read the docs",
  status: "in-progress" as const,
  evidenceCount: 2,
};

const evidence: EvidenceItemData[] = [
  { id: "ev-1", type: "photo", label: "Progress photo" },
  { id: "ev-2", type: "link", label: "Useful article" },
];

const baseProps = {
  step: baseStep,
  stepIndex: 0,
  evidence,
  onNodePress: jest.fn(),
  onEvidencePress: jest.fn(),
};

describe("TimelineStep", () => {
  beforeEach(() => jest.clearAllMocks());

  it("renders step title and state word", () => {
    renderWithProviders(<TimelineStep {...baseProps} />);
    expect(screen.getByText("Read the docs")).toBeOnTheScreen();
    expect(screen.getByText("Working")).toBeOnTheScreen();
  });

  it.each([
    { status: "completed" as const, label: "Done" },
    { status: "in-progress" as const, label: "Working" },
    { status: "pending" as const, label: "Up next" },
    { status: "paused" as const, label: "Set aside" },
  ])('shows "$label" for $status status', ({ status, label }) => {
    renderWithProviders(
      <TimelineStep {...baseProps} step={{ ...baseStep, status }} />,
    );
    expect(screen.getByText(label)).toBeOnTheScreen();
  });

  it("evidence section is collapsed by default", () => {
    renderWithProviders(<TimelineStep {...baseProps} />);
    expect(screen.queryByText("Progress photo")).not.toBeOnTheScreen();
  });

  it("expands evidence on header tap", () => {
    renderWithProviders(<TimelineStep {...baseProps} />);
    fireEvent.press(screen.getByLabelText("Read the docs, Working"));
    // Positive control for the testID the empty-state tests assert absent.
    expect(
      screen.getByTestId("timeline-evidence-section-step-1"),
    ).toBeOnTheScreen();
    expect(screen.getByText("Progress photo")).toBeOnTheScreen();
    expect(screen.getByText("Useful article")).toBeOnTheScreen();
  });

  it("collapses evidence on second header tap", () => {
    renderWithProviders(<TimelineStep {...baseProps} />);
    const header = screen.getByLabelText("Read the docs, Working");
    fireEvent.press(header);
    expect(screen.getByText("Progress photo")).toBeOnTheScreen();
    fireEvent.press(header);
    expect(screen.queryByText("Progress photo")).not.toBeOnTheScreen();
  });

  it("renders no evidence section at all when a step has none", () => {
    renderWithProviders(<TimelineStep {...baseProps} evidence={[]} />);
    fireEvent.press(screen.getByLabelText("Read the docs, Working"));
    expect(screen.queryByText("No evidence yet")).toBeNull();
    expect(screen.queryByTestId("timeline-evidence-section-step-1")).toBeNull();
  });

  it("header advertises no disclosure when a step has no evidence", () => {
    renderWithProviders(<TimelineStep {...baseProps} evidence={[]} />);
    const header = screen.getByLabelText("Read the docs, Working");
    // Nothing to expand → not a button, no `expanded` to announce, no chevron.
    expect(header.props.accessibilityRole).toBe("text");
    expect(header.props.accessibilityState?.expanded).toBeUndefined();
    expect(screen.queryByText("▼")).toBeNull();
  });

  it("header is a disclosure button when a step has evidence", () => {
    renderWithProviders(<TimelineStep {...baseProps} />);
    const header = screen.getByLabelText("Read the docs, Working");
    expect(header.props.accessibilityRole).toBe("button");
    expect(header.props.accessibilityState.expanded).toBe(false);
    fireEvent.press(header);
    expect(
      screen.getByLabelText("Read the docs, Working").props.accessibilityState
        .expanded,
    ).toBe(true);
  });

  it("calls onNodePress with the step's own id when node is tapped", () => {
    const onNodePress = jest.fn();
    renderWithProviders(
      <TimelineStep {...baseProps} stepIndex={2} onNodePress={onNodePress} />,
    );
    fireEvent.press(screen.getByLabelText("Go to step 3: Read the docs"));
    expect(onNodePress).toHaveBeenCalledWith("step-1");
  });

  it("calls onEvidencePress with evidence id when an evidence card is tapped", () => {
    const onEvidencePress = jest.fn();
    renderWithProviders(
      <TimelineStep {...baseProps} onEvidencePress={onEvidencePress} />,
    );
    fireEvent.press(screen.getByLabelText("Read the docs, Working"));
    fireEvent.press(screen.getByLabelText("photo evidence: Progress photo"));
    expect(onEvidencePress).toHaveBeenCalledWith("ev-1");
    expect(onEvidencePress).toHaveBeenCalledTimes(1);
  });

  describe("metadata band + state word", () => {
    // E — the header word reads from stepStateColorMap, and since #453 it reads
    // the map's `stateWordI18nKey` (timelineJourney:step.stateWord.*, the
    // prototype vocabulary) rather than its `badgeI18nKey`
    // (common:stepCard.status.*, which StepCard and the Focus surfaces still
    // speak). Asserting the shared field's word is *absent* is the point: it is
    // what makes a silent repoint of `badgeI18nKey` — the change that would drag
    // StepCard's words back onto the timeline — fail here.
    it.each([
      { status: "completed" as const, word: "Done", sharedWord: "Completed" },
      {
        status: "in-progress" as const,
        word: "Working",
        sharedWord: "In Progress",
      },
      { status: "pending" as const, word: "Up next", sharedWord: "Pending" },
      { status: "paused" as const, word: "Set aside", sharedWord: "Paused" },
    ])(
      "renders the #453 state word ($word), not the shared StepCard word ($sharedWord)",
      ({ status, word, sharedWord }) => {
        renderWithProviders(
          <TimelineStep {...baseProps} step={{ ...baseStep, status }} />,
        );
        expect(screen.getByText(word)).toBeOnTheScreen();
        expect(screen.queryByText(sharedWord)).toBeNull();
      },
    );

    // #406's original guard, still live: the word must not come from the legacy
    // StatusBadge group either (timelineJourney:step.status.* — "Done" / "Active"
    // / "Pending"). `completed` can no longer demonstrate this — #453's word for
    // it is also "Done" — so the two states whose vocabularies still differ
    // carry the assertion.
    it.each([
      { status: "in-progress" as const, legacyWord: "Active" },
      { status: "pending" as const, legacyWord: "Pending" },
    ])(
      "does not render the legacy StatusBadge word ($legacyWord) for $status",
      ({ status, legacyWord }) => {
        renderWithProviders(
          <TimelineStep {...baseProps} step={{ ...baseStep, status }} />,
        );
        expect(screen.queryByText(legacyWord)).toBeNull();
      },
    );

    it("renders the C 'after' line when afterStep is set, never 'blocked by'", () => {
      renderWithProviders(
        <TimelineStep
          {...baseProps}
          step={{ ...baseStep, afterStep: "Gather materials" }}
        />,
      );
      expect(screen.getByText("after Gather materials")).toBeOnTheScreen();
      expect(screen.queryByText(/blocked by/i)).toBeNull();
    });

    it("renders the C 'waiting on' line with the expected date, never 'blocked by'", () => {
      renderWithProviders(
        <TimelineStep
          {...baseProps}
          step={{
            ...baseStep,
            waitingOn: { who: "city inspector", expected: "Jun 24" },
          }}
        />,
      );
      expect(
        screen.getByText("waiting on city inspector · expected Jun 24"),
      ).toBeOnTheScreen();
      expect(screen.queryByText(/blocked by/i)).toBeNull();
    });

    it("reads a passed expected date in the past tense, never as overdue (#571)", () => {
      renderWithProviders(
        <TimelineStep
          {...baseProps}
          step={{
            ...baseStep,
            waitingOn: {
              who: "city inspector",
              expected: "Jun 24",
              isPast: true,
            },
          }}
        />,
      );
      expect(
        screen.getByText("waiting on city inspector · was expected Jun 24"),
      ).toBeOnTheScreen();
      // The present-tense line is gone, and nothing urgent replaced it.
      expect(
        screen.queryByText("waiting on city inspector · expected Jun 24"),
      ).toBeNull();
      expect(screen.queryByText(/overdue|late/i)).toBeNull();
    });

    it.each([{ isPast: false }, { isPast: undefined }])(
      "keeps the present tense when isPast is $isPast (#571)",
      ({ isPast }) => {
        renderWithProviders(
          <TimelineStep
            {...baseProps}
            step={{
              ...baseStep,
              waitingOn: { who: "city inspector", expected: "Jun 24", isPast },
            }}
          />,
        );
        expect(
          screen.getByText("waiting on city inspector · expected Jun 24"),
        ).toBeOnTheScreen();
        expect(screen.queryByText(/was expected/)).toBeNull();
      },
    );

    it("omits the C line when no dependency prop is set", () => {
      renderWithProviders(
        <TimelineStep
          {...baseProps}
          step={{ ...baseStep, dueDate: "2026-07-15" }}
        />,
      );
      expect(screen.queryByText(/^waiting on/)).toBeNull();
      expect(screen.queryByText(/^after /)).toBeNull();
    });

    it("renders the B 'due' line when dueDate is set, never 'overdue'", () => {
      renderWithProviders(
        <TimelineStep
          {...baseProps}
          step={{ ...baseStep, dueDate: "2026-07-15" }}
        />,
      );
      expect(screen.getByText("due 2026-07-15")).toBeOnTheScreen();
      expect(screen.queryByText(/overdue/i)).toBeNull();
    });

    it("omits the B line when dueDate is absent", () => {
      renderWithProviders(
        <TimelineStep
          {...baseProps}
          step={{ ...baseStep, afterStep: "Gather materials" }}
        />,
      );
      expect(screen.queryByText(/^due /)).toBeNull();
    });

    it("renders the band always-visible, without expanding the step", () => {
      renderWithProviders(
        <TimelineStep
          {...baseProps}
          step={{
            ...baseStep,
            afterStep: "Gather materials",
            dueDate: "2026-07-15",
          }}
        />,
      );
      // The evidence drawer stays collapsed by default…
      expect(screen.queryByText("Progress photo")).toBeNull();
      // …yet both band lines are present without any tap.
      expect(screen.getByText("after Gather materials")).toBeOnTheScreen();
      expect(screen.getByText("due 2026-07-15")).toBeOnTheScreen();
    });

    it("renders child rows with no C/B band (OQ-2)", () => {
      const children: TimelineStepChild[] = [
        {
          id: "c1",
          title: "First child",
          status: "completed",
          evidence: [{ id: "ce1", type: "link", label: "Child link" }],
        },
        { id: "c2", title: "Second child", status: "pending", evidence: [] },
      ];
      renderWithProviders(<TimelineStep {...baseProps} subSteps={children} />);
      // TimelineStepChild carries no afterStep/waitingOn/dueDate, and ChildRow
      // never renders the MetadataBand — so no band text appears on a child row,
      // even on a child that has evidence. (Children keep their pre-existing
      // #293 evidence drawer; its collapse/expand behavior is covered by the
      // "sub-spine (children)" block below.)
      expect(screen.queryByText(/^after /)).toBeNull();
      expect(screen.queryByText(/^waiting on/)).toBeNull();
      expect(screen.queryByText(/^due /)).toBeNull();
    });

    // The band's connective copy ("after …", "waiting on … · expected …",
    // "due …") used to be literal English wrapped around localized dates, so a
    // German user would have read English fragments the moment the DB columns
    // were populated. Pseudo is the regression net: an un-localized fragment
    // shows as plain English next to bracketed copy.
    describe("pseudo locale", () => {
      afterEach(async () => {
        if (i18n.language !== "en") await i18n.changeLanguage("en");
      });

      it.each([
        {
          line: "after",
          step: { afterStep: "Gather materials" },
          key: "timelineJourney:step.metadata.after",
          values: { title: "Gather materials" },
        },
        {
          line: "waitingOn",
          step: { waitingOn: { who: "city inspector" } },
          key: "timelineJourney:step.metadata.waitingOn",
          values: { who: "city inspector" },
        },
        {
          line: "waitingOnExpected",
          step: { waitingOn: { who: "city inspector", expected: "Jun 24" } },
          key: "timelineJourney:step.metadata.waitingOnExpected",
          values: { who: "city inspector", date: "Jun 24" },
        },
        {
          line: "wasExpected",
          step: {
            waitingOn: {
              who: "city inspector",
              expected: "Jun 24",
              isPast: true,
            },
          },
          key: "timelineJourney:step.metadata.wasExpected",
          values: { who: "city inspector", date: "Jun 24" },
        },
        {
          line: "due",
          step: { dueDate: "2026-07-15" },
          key: "timelineJourney:step.metadata.due",
          values: { date: "2026-07-15" },
        },
      ] as const)(
        "renders the $line line as bracketed copy under pseudo locale",
        async ({ step, key, values }) => {
          await i18n.changeLanguage("pseudo");
          renderWithProviders(
            <TimelineStep {...baseProps} step={{ ...baseStep, ...step }} />,
          );
          const pseudo = i18n.t(key, values);
          expect(pseudo.startsWith("[")).toBe(true);
          expect(screen.getByText(pseudo)).toBeOnTheScreen();
        },
      );
    });
  });

  describe("sub-spine (children)", () => {
    const subSteps: TimelineStepChild[] = [
      {
        id: "c1",
        title: "First child",
        status: "completed",
        evidence: [{ id: "ce1", type: "link", label: "Child link" }],
      },
      {
        id: "c2",
        title: "Second child",
        status: "in-progress",
        evidence: [],
      },
      {
        id: "c3",
        title: "Third child",
        status: "pending",
        evidence: [{ id: "ce3", type: "photo", label: "Child photo" }],
      },
    ];

    const pendingSubSteps: TimelineStepChild[] = [
      { id: "p1", title: "Sub one", status: "pending", evidence: [] },
      { id: "p2", title: "Sub two", status: "pending", evidence: [] },
      { id: "p3", title: "Sub three", status: "pending", evidence: [] },
    ];

    it("renders no sub-spine when subSteps is absent", () => {
      renderWithProviders(<TimelineStep {...baseProps} />);
      expect(screen.queryByLabelText(/^Sub-step/)).toBeNull();
    });

    it("renders the parent and every sub-step title", () => {
      renderWithProviders(<TimelineStep {...baseProps} subSteps={subSteps} />);
      expect(screen.getByText("Read the docs")).toBeOnTheScreen();
      expect(screen.getByText("First child")).toBeOnTheScreen();
      expect(screen.getByText("Second child")).toBeOnTheScreen();
      expect(screen.getByText("Third child")).toBeOnTheScreen();
    });

    it("labels sub-step nodes with letter ordinals a, b, c", () => {
      renderWithProviders(
        <TimelineStep {...baseProps} subSteps={pendingSubSteps} />,
      );
      expect(screen.getByText("a")).toBeOnTheScreen();
      expect(screen.getByText("b")).toBeOnTheScreen();
      expect(screen.getByText("c")).toBeOnTheScreen();
    });

    // Child rows read the same #453 state words as their parent — the two pill
    // call sites are separate `t()` calls, so each needs its own coverage.
    it.each([
      { status: "completed" as const, glyph: "✓", badge: "Done" },
      { status: "in-progress" as const, glyph: "a", badge: "Working" },
      { status: "pending" as const, glyph: "a", badge: "Up next" },
    ])(
      "renders a $status sub-step with the right node glyph and state word",
      ({ status, glyph, badge }) => {
        renderWithProviders(
          <TimelineStep
            {...baseProps}
            subSteps={[
              { id: "only", title: "Only child", status, evidence: [] },
            ]}
          />,
        );
        const node = screen.getByLabelText("Go to step a: Only child");
        expect(within(node).getByText(glyph)).toBeOnTheScreen();
        const card = screen.getByLabelText("Sub-step a: Only child");
        expect(within(card).getByText(badge)).toBeOnTheScreen();
      },
    );

    // Split out of the table above: paused marks its node with a Phosphor icon
    // instead of a text glyph, so it needs getByTestId rather than getByText
    // (design system Rule 8 — the former `⏸` ignored the theme).
    it("renders a paused sub-step with the Pause node icon and state word", () => {
      renderWithProviders(
        <TimelineStep
          {...baseProps}
          subSteps={[
            { id: "only", title: "Only child", status: "paused", evidence: [] },
          ]}
        />,
      );
      const node = screen.getByLabelText("Go to step a: Only child");
      expect(
        within(node).getByTestId("timeline-node-state-icon-paused"),
      ).toBeOnTheScreen();
      const card = screen.getByLabelText("Sub-step a: Only child");
      expect(within(card).getByText("Set aside")).toBeOnTheScreen();
    });

    it("expands a sub-step's evidence independently of the parent", () => {
      renderWithProviders(<TimelineStep {...baseProps} subSteps={subSteps} />);
      fireEvent.press(screen.getByLabelText("Sub-step c: Third child"));
      expect(screen.getByText("Child photo")).toBeOnTheScreen();
      // Parent evidence stays collapsed — each drawer owns its own state.
      expect(screen.queryByText("Progress photo")).toBeNull();
    });

    it("expanding one sub-step leaves its siblings collapsed", () => {
      renderWithProviders(<TimelineStep {...baseProps} subSteps={subSteps} />);
      fireEvent.press(screen.getByLabelText("Sub-step c: Third child"));
      expect(screen.getByText("Child photo")).toBeOnTheScreen();
      // Sibling "First child" (c1) has its own evidence ("Child link") and must
      // stay collapsed — pins the per-child useState in ChildRow.
      expect(screen.queryByText("Child link")).toBeNull();
    });

    it("renders no evidence section for a sub-step with no evidence", () => {
      renderWithProviders(<TimelineStep {...baseProps} subSteps={subSteps} />);
      fireEvent.press(screen.getByLabelText("Sub-step b: Second child"));
      expect(screen.queryByText("No evidence yet")).toBeNull();
      // c2 is the sub-step just expanded; its own section is the only one that
      // could have mounted, and it doesn't.
      expect(screen.queryByTestId("timeline-evidence-section-c2")).toBeNull();
    });

    it("sub-step header advertises no disclosure when it has no evidence", () => {
      renderWithProviders(<TimelineStep {...baseProps} subSteps={subSteps} />);
      // c2 ("Second child") is the evidence-less sub-step.
      const header = screen.getByLabelText("Sub-step b: Second child");
      expect(header.props.accessibilityRole).toBe("text");
      expect(header.props.accessibilityState?.expanded).toBeUndefined();
      // c1/c3 both have evidence, so their chevrons are the only ones left.
      expect(
        screen.getByLabelText("Sub-step a: First child").props
          .accessibilityRole,
      ).toBe("button");
    });

    it("calls onNodePress with the sub-step's own id, not its parent's", () => {
      // Pre-#467 this reported the parent's *index* — a tapped sub-step named
      // the wrong step, invisible only because the handler ignored its argument.
      const onNodePress = jest.fn();
      renderWithProviders(
        <TimelineStep
          {...baseProps}
          stepIndex={2}
          subSteps={pendingSubSteps}
          onNodePress={onNodePress}
        />,
      );
      fireEvent.press(screen.getByLabelText("Go to step b: Sub two"));
      expect(onNodePress).toHaveBeenCalledWith("p2");
    });
  });

  // E2E selector contract (#502): the ride asserts rename/reorder/reparent as
  // `timeline-node-<ordinal>` + the interpolated a11yGoTo label. Root ordinals
  // come from `stepIndex`; child ids are composed here because `ChildRow` has
  // no `stepIndex` in scope.
  describe("E2E node testIDs (#502)", () => {
    const children: TimelineStepChild[] = [
      { id: "c1", title: "First child", status: "pending", evidence: [] },
      { id: "c2", title: "Second child", status: "pending", evidence: [] },
    ];

    it("numbers the root node from stepIndex", () => {
      renderWithProviders(<TimelineStep {...baseProps} stepIndex={1} />);
      expect(screen.getByTestId("timeline-node-2")).toBeOnTheScreen();
    });

    it("composes child ids as <root ordinal>-<letter ordinal>", () => {
      renderWithProviders(
        <TimelineStep {...baseProps} stepIndex={1} subSteps={children} />,
      );
      expect(screen.getByTestId("timeline-node-2-a")).toBeOnTheScreen();
      expect(screen.getByTestId("timeline-node-2-b")).toBeOnTheScreen();
    });
  });

  describe("large type (#752)", () => {
    const subSteps: TimelineStepChild[] = [
      { id: "c1", title: "First child", status: "pending", evidence: [] },
    ];
    const headerWraps = (testID: string) =>
      StyleSheet.flatten(screen.getByTestId(testID).props.style).flexWrap;

    it("clamps step and child titles beside their pills at default size", () => {
      renderWithProviders(<TimelineStep {...baseProps} subSteps={subSteps} />);
      expect(screen.getByText("Read the docs").props.numberOfLines).toBe(2);
      expect(screen.getByText("First child").props.numberOfLines).toBe(2);
      expect(headerWraps("timeline-step-header-step-1")).toBeUndefined();
    });

    it("wraps titles in full at large type", () => {
      mockFontScale(1.4);
      renderWithProviders(<TimelineStep {...baseProps} subSteps={subSteps} />);
      expect(
        screen.getByText("Read the docs").props.numberOfLines,
      ).toBeUndefined();
      expect(
        screen.getByText("First child").props.numberOfLines,
      ).toBeUndefined();
    });

    it("drops the state pill under the title at accessibility sizes", () => {
      mockFontScale(2);
      renderWithProviders(<TimelineStep {...baseProps} subSteps={subSteps} />);
      expect(headerWraps("timeline-step-header-step-1")).toBe("wrap");
      expect(headerWraps("timeline-child-header-c1")).toBe("wrap");
    });
  });
});
