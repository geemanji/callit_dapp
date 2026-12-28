import { useEffect, useState } from "react";
import { Modal, Pressable, View } from "react-native";

import {
  DEFAULT_STAKE_PRESETS,
  StakeSelector,
} from "@/components/StakeSelector";
import { TopicChips, topicLabel, type TopicId } from "@/components/TopicChips";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import type { CreateSessionInput } from "@/lib/api.gen";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";

/** Who backs the pot (Requirement 3.3): the creator alone, or every player's own stake. */
type FundingMode = CreateSessionInput["funding"];

const FUNDING_MODES: { id: FundingMode; title: string; caption: string }[] = [
  {
    id: "creator",
    title: "Creator pays",
    caption: "Your stake covers the whole pot.",
  },
  {
    id: "each",
    title: "Each player pays",
    caption: "Every player backs their own stake.",
  },
];

interface CreateSessionSheetProps {
  /** The sheet only mounts its rows while the Multiplayer screen has it open. */
  visible: boolean;
  /** Dismiss control; also what the hardware back gesture and the scrim call. */
  onClose: () => void;
  /**
   * Opens the session. The parent runs `createSession` so it can also enter the fresh lobby and
   * refresh the balance badge and the sessions list (Requirements 3.3, 3.11 context).
   */
  onConfirm: (
    topic: TopicId,
    stakeCents: number,
    funding: FundingMode,
    publicRoom: boolean,
  ) => void;
  /** While the parent's create call is in flight the confirm button stays disabled. */
  submitting?: boolean;
  /** An error from `createSession`, rendered inline so the sheet stays open (Requirement 3.11). */
  error?: string | null;
}

/**
 * The create-session sheet (Requirement 3.3): the shared topic chips and stake selector, plus the
 * funding toggle between "Creator pays" and "Each player pays". A create failure lands as inline
 * text inside the sheet and never dismisses it, so the player's picks survive (Requirement 3.11).
 */
export function CreateSessionSheet({
  visible,
  onClose,
  onConfirm,
  submitting = false,
  error = null,
}: CreateSessionSheetProps) {
  const [topic, setTopic] = useState<TopicId | null>(null);
  const [stakeCents, setStakeCents] = useState<number>(
    DEFAULT_STAKE_PRESETS[0],
  );
  const [funding, setFunding] = useState<FundingMode>("creator");
  const [publicRoom, setPublicRoom] = useState(false);

  // Every open starts a clean pick; sheet state never leaks from one attempt into the next.
  useEffect(() => {
    if (!visible) return;
    setTopic(null);
    setStakeCents(DEFAULT_STAKE_PRESETS[0]);
    setFunding("creator");
    setPublicRoom(false);
  }, [visible]);

  const canConfirm = topic !== null && !submitting;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable
        className="flex-1 justify-end bg-black/60 px-margin pb-margin"
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Dismiss create session sheet"
      >
        {/* The sheet swallows taps so only the scrim or the close button dismisses it. */}
        <Pressable
          className="gap-group rounded-card bg-card p-margin"
          accessibilityLabel="Create a session"
        >
          <Text variant="title">Create a session</Text>
          <Text variant="caption">
            Pick the group's topic and the stake its calls run on — the winner
            takes the pot.
          </Text>

          <View className="gap-stack">
            <Text variant="subtitle">Topic</Text>
            <TopicChips
              selected={topic}
              onSelect={(picked) => setTopic(picked as TopicId)}
            />
          </View>

          <View className="gap-stack">
            <Text variant="subtitle">Stake</Text>
            <StakeSelector value={stakeCents} onChange={setStakeCents} />
          </View>

          <View className="gap-stack" accessibilityLabel="Funding">
            <Text variant="subtitle">Who backs the pot</Text>
            <View className="flex-row gap-stack">
              {FUNDING_MODES.map((mode) => {
                const isSelected = funding === mode.id;
                return (
                  <Pressable
                    key={mode.id}
                    onPress={() => setFunding(mode.id)}
                    disabled={submitting}
                    accessibilityRole="button"
                    accessibilityLabel={mode.title}
                    accessibilityState={{
                      selected: isSelected,
                      disabled: submitting,
                    }}
                    className={cn(
                      "flex-1 items-center justify-center rounded-control border border-border bg-secondary px-inset py-item active:bg-muted",
                      isSelected && "border-primary bg-primary/15",
                    )}
                  >
                    <Text
                      className={cn(
                        "text-center text-sm",
                        isSelected && "font-semibold text-primary",
                      )}
                    >
                      {mode.title}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text variant="caption">
              {FUNDING_MODES.find((mode) => mode.id === funding)?.caption}
            </Text>
            <Button variant="tinted" onPress={() => setPublicRoom(!publicRoom)}>
              {publicRoom
                ? "Public room · anyone can join"
                : "Invite only · tap to make public"}
            </Button>
          </View>

          <Text variant="caption">
            {topic === null
              ? "Pick a topic to open the session."
              : `Group calls on ${topicLabel(topic)} at ${formatCents(stakeCents)} a player.`}
          </Text>

          {error !== null && error !== "" ? (
            <Text className="text-destructive">{error}</Text>
          ) : null}

          <View className="flex-row gap-stack">
            <Button variant="ghost" onPress={onClose} className="flex-1">
              Close
            </Button>
            <Button
              onPress={() => {
                if (topic !== null)
                  onConfirm(topic, stakeCents, funding, publicRoom);
              }}
              disabled={!canConfirm}
              className="flex-1"
            >
              {submitting ? "Opening…" : "Create session"}
            </Button>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
