import React from "react";
import { Pressable } from "react-native";
import type { EvidenceItemData } from "../../types/evidence";
import {
  EVIDENCE_TYPE_ICONS,
  EVIDENCE_TYPE_LABELS,
} from "../../constants/evidenceIcons";
import { Text } from "../Text";
import { useTypeScale } from "../../hooks/useTypeScale";
import { styles } from "./TimelineEvidenceCard.styles";

export interface TimelineEvidenceCardProps {
  evidence: EvidenceItemData;
  isGoal?: boolean;
  onPress: (evidenceId: string) => void;
}

export function TimelineEvidenceCard({
  evidence,
  isGoal = false,
  onPress,
}: TimelineEvidenceCardProps) {
  // The label is what the user named their proof: wrap it at large type (#752).
  const { isLargeType } = useTypeScale();
  // The Pressable wrapping the icon + label collapses both into a single a11y
  // node on iOS (accessibilityLabel becomes the element's name), so Maestro
  // can't find the inner label text directly. Drop the grouping in E2E mode;
  // production keeps `accessible+role=button+label` so screen readers
  // announce each card as one button with full context.
  const isE2E = process.env.EXPO_PUBLIC_E2E_MODE === "true";
  const cardA11y = isE2E
    ? ({ accessible: false } as const)
    : ({
        accessible: true,
        accessibilityRole: "button" as const,
        accessibilityLabel: `${EVIDENCE_TYPE_LABELS[evidence.type] ?? evidence.type} evidence: ${evidence.label}`,
        accessibilityHint: "Tap to view evidence",
      } as const);

  return (
    <Pressable
      style={styles.card(isGoal)}
      onPress={() => onPress(evidence.id)}
      {...cardA11y}
    >
      <Text variant="metadata" style={styles.icon}>
        {EVIDENCE_TYPE_ICONS[evidence.type] ?? "\u{1F4C4}"}
      </Text>
      <Text
        variant="caption"
        style={styles.label}
        numberOfLines={isLargeType ? undefined : 1}
      >
        {evidence.label}
      </Text>
    </Pressable>
  );
}
