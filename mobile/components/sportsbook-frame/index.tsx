import { ActivityIndicator, View } from "react-native";
import WebView from "react-native-webview";

interface SportsbookFrameProps {
  url: string;
  onError?: () => void;
}

export default function SportsbookFrame({ url, onError }: SportsbookFrameProps) {
  return (
    <View style={{flex: 1, backgroundColor: "#05070b"}}>
      <WebView
        source={{uri: url}}
        style={{flex: 1, backgroundColor: "#05070b"}}
        onError={onError}
        renderLoading={() => (
          <View
            style={{position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: "#05070b",}}
          >
            <ActivityIndicator size="large" color="#eef20a" />
          </View>
        )}
        startInLoadingState
      />
    </View>
  );
}

export { SportsbookFrame };
