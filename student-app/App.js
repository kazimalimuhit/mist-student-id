import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { LoginScreen } from "./src/screens/LoginScreen";
import { PassScreen } from "./src/screens/PassScreen";
import {
  clearPassRecord,
  getOrCreateDeviceKeyPair,
  loadPassRecord,
  savePassRecord,
} from "./src/storage";

export default function App() {
  const [ready, setReady] = useState(false);
  const [deviceKeys, setDeviceKeys] = useState(null);
  const [passRecord, setPassRecord] = useState(null);

  useEffect(() => {
    (async () => {
      const keys = await getOrCreateDeviceKeyPair();
      const savedPass = await loadPassRecord();
      setDeviceKeys(keys);
      setPassRecord(savedPass);
      setReady(true);
    })();
  }, []);

  async function handlePassIssued(record) {
    await savePassRecord(record);
    setPassRecord(record);
  }

  async function handleSignOut() {
    await clearPassRecord();
    setPassRecord(null);
  }

  if (!ready || !deviceKeys) {
    return (
      <SafeAreaView style={styles.loadingRoot}>
        <StatusBar style="dark" />
        <View style={styles.center}>
          <ActivityIndicator size="small" color="#141413" />
          <Text style={styles.loadingText}>Initializing device keys…</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="dark" />
      {passRecord ? (
        <PassScreen
          passRecord={passRecord}
          deviceKeys={deviceKeys}
          onSignOut={handleSignOut}
        />
      ) : (
        <LoginScreen
          deviceKeys={deviceKeys}
          onPassIssued={handlePassIssued}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#F5F4F0" },
  loadingRoot: { flex: 1, backgroundColor: "#F5F4F0" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  loadingText: {
    color: "#78756E",
    fontSize: 13,
    fontWeight: "500",
    letterSpacing: 0.2,
  },
});
