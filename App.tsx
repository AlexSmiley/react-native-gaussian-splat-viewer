import React, { useState } from "react";
import { SafeAreaView, Alert, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { importScene, SceneFile } from "./src/files";
import { theme } from "./src/theme";
import Viewer from "./src/Viewer";

export default function App() {
  const [scene, setScene] = useState<SceneFile | null>(null);
  const [busy, setBusy] = useState(false);
  async function open() {
    setBusy(true);
    try {
      const file = await importScene();
      if (file) setScene(file);
    } catch (e) {
      Alert.alert("Unable to open file", e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <SafeAreaView style={s.root}>
      <StatusBar style="light" />
      <View style={[s.tile, s.bar]}>
        {scene ? (
          <>
            <TouchableOpacity
              accessibilityRole="button"
              style={s.quiet}
              onPress={() => setScene(null)}
            >
              <Text style={s.quietLabel}>Close</Text>
            </TouchableOpacity>
            <Text style={s.name} numberOfLines={1}>
              {scene.name}
            </Text>
          </>
        ) : (
          <Text style={s.name}>Gaussian Splat Viewer</Text>
        )}
        <TouchableOpacity
          accessibilityRole="button"
          style={[s.button, busy && s.disabled]}
          disabled={busy}
          onPress={open}
        >
          <Text style={s.buttonLabel}>{busy ? "Opening…" : "Open file"}</Text>
        </TouchableOpacity>
      </View>
      {scene ? (
        <View style={[s.tile, s.focused, s.stage]}>
          <Viewer key={scene.uri} scene={scene} />
        </View>
      ) : (
        <View style={[s.tile, s.focused, s.stage, s.home]}>
          <Text style={s.headline}>Explore your 3D captures</Text>
          <Text style={s.body}>
            Open a .ply or .splat file from this device. Gaussian splats and point clouds both work.
          </Text>
          <View style={s.gestures}>
            {[
              ["Drag", "turn"],
              ["Pinch", "zoom"],
              ["Two fingers", "move"],
            ].map(([gesture, result]) => (
              <View key={gesture} style={s.gesture}>
                <Text style={s.label}>{gesture}</Text>
                <Text style={s.figure}>{result}</Text>
              </View>
            ))}
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.ink },
  tile: {
    margin: 8,
    marginBottom: 0,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.line,
    backgroundColor: theme.panel,
  },
  focused: { borderWidth: 2, borderColor: theme.sky, marginBottom: 8 },
  bar: { flexDirection: "row", alignItems: "center", gap: 12, padding: 8, paddingLeft: 14 },
  name: { color: theme.text, flex: 1, fontSize: 16, fontWeight: "500" },
  quiet: {
    minHeight: 44,
    marginLeft: -6,
    paddingHorizontal: 14,
    borderRadius: 8,
    justifyContent: "center",
    backgroundColor: theme.well,
  },
  quietLabel: { color: theme.text, fontSize: 15 },
  button: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 8,
    justifyContent: "center",
    backgroundColor: theme.sky,
  },
  disabled: { opacity: 0.5 },
  buttonLabel: { color: "#06131f", fontWeight: "500", fontSize: 15 },
  stage: { flex: 1, overflow: "hidden" },
  home: { justifyContent: "flex-end", padding: 22 },
  headline: { fontSize: 42, lineHeight: 48, fontWeight: "200", color: theme.ice },
  body: { color: theme.muted, fontSize: 16, lineHeight: 24, marginTop: 14 },
  gestures: { flexDirection: "row", gap: 20, marginTop: 28 },
  gesture: { borderLeftWidth: 1, borderLeftColor: theme.line, paddingLeft: 12 },
  label: { color: theme.muted, fontSize: 13 },
  figure: { color: theme.text, fontSize: 20, fontWeight: "300" },
});
