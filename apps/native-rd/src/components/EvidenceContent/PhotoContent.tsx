import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Image,
  Pressable,
  ScrollView,
  type NativeSyntheticEvent,
} from "react-native";
import { useTranslation } from "react-i18next";
import { Text } from "../Text";
import { useTypeScale } from "../../hooks/useTypeScale";
import { Logger } from "../../shims/rd-logger";
import { styles } from "./PhotoContent.styles";

const logger = new Logger("PhotoContent");

export interface PhotoContentProps {
  uri: string | null;
  description?: string;
}

export function PhotoContent({ uri, description }: PhotoContentProps) {
  const { t } = useTranslation(["common"]);
  const [imageError, setImageError] = useState(false);
  const [retryToken, setRetryToken] = useState(0);
  // Large type: the whole caption shows, in a capped strip that scrolls so the
  // photo keeps most of the screen (#752).
  const { isLargeType } = useTypeScale();

  useEffect(() => {
    setImageError(false);
  }, [uri]);

  const handleError = useCallback(
    (event?: NativeSyntheticEvent<{ error?: string }>) => {
      logger.error("Failed to load photo evidence", {
        uri,
        error: event?.nativeEvent?.error,
      });
      setImageError(true);
    },
    [uri],
  );

  const handleRetry = useCallback(() => {
    setImageError(false);
    setRetryToken((t) => t + 1);
  }, []);

  return (
    <View style={styles.container}>
      <View style={styles.imageContainer}>
        {!uri ? (
          <Text style={styles.errorText}>
            {t("common:evidenceContent.errors.imageLoadFailed")}
          </Text>
        ) : imageError ? (
          <View style={styles.errorBlock}>
            <Text style={styles.errorText}>
              {t("common:evidenceContent.errors.imageLoadFailed")}
            </Text>
            <Pressable
              onPress={handleRetry}
              accessibilityRole="button"
              accessibilityLabel={t("common:evidenceContent.a11y.retryImage")}
              style={styles.retryButton}
            >
              <Text style={styles.retryLabel}>{t("common:actions.retry")}</Text>
            </Pressable>
          </View>
        ) : (
          <Image
            // Cache-buster forces RN Image to re-fetch on retry.
            source={{
              uri: retryToken === 0 ? uri : `${uri}#retry=${retryToken}`,
            }}
            style={styles.image}
            resizeMode="contain"
            accessibilityLabel={
              description ?? t("common:evidenceContent.a11y.photoEvidence")
            }
            onError={handleError}
          />
        )}
      </View>
      {description && isLargeType ? (
        <ScrollView
          style={styles.captionScrollLargeType}
          contentContainerStyle={styles.captionBar}
          testID="photo-caption-scroll"
          // Android: keep the bar visible so a long caption reads as
          // scrollable, not clipped. iOS flashes it on touch.
          persistentScrollbar
        >
          <Text style={styles.captionText}>{description}</Text>
        </ScrollView>
      ) : description ? (
        <View style={styles.captionBar}>
          <Text style={styles.captionText} numberOfLines={2}>
            {description}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
