import React, { useRef, useState } from "react";
import {
  AccessibilityInfo,
  View,
  Alert,
  ScrollView,
  type TextInput,
} from "react-native";
import { KeyboardAvoidingFrame } from "../../components/KeyboardAvoidingFrame";
import { useNavigation } from "@react-navigation/native";
import { useTranslation } from "react-i18next";
import { Text } from "../../components/Text";
import { Card } from "../../components/Card";
import { Button } from "../../components/Button";
import { Input } from "../../components/Input";
import { ScreenSubHeader } from "../../components/ScreenHeader";
import { createEvidence, EvidenceType } from "../../db";
import type { GoalId, StepId } from "../../db";
// Leaf import: a pure value, and the `../../db` barrel is stubbed in tests.
import { STRING_1000_MAX_LENGTH } from "../../db/schema";
import { reportError } from "../../services/sentry-report";
import { useEvidenceStartBreadcrumb } from "../../hooks/useEvidenceStartBreadcrumb";
import { useUnsavedExitGuard } from "../../hooks/useUnsavedExitGuard";
import { useTypeScale } from "../../hooks/useTypeScale";
import { useTabScreenContentInset } from "../../navigation/useTabScreenContentInset";
import type { CaptureLinkScreenProps } from "../../navigation/types";
import { isValidUrl, normalizeUrl } from "../../utils/url";
import { styles } from "./CaptureLinkScreen.styles";

export function CaptureLinkScreen({ route }: CaptureLinkScreenProps) {
  const navigation = useNavigation();
  const { t } = useTranslation(["captureLink", "common"]);
  // The preview is how the user checks what they pasted: show all of it at
  // large type (#752).
  const { isLargeType } = useTypeScale();
  const { goalId, stepId } = route.params;
  const tabInset = useTabScreenContentInset();

  const [url, setUrl] = useState("");
  const [caption, setCaption] = useState("");
  const [urlError, setUrlError] = useState<string | undefined>();
  const urlInputRef = useRef<TextInput>(null);
  const [saving, setSaving] = useState(false);
  const { requestExit, exitAfterSave } = useUnsavedExitGuard({
    isDirty: url.length > 0 || caption.length > 0,
    copy: {
      title: t("common:unsavedChanges.title"),
      message: t("common:unsavedChanges.message"),
      keep: t("common:unsavedChanges.keep"),
      discard: t("common:unsavedChanges.discard"),
    },
  });

  useEvidenceStartBreadcrumb("link");

  const trimmedUrl = normalizeUrl(url);
  const hasValidUrl = isValidUrl(trimmedUrl);

  function handleUrlChange(text: string) {
    setUrl(text);
    // Clear error when the user starts typing
    if (urlError) {
      setUrlError(undefined);
    }
  }

  function validateUrl(): boolean {
    const message = !trimmedUrl
      ? t("captureLink:validation.urlRequired")
      : !hasValidUrl
        ? t("captureLink:validation.urlInvalid")
        : undefined;
    if (!message) return true;
    // FieldError announces a new message; a repeat tap with the same message
    // re-renders nothing, so say it again here or the tap is silent (#693).
    if (message === urlError) {
      AccessibilityInfo.announceForAccessibility(message);
    }
    setUrlError(message);
    return false;
  }

  function handleSave() {
    if (!validateUrl()) {
      // Put the cursor (and screen-reader focus) back where the fix goes.
      urlInputRef.current?.focus();
      return;
    }

    setSaving(true);
    try {
      const result = createEvidence({
        ...(stepId
          ? { stepId: stepId as StepId }
          : { goalId: goalId as GoalId }),
        type: EvidenceType.link,
        uri: trimmedUrl,
        description: caption.trim() || undefined,
      });
      if (!result.ok) throw result.error;
      exitAfterSave(() => navigation.goBack());
    } catch (error) {
      console.error("[CaptureLinkScreen] Failed to save link evidence", {
        error,
      });
      reportError(error, { area: "evidence.capture", kind: "link" });
      Alert.alert(
        t("captureLink:errors.couldNotSaveTitle"),
        t("captureLink:errors.couldNotSaveMessage"),
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.container}>
      <ScreenSubHeader label={t("captureLink:title")} onBack={requestExit} />

      {/* The frame shrinks the scroll viewport to the space above the keyboard;
          header stays outside so no vertical offset is needed. Save/Cancel
          scroll with the body (not a pinned footer), so they are reachable at
          any text size, and taps on them survive an open keyboard. */}
      <KeyboardAvoidingFrame style={styles.keyboardFrame}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[styles.content, tabInset]}
          keyboardShouldPersistTaps="handled"
          testID="capture-link-scroll"
        >
          <View style={styles.inputSection}>
            <Input
              ref={urlInputRef}
              label={t("captureLink:urlInput.label")}
              placeholder={t("captureLink:urlInput.placeholder")}
              value={url}
              onChangeText={handleUrlChange}
              error={urlError}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              // "done", not "next": nothing is wired to advance focus to the
              // caption, so the key blurs and dismisses.
              returnKeyType="done"
              textContentType="URL"
              // The URL is stored verbatim (trimmed) in the evidence `uri`
              // column; anything longer could never be saved.
              maxLength={STRING_1000_MAX_LENGTH}
              testID="capture-link-url"
            />

            <Input
              label={t("captureLink:captionInput.label")}
              placeholder={t("captureLink:captionInput.placeholder")}
              value={caption}
              onChangeText={setCaption}
              maxLength={STRING_1000_MAX_LENGTH}
              returnKeyType="done"
              testID="capture-link-caption"
            />
          </View>

          {hasValidUrl && (
            <Card>
              <View style={styles.previewCard}>
                <Text style={styles.previewIcon} accessibilityElementsHidden>
                  {"\u{1F517}"}
                </Text>
                <Text
                  variant="body"
                  style={styles.previewUrl}
                  numberOfLines={isLargeType ? undefined : 2}
                  accessibilityLabel={t("captureLink:preview.a11y", {
                    url: trimmedUrl,
                  })}
                >
                  {trimmedUrl}
                </Text>
                {caption.trim() ? (
                  <Text variant="caption">{caption.trim()}</Text>
                ) : null}
              </View>
            </Card>
          )}

          <View style={styles.actions}>
            <Button
              label={t("captureLink:actions.save")}
              variant="primary"
              onPress={handleSave}
              disabled={saving}
              loading={saving}
              testID="capture-link-save"
            />
            <Button
              label={t("common:actions.cancel")}
              variant="secondary"
              onPress={requestExit}
              disabled={saving}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingFrame>
    </View>
  );
}
