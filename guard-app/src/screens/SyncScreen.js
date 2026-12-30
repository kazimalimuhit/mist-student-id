import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { DemoBanner } from "../components/DemoBanner";
import { loadServerUrl, syncFromServer } from "../sync";

export function SyncScreen({
  offlineCache,
  useWrongServerKey,
  onToggleWrongServerKey,
  onSynced,
  onOpenScanner,
}) {
  const [serverUrl, setServerUrl] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState(null);
  const [statusMsg, setStatusMsg] = useState(null);

  useEffect(() => {
    loadServerUrl().then(setServerUrl);
  }, []);

  async function handleSync() {
    setSyncing(true);
    setError(null);
    setStatusMsg(null);
    try {
      const cache = await syncFromServer(serverUrl);
      onSynced(cache);
      setStatusMsg(
        `Cached ${Object.keys(cache.photoMap).length} photos & ${cache.blocked.length} blocked — ready offline.`
      );
    } catch (e) {
      setError(e.message || "Failed to sync from DEMO server");
    } finally {
      setSyncing(false);
    }
  }

  const cachedStudents = offlineCache?.students || [];
  const cachedBlocked = offlineCache?.blocked || [];
  const photoCount = Object.keys(offlineCache?.photoMap || {}).length;

  return (
    <View style={styles.root}>
      <DemoBanner subtitle="Offline Gate Verification" variant="light" />
      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.heading}>Offline Sync</Text>
        <Text style={styles.lead}>
          Pull the server key, student photos, and blocked list once while online.
        </Text>

        {offlineCache && (
          <TouchableOpacity
            style={styles.scannerCta}
            onPress={onOpenScanner}
            activeOpacity={0.86}
          >
            <View style={styles.scannerCtaLeft}>
              <View style={styles.scannerOrb} />
              <View>
                <Text style={styles.scannerCtaTitle}>Open Gate Scanner</Text>
                <Text style={styles.scannerCtaSub}>
                  {photoCount} cached · works in Airplane Mode
                </Text>
              </View>
            </View>
            <Text style={styles.scannerArrow}>→</Text>
          </TouchableOpacity>
        )}

        <View style={styles.card}>
          <Text style={styles.sectionLabel}>DEMO SERVER</Text>
          <TextInput
            style={styles.input}
            value={serverUrl}
            onChangeText={setServerUrl}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="http://192.168.1.x:3001"
            placeholderTextColor="#9CA3AF"
          />

          <TouchableOpacity
            style={[styles.syncBtn, syncing && styles.disabledBtn]}
            onPress={handleSync}
            disabled={syncing}
            activeOpacity={0.85}
          >
            {syncing ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <Text style={styles.syncBtnText}>
                {offlineCache ? "Refresh Offline Cache" : "Sync for Offline Use"}
              </Text>
            )}
          </TouchableOpacity>

          {statusMsg && <Text style={styles.successText}>{statusMsg}</Text>}
          {error && <Text style={styles.errorText}>{error}</Text>}
        </View>

        {offlineCache && (
          <>
            <View style={styles.card}>
              <View style={styles.cardHeaderRow}>
                <Text style={styles.sectionLabel}>CACHED PHOTOS</Text>
                <Text style={styles.countPill}>{photoCount}</Text>
              </View>

              <View style={styles.avatarRow}>
                {cachedStudents.map((s) => {
                  const uri = offlineCache.photoMap?.[s.studentId];
                  return (
                    <View key={s.studentId} style={styles.avatarTile}>
                      {uri ? (
                        <Image source={{ uri }} style={styles.avatar} />
                      ) : (
                        <View style={styles.avatarFallback} />
                      )}
                      <Text style={styles.avatarLabel} numberOfLines={1}>
                        {s.studentId.replace("DEMO-2026-", "#")}
                      </Text>
                    </View>
                  );
                })}
              </View>

              <View style={styles.divider} />
              <Text style={styles.metaLine}>
                Synced {new Date(offlineCache.syncedAt * 1000).toLocaleString()}
              </Text>
              <Text
                style={styles.keyLine}
                numberOfLines={1}
                ellipsizeMode="middle"
              >
                Key · {offlineCache.serverPublicKey}
              </Text>
            </View>

            <View style={styles.card}>
              <View style={styles.cardHeaderRow}>
                <Text style={styles.sectionLabel}>BLOCKED LIST</Text>
                <Text style={styles.countPill}>{cachedBlocked.length}</Text>
              </View>

              {cachedBlocked.length === 0 ? (
                <Text style={styles.emptyText}>No blocked students.</Text>
              ) : (
                cachedBlocked.map((b) => (
                  <View key={b.studentId} style={styles.blockedRow}>
                    <View style={styles.blockedDot} />
                    <View style={styles.flex1}>
                      <Text style={styles.blockedId}>{b.studentId}</Text>
                      <Text style={styles.blockedReason}>{b.reason}</Text>
                    </View>
                  </View>
                ))
              )}
            </View>

            <View style={styles.card}>
              <View style={styles.switchRow}>
                <View style={styles.flex1}>
                  <Text style={styles.sectionLabel}>DEMO FAILURE TEST</Text>
                  <Text style={styles.switchTitle}>Wrong Server Key</Text>
                  <Text style={styles.metaLine}>
                    Simulate key mismatch so every scanned pass is rejected.
                  </Text>
                </View>
                <Switch
                  value={useWrongServerKey}
                  onValueChange={onToggleWrongServerKey}
                  trackColor={{ false: "#E5E7EB", true: "#FCA5A5" }}
                  thumbColor={useWrongServerKey ? "#DC2626" : "#FFFFFF"}
                />
              </View>
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#F7F7F5" },
  container: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 44 },
  flex1: { flex: 1, paddingRight: 12 },

  heading: {
    fontSize: 28,
    fontWeight: "700",
    letterSpacing: -0.6,
    color: "#111827",
  },
  lead: {
    fontSize: 14,
    lineHeight: 20,
    color: "#6B7280",
    marginTop: 6,
    marginBottom: 20,
  },

  scannerCta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#111827",
    borderRadius: 22,
    paddingHorizontal: 20,
    paddingVertical: 18,
    marginBottom: 16,
  },
  scannerCtaLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  scannerOrb: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: "#34D399",
  },
  scannerCtaTitle: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
  scannerCtaSub: {
    color: "rgba(255, 255, 255, 0.65)",
    fontSize: 12,
    marginTop: 2,
  },
  scannerArrow: {
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "400",
  },

  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#ECEAE4",
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.5,
    color: "#9CA3AF",
    marginBottom: 8,
  },
  countPill: {
    fontSize: 11,
    fontWeight: "700",
    color: "#374151",
    backgroundColor: "#F3F4F6",
    paddingHorizontal: 9,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: "hidden",
  },
  input: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    backgroundColor: "#F9FAFB",
    color: "#111827",
  },
  syncBtn: {
    backgroundColor: "#1F2937",
    borderRadius: 999,
    paddingVertical: 13,
    alignItems: "center",
    marginTop: 12,
  },
  disabledBtn: { opacity: 0.55 },
  syncBtnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 14 },
  successText: {
    color: "#059669",
    fontSize: 12,
    fontWeight: "600",
    marginTop: 10,
  },
  errorText: {
    color: "#DC2626",
    fontSize: 12,
    fontWeight: "600",
    marginTop: 10,
  },

  avatarRow: { flexDirection: "row", flexWrap: "wrap", gap: 14 },
  avatarTile: { alignItems: "center", width: 58 },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1.5,
    borderColor: "#ECEAE4",
  },
  avatarFallback: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "#E5E7EB",
  },
  avatarLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: "#4B5563",
    marginTop: 6,
  },
  divider: {
    height: 1,
    backgroundColor: "#F3F4F6",
    marginVertical: 14,
  },
  metaLine: { fontSize: 12, color: "#6B7280", lineHeight: 17 },
  keyLine: {
    fontSize: 11,
    fontFamily: "monospace",
    color: "#9CA3AF",
    marginTop: 4,
  },

  emptyText: { fontSize: 13, color: "#6B7280" },
  blockedRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: "#FEF2F2",
    borderRadius: 14,
    padding: 12,
    marginTop: 6,
  },
  blockedDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#DC2626",
    marginTop: 5,
  },
  blockedId: { fontSize: 13, fontWeight: "700", color: "#991B1B" },
  blockedReason: { fontSize: 12, color: "#7F1D1D", marginTop: 2 },

  switchRow: { flexDirection: "row", alignItems: "center" },
  switchTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#111827",
    marginBottom: 2,
  },
});
