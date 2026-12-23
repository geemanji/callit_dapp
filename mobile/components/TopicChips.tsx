import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { cn } from "@/lib/utils";

// The topic ids mirror the StartRoundInput / UpdateProfileInput topic union in lib/api.gen.ts and the
// backend TOPICS catalog (src/lib/api-schemas/game.ts): ids are stored on questions and profiles, never rename one.
export const TOPICS = [
  { id: "football", label: "Football" },
  { id: "basketball", label: "Basketball" },
  { id: "music", label: "Music" },
  { id: "movies", label: "Movies & TV" },
  { id: "science", label: "Science" },
  { id: "history", label: "History" },
  { id: "geography", label: "Geography" },
  { id: "tech", label: "Tech" },
  { id: "crypto", label: "Crypto" },
  { id: "general", label: "General knowledge" },
] as const;

export type TopicId = (typeof TOPICS)[number]["id"];

/** Falls back to the topic id when no nicer label is known (e.g. an id added on the server later). */
export function topicLabel(id: string): string {
  return TOPICS.find((topic) => topic.id === id)?.label ?? id;
}

interface TopicChipsProps {
  /** The currently picked topic in single-select mode (Quiz Calls, Sessions). */
  selected?: string | null;
  /** Called with the topic id when a chip is tapped in single-select mode. */
  onSelect?: (topic: string) => void;
  /** Multi-select mode (Account screen favourite topics): chips toggle instead of replacing the pick. */
  multiSelect?: boolean;
  /** Topic ids highlighted in multiSelect mode. */
  selectedTopics?: string[];
  /** Called with the topic id when a chip is tapped in multiSelect mode. */
  onToggle?: (topic: string) => void;
}

/**
 * The ten topic pills shared by the Quiz Calls picker, the session create sheet and the Account favourites.
 * Selected chips are tinted with the primary floodlight colour; nothing outside the shared palette is used.
 */
export function TopicChips({ selected = null, onSelect, multiSelect = false, selectedTopics = [], onToggle }: TopicChipsProps) {
  return (
    <View className="flex-row flex-wrap gap-stack" accessibilityLabel="Topics">
      {TOPICS.map(({ id, label }) => {
        const isSelected = multiSelect ? selectedTopics.includes(id) : selected === id;
        return (
          <Pressable
            key={id}
            onPress={() => (multiSelect ? onToggle?.(id) : onSelect?.(id))}
            accessibilityRole="button"
            accessibilityLabel={`${label}${isSelected ? ", selected" : ""}`}
            accessibilityState={{ selected: isSelected }}
            className={cn(
              "items-center justify-center rounded-full border border-border bg-secondary px-item py-2 active:bg-muted",
              isSelected && "border-primary bg-primary/15",
            )}
          >
            <Text className={cn("text-sm", isSelected ? "font-semibold text-primary" : "text-secondary-foreground")}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
