import { useEffect, useState } from "react";
import { Modal, Pressable, View } from "react-native";

import { topicLabel } from "@/components/TopicChips";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import type { PreviewSessionOutput } from "@/lib/api.gen";
import { formatCents } from "@/lib/money";
import { fundingLabel } from "@/lib/session";
import { joinableCode, sessionCodeInput, sessionStatusLabel } from "@/lib/sessions";

interface JoinSessionSheetProps {
  /** The sheet only mounts its rows while the Multiplayer screen has it open. */
  visible: boolean;
  /**
   * A session preview from `previewSession` (Requirement 3.5): when present the sheet shows the
   * session's details and joins that code instead of asking for one.
   */
  preview?: PreviewSessionOutput | null;
  /** While the parent's `previewSession` call is in flight the join button stays disabled. */
  previewing?: boolean;
  /** An error from `previewSession`, rendered inline so the sheet stays open (Requirement 3.5). */
  previewError?: string | null;
  /** Dismiss control; also what the hardware back gesture and the scrim call. */
  onClose: () => void;
  /**
   * Joins by code. The parent runs `joinSession` so it can also enter the lobby and refresh the
   * balance badge and the sessions list (Requirements 3.4, 3.5, 3.11 context).
   */
  onJoin: (code: string) => void;
  /** While the parent's join call is in flight the confirm button stays disabled. */
  submitting?: boolean;
  /** An error from `joinSession`, rendered inline so the sheet stays open (Requirement 3.11). */
  error?: string | null;
}

/**
 * The join-session sheet (Requirement 3.4): a session-code input with a "Join session" button.
 * Opened from an invite row it instead previews the session first (Requirement 3.5) — topic, stake,
 * funding mode, host and player count from `previewSession` — and joins that code. Join and preview
 * failures land as inline text inside the sheet and never dismiss it (Requirement 3.11).
 */
export function JoinSessionSheet({
  visible,
  preview = null,
  previewing = false,
  previewError = null,
  onClose,
  onJoin,
  submitting = false,
  error = null,
}: JoinSessionSheetProps) {
  const [code, setCode] = useState("");

  // Every open starts a clean code; sheet state never leaks from one attempt into the next.
  useEffect(() => {
    if (!visible) return;
    setCode("");
  }, [visible]);

  const targetCode = preview !== null ? preview.code : sessionCodeInput(code);
  const canJoin =
    !previewing &&
    !submitting &&
    (preview !== null || joinableCode(code)) &&
    (preview !== null ? preview.code !== "" : true);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        className="flex-1 justify-end bg-black/60 px-margin pb-margin"
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Dismiss join session sheet"
      >
        {/* The sheet swallows taps so only the scrim or the close button dismisses it. */}
        <Pressable
          className="gap-group rounded-card bg-card p-margin"
          accessibilityLabel="Join a session"
        >
          <Text variant="title">Join a session</Text>
          <Text variant="caption">
            Enter the code the host shared, or tap an invite on the sessions list to preview it
            first.
          </Text>

          {previewing ? <Text variant="caption">Loading the session details…</Text> : null}

          {preview !== null ? (
            <View className="gap-stack rounded-control border border-border bg-secondary px-inset py-item">
              <View className="flex-row items-center justify-between gap-stack">
                <Text className="text-base font-semibold text-primary">
                  {topicLabel(preview.topic)}
                </Text>
                <Text variant="caption">{sessionStatusLabel(preview.status)}</Text>
              </View>
              <View className="flex-row flex-wrap gap-stack">
                <Text variant="caption">Host {preview.hostName}</Text>
                <Text variant="caption">
                  {preview.players} player{preview.players === 1 ? "" : "s"}
                </Text>
              </View>
              <View className="flex-row flex-wrap gap-stack">
                <Text variant="caption">Stake {formatCents(preview.stakeCents)}</Text>
                <Text variant="caption">{fundingLabel(preview.funding)}</Text>
              </View>
              <Text variant="caption">
                Code {preview.code}
                {preview.joined ? " — you are already in, joining opens it" : ""}
              </Text>
            </View>
          ) : null}

          {preview === null && !previewing ? (
            <View className="gap-stack">
              <Text variant="subtitle">Session code</Text>
              <Input
                value={code}
                onChangeText={(text) => setCode(text.trim())}
                autoCapitalize="characters"
                autoCorrect={false}
                accessibilityLabel="Session code"
                placeholder="ABC123"
              />
            </View>
          ) : null}

          {previewError !== null && previewError !== "" ? (
            <Text className="text-destructive">{previewError}</Text>
          ) : null}
          {error !== null && error !== "" ? (
            <Text className="text-destructive">{error}</Text>
          ) : null}

          <View className="flex-row gap-stack">
            <Button variant="ghost" onPress={onClose} className="flex-1">
              Close
            </Button>
            <Button onPress={() => onJoin(targetCode)} disabled={!canJoin} className="flex-1">
              {submitting ? "Joining…" : "Join session"}
            </Button>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
