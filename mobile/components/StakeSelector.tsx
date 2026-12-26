import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { NGN } from "@/utils/assets";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";

// Preset stakes in kobo for calls, markets and sessions.
const minimum = Number(NGN.minStake);
export const DEFAULT_STAKE_PRESETS = [minimum, minimum * 2, minimum * 4, minimum * 8] as const;

interface StakeSelectorProps {
  /** The currently picked stake, in kobo. */
  value: number;
  /** Called with the picked amount in kobo when a preset button is tapped. */
  onChange: (cents: number) => void;
  /** Preset amounts in kobo. */
  presets?: number[];
}

/**
 * A row of preset stake buttons for backing a call or ticket. The picked amount is tinted with the
 * primary floodlight colour, mirroring TopicChips so the two pickers read as one control family.
 */
export function StakeSelector({ value, onChange, presets = [...DEFAULT_STAKE_PRESETS] }: StakeSelectorProps) {
  return (
    <View className="flex-row flex-wrap gap-stack" accessibilityLabel="Stake">
      {presets.map((cents) => {
        const isSelected = value === cents;
        return (
          <Pressable
            key={cents}
            onPress={() => onChange(cents)}
            accessibilityRole="button"
            accessibilityLabel={`Stake ${formatCents(cents)}`}
            accessibilityState={{ selected: isSelected }}
            className={cn(
              "min-w-[76px] items-center justify-center rounded-full border border-border bg-secondary px-item py-2 active:bg-muted",
              isSelected && "border-primary bg-primary/15",
            )}
          >
            <Text className={cn("text-sm", isSelected ? "font-semibold text-primary" : "text-secondary-foreground")}>
              {formatCents(cents)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
