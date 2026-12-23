import { ActivityIndicator, Text, View } from "react-native";
import { useThemeColors } from "@/lib/theme";

export function LoadingScreen() {
  const colors = useThemeColors();
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Loading Callit"
      style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 20, backgroundColor: colors.background }}
    >
      <Text style={{ color: colors.primary, fontSize: 36, fontWeight: "900", letterSpacing: -2 }}>
        callit
      </Text>
      <ActivityIndicator size="large" color={colors.primary} />
    </View>
  );
}
