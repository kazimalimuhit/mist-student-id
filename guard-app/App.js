import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { SyncScreen } from "./src/screens/SyncScreen";
import { ScannerScreen } from "./src/screens/ScannerScreen";
import { ResultScreen } from "./src/screens/ResultScreen";
import { loadOfflineCache } from "./src/sync";

export default function App() {
  const [ready, setReady] = useState(false);
  const [offlineCache, setOfflineCache] = useState(null);
  const [screen, setScreen] = useState("sync"); // "sync" | "scanner" | "result"
  const [scanOutcome, setScanOutcome] = useState(null);
  const [useWrongServerKey, setUseWrongServerKey] = useState(false);

  useEffect(() => {
    (async () => {
      const cached = await loadOfflineCache();
      setOfflineCache(cached);
      setScreen(cached ? "scanner" : "sync");
      setReady(true);
    })();
  }, []);

  if (!ready) {
    return (
      <SafeAreaView style={styles.loadingRoot}>
        <StatusBar style="dark" />
        <View style={styles.center}>
          <ActivityIndicator size="small" color="#111827" />
          <Text style={styles.loadingText}>Preparing offline cache…</Text>
        </View>
      </SafeAreaView>
    );
  }

  const isDarkScreen = screen === "scanner" || screen === "result";

  return (
    <SafeAreaView
      style={[
        styles.root,
        isDarkScreen ? styles.darkRoot : styles.syncRoot,
      ]}
    >
      <StatusBar style={isDarkScreen ? "light" : "dark"} />
      {screen === "sync" && (
        <SyncScreen
          offlineCache={offlineCache}
          useWrongServerKey={useWrongServerKey}
          onToggleWrongServerKey={setUseWrongServerKey}
          onSynced={(cache) => setOfflineCache(cache)}
          onOpenScanner={() => setScreen("scanner")}
        />
      )}
      {screen === "scanner" && (
        <ScannerScreen
          offlineCache={offlineCache}
          useWrongServerKey={useWrongServerKey}
          onVerified={(outcome) => {
            setScanOutcome(outcome);
            setScreen("result");
          }}
          onOpenSync={() => setScreen("sync")}
        />
      )}
      {screen === "result" && scanOutcome && (
        <ResultScreen
          scanOutcome={scanOutcome}
          offlineCache={offlineCache}
          onScanNext={() => {
            setScanOutcome(null);
            setScreen("scanner");
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  syncRoot: { backgroundColor: "#F7F7F5" },
  darkRoot: { backgroundColor: "#09090B" },
  loadingRoot: { flex: 1, backgroundColor: "#F7F7F5" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  loadingText: {
    color: "#6B7280",
    fontSize: 13,
    fontWeight: "500",
    letterSpacing: 0.3,
  },
});
