import { TurboModuleRegistry, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { useThemeColors } from "@/lib/theme";

// The in-app browser is a native part: an app build made before it was added does not have it, and importing it
// there closes the app at launch.
const WebView = TurboModuleRegistry.get("RNCWebViewModule")
  ? (require("react-native-webview") as typeof import("react-native-webview")).WebView
  : null;

/** Hub88's sportsbook, shown inside the app. */
export function SportsbookFrame({ url, onError }: { url: string; onError: () => void }) {
  const colors = useThemeColors();
  if (!WebView) {
    return (
      <View className="flex-1 items-center justify-center px-margin">
        <Text className="text-center text-muted-foreground">
          This version of callit can't show the sportsbook yet. Close the app and open it again to update.
        </Text>
      </View>
    );
  }
  return (
    <WebView
      source={{ uri: url }}
      style={{ flex: 1, backgroundColor: colors.background }}
      containerStyle={{ backgroundColor: colors.background }}
      domStorageEnabled
      allowsInlineMediaPlayback
      setSupportMultipleWindows={false}
      onError={onError}
      onHttpError={onError}
      accessibilityLabel="Sportsbook"
    />
  );
}
