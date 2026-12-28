import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import WebView from "react-native-webview";
import { File } from "expo-file-system";
import { SceneFile } from "./files";
import { theme } from "./theme";

const MAX_BYTES = 48 * 1024 * 1024;
export default function Viewer({ scene }: { scene: SceneFile }) {
  const ref = useRef<WebView>(null);
  const [ready, setReady] = useState(false);
  const [state, setState] = useState("Starting viewer…");
  const [working, setWorking] = useState(true);
  useEffect(() => {
    let active = true;
    async function load() {
      if (!ready) return;
      try {
        if (scene.size > MAX_BYTES)
          throw new Error("File exceeds the 48 MB WebView transfer limit");
        setState("Reading file…");
        const data = await new File(scene.uri).base64();
        if (!active) return;
        const message = JSON.stringify({
          type: "load",
          name: scene.name,
          format: scene.format,
          base64: data,
        });
        ref.current?.injectJavaScript(
          `window.dispatchEvent(new MessageEvent("message",{data:${JSON.stringify(message)}}));true;`,
        );
      } catch (e) {
        if (!active) return;
        setWorking(false);
        setState(e instanceof Error ? e.message : String(e));
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [ready, scene]);
  return (
    <View style={styles.root}>
      <WebView
        ref={ref}
        source={require("../viewer-web/dist/index.html")}
        originWhitelist={["*"]}
        javaScriptEnabled
        allowFileAccess
        allowingReadAccessToURL="*"
        onMessage={(e) => {
          try {
            const message = JSON.parse(e.nativeEvent.data);
            if (message.type === "boot") setReady(true);
            if (message.type === "status" || message.type === "error") setState(message.message);
            if (message.type === "ready") setState("");
            if (message.type === "ready" || message.type === "error") setWorking(false);
          } catch {}
        }}
        style={{ backgroundColor: "#000000" }}
      />
      {state !== "" && (
        <View pointerEvents="none" style={styles.overlay}>
          {working && <ActivityIndicator color={theme.sky} />}
          <Text style={styles.label}>{state}</Text>
        </View>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#000000" },
  overlay: {
    position: "absolute",
    top: 12,
    alignSelf: "center",
    backgroundColor: theme.panel,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.line,
    padding: 10,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
  },
  label: { color: theme.text, fontSize: 14 },
});
