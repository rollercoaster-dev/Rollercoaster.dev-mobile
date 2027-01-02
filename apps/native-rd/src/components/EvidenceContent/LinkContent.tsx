import React from "react";
import { View } from "react-native";
import { useTranslation } from "react-i18next";
import { Text } from "../Text";
import { Button } from "../Button";
import { ScrollAtLargeType } from "../ScrollAtLargeType";
import { useTypeScale } from "../../hooks/useTypeScale";
import { openLinkInBrowser } from "../../utils/evidenceViewers";
import { Logger } from "../../shims/rd-logger";
import { styles } from "./LinkContent.styles";

const logger = new Logger("LinkContent");

export interface LinkContentProps {
  uri: string;
  description?: string;
}

export function LinkContent({ uri, description }: LinkContentProps) {
  const { t } = useTranslation(["common"]);
  // The viewer's whole job is showing the evidence: at large type nothing is
  // clipped and the card scrolls instead (#752).
  const { isLargeType } = useTypeScale();
  const maxLines = isLargeType ? undefined : 3;

  function handleOpen() {
    openLinkInBrowser(uri).catch((error) => {
      logger.error("Unhandled rejection from openLinkInBrowser", {
        uri,
        error,
      });
    });
  }

  return (
    <ScrollAtLargeType
      style={styles.container}
      scrollStyle={styles.scroll}
      contentContainerStyle={styles.scrollContent}
      testID="link-content"
    >
      <View style={styles.card}>
        {description ? (
          <Text style={styles.title} numberOfLines={maxLines}>
            {description}
          </Text>
        ) : null}
        <Text
          style={styles.url}
          numberOfLines={maxLines}
          accessibilityRole="text"
          selectable
        >
          {uri}
        </Text>
        <Button
          label={t("common:evidenceContent.openInBrowser")}
          onPress={handleOpen}
          variant="primary"
        />
      </View>
    </ScrollAtLargeType>
  );
}
