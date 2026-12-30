import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { DemoBanner } from "../components/DemoBanner";
import { loadServerUrl, saveServerUrl } from "../storage";

const AVATAR_TONES = [
  { bg: "#E4EDE8", fg: "#1E4D3B" },
  { bg: "#E6E9F2", fg: "#263B6A" },
  { bg: "#F2E7E1", fg: "#7A3B26" },
  { bg: "#ECE6F0", fg: "#4C2E66" },
];

function getInitials(name) {
  if (!name) return "ST";
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] || "") + (parts[1]?.[0] || parts[0]?.[1] || "")).toUpperCase();
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 45000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err && err.name === "AbortError") {
      throw new Error(
        `Connection timed out after ${timeoutMs / 1000}s reaching ${url}. If hosted on a free cloud tier, try again in a few seconds.`
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export function LoginScreen({ deviceKeys, onPassIssued }) {
  const [serverUrl, setServerUrl] = useState("");
  const [students, setStudents] = useState([]);
  const [studentId, setStudentId] = useState("DEMO-2026-001");
  const [demoCode, setDemoCode] = useState("1111");
  const [loadingList, setLoadingList] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [connected, setConnected] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    loadServerUrl().then((url) => {
      setServerUrl(url);
      fetchDemoStudents(url);
    });
  }, []);

  async function fetchDemoStudents(urlToUse) {
    const cleanUrl = (urlToUse || serverUrl).trim().replace(/\/+$/, "");
    if (!cleanUrl) return;
    setLoadingList(true);
    setError(null);
    setConnected(false);
    try {
      await saveServerUrl(cleanUrl);
      const res = await fetchWithTimeout(`${cleanUrl}/api/demo/students`, {}, 45000);
      if (!res.ok) throw new Error(`Server returned HTTP ${res.status}`);
      const data = await res.json();
      setStudents(data.students || []);
      setConnected(true);
    } catch (e) {
      setShowAdvanced(true);
      setError(
        e.message ||
          `Could not reach DEMO server at ${cleanUrl}. Enter your PC's LAN IP and tap Connect.`
      );
    } finally {
      setLoadingList(false);
    }
  }

  async function handleMockLogin() {
    const cleanUrl = serverUrl.trim().replace(/\/+$/, "");
    setSubmitting(true);
    setError(null);

    try {
      await saveServerUrl(cleanUrl);

      // 1. Mock login (fake student + 4-digit mock code only)
      const loginRes = await fetchWithTimeout(
        `${cleanUrl}/api/auth/mock-login`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studentId: studentId.trim(),
            demoCode: demoCode.trim(),
          }),
        },
        45000
      );
      const loginData = await loginRes.json();
      if (!loginRes.ok) {
        throw new Error(loginData.error || "Mock login failed");
      }

      // 2. Request server-signed pass bound to this phone's Ed25519 public key
      const issueRes = await fetchWithTimeout(
        `${cleanUrl}/api/passes/issue`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            demoToken: loginData.demoToken,
            devicePublicKey: deviceKeys.publicKey,
          }),
        },
        45000
      );
      const issueData = await issueRes.json();
      if (!issueRes.ok) {
        throw new Error(issueData.error || "Pass issuance failed");
      }

      await onPassIssued({
        signedPass: issueData.signedPass,
        serverPublicKey: issueData.serverPublicKey,
        serverUrl: cleanUrl,
        department: loginData.student.department,
        savedAt: Math.floor(Date.now() / 1000),
      });
    } catch (e) {
      setError(e.message || "Unexpected error during mock login");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View style={styles.root}>
      <DemoBanner subtitle="Offline Cryptographic Student ID" />
      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          <Text style={styles.heading}>Choose a Pass</Text>
          <Text style={styles.lead}>
            Select a demo student to bind a signed pass to this device’s Ed25519 key.
          </Text>
        </View>

        {/* Tactile Student Picker */}
        {students.length > 0 && (
          <View style={styles.studentList}>
            {students.map((s, idx) => {
              const selected = s.studentId === studentId;
              const tone = AVATAR_TONES[idx % AVATAR_TONES.length];
              const statusDotColor = s.isBlocked
                ? "#DC2626"
                : s.defaultExpired
                ? "#D97706"
                : "#10B981";
              const statusLabel = s.isBlocked
                ? "Blocked"
                : s.defaultExpired
                ? "Expired"
                : "Active";

              return (
                <TouchableOpacity
                  key={s.studentId}
                  style={[styles.studentCard, selected && styles.studentCardSelected]}
                  onPress={() => {
                    setStudentId(s.studentId);
                    setDemoCode(s.demoCode);
                  }}
                  activeOpacity={0.8}
                >
                  <View style={[styles.monogram, { backgroundColor: tone.bg }]}>
                    <Text style={[styles.monogramText, { color: tone.fg }]}>
                      {getInitials(s.name)}
                    </Text>
                  </View>

                  <View style={styles.flex1}>
                    <Text style={styles.studentName}>{s.name}</Text>
                    <Text style={styles.studentMeta}>{s.studentId}</Text>
                  </View>

                  <View style={styles.statusChip}>
                    <View
                      style={[styles.statusDot, { backgroundColor: statusDotColor }]}
                    />
                    <Text style={styles.statusLabel}>{statusLabel}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {error && <Text style={styles.errorText}>{error}</Text>}

        {/* Primary Minimalist CTA */}
        <TouchableOpacity
          style={[styles.primaryBtn, submitting && styles.disabledBtn]}
          onPress={handleMockLogin}
          disabled={submitting}
          activeOpacity={0.86}
        >
          {submitting ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <Text style={styles.primaryBtnText}>Issue Digital Pass →</Text>
          )}
        </TouchableOpacity>

        {/* Collapsible Server & Credentials Drawer */}
        <TouchableOpacity
          style={styles.drawerToggle}
          onPress={() => setShowAdvanced((v) => !v)}
          activeOpacity={0.75}
        >
          <View style={styles.drawerToggleLeft}>
            <View
              style={[
                styles.connDot,
                { backgroundColor: connected ? "#10B981" : "#D97706" },
              ]}
            />
            <Text style={styles.drawerToggleText}>
              {connected ? "Server connected" : "Server & manual login"}
            </Text>
          </View>
          <Text style={styles.drawerChevron}>{showAdvanced ? "Hide" : "Edit"}</Text>
        </TouchableOpacity>

        {(showAdvanced || !connected) && (
          <View style={styles.advancedCard}>
            <Text style={styles.fieldLabel}>DEMO SERVER</Text>
            <View style={styles.row}>
              <TextInput
                style={[styles.input, styles.flex1]}
                value={serverUrl}
                onChangeText={setServerUrl}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="https://mist-student-id-server.onrender.com"
                placeholderTextColor="#9CA3AF"
              />
              <TouchableOpacity
                style={styles.connectBtn}
                onPress={() => fetchDemoStudents(serverUrl)}
                disabled={loadingList}
              >
                <Text style={styles.connectBtnText}>
                  {loadingList ? "…" : "Load"}
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.credRow}>
              <View style={styles.flex1}>
                <Text style={[styles.fieldLabel, { marginTop: 14 }]}>
                  STUDENT ID
                </Text>
                <TextInput
                  style={styles.input}
                  value={studentId}
                  onChangeText={setStudentId}
                  autoCapitalize="characters"
                  autoCorrect={false}
                />
              </View>
              <View style={styles.codeCol}>
                <Text style={[styles.fieldLabel, { marginTop: 14 }]}>CODE</Text>
                <TextInput
                  style={styles.input}
                  value={demoCode}
                  onChangeText={setDemoCode}
                  keyboardType="number-pad"
                  maxLength={6}
                />
              </View>
            </View>

            <View style={styles.keyFooter}>
              <Text style={styles.keyLabel}>
                DEVICE KEY · {deviceKeys.storageBackend}
              </Text>
              <Text style={styles.keyValue} numberOfLines={1} ellipsizeMode="middle">
                {deviceKeys.publicKey}
              </Text>
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#F5F4F0" },
  container: { paddingHorizontal: 22, paddingTop: 10, paddingBottom: 44 },
  flex1: { flex: 1 },

  hero: { marginBottom: 22 },
  heading: {
    fontSize: 30,
    fontWeight: "700",
    letterSpacing: -0.7,
    color: "#141413",
  },
  lead: {
    fontSize: 14,
    lineHeight: 20,
    color: "#78756E",
    marginTop: 6,
  },

  studentList: {
    gap: 10,
    marginBottom: 18,
  },
  studentCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 14,
    borderWidth: 1.5,
    borderColor: "#EBE8E1",
  },
  studentCardSelected: {
    borderColor: "#141413",
    backgroundColor: "#FFFFFF",
  },
  monogram: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  monogramText: {
    fontSize: 14,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  studentName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#141413",
  },
  studentMeta: {
    fontSize: 12,
    fontFamily: "monospace",
    color: "#78756E",
    marginTop: 2,
  },
  statusChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "#F5F4F0",
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: "#4B4944",
  },

  errorText: {
    color: "#B91C1C",
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 12,
    lineHeight: 18,
  },

  primaryBtn: {
    backgroundColor: "#141413",
    borderRadius: 999,
    paddingVertical: 16,
    alignItems: "center",
  },
  disabledBtn: { opacity: 0.55 },
  primaryBtnText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 15,
    letterSpacing: 0.2,
  },

  drawerToggle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 18,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: "#ECEAE3",
  },
  drawerToggleLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  connDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  drawerToggleText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#3F3D39",
  },
  drawerChevron: {
    fontSize: 12,
    fontWeight: "700",
    color: "#78756E",
  },

  advancedCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 18,
    marginTop: 10,
    borderWidth: 1,
    borderColor: "#EBE8E1",
  },
  fieldLabel: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.4,
    color: "#8C8982",
    marginBottom: 6,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  credRow: { flexDirection: "row", gap: 10 },
  codeCol: { width: 92 },
  input: {
    borderWidth: 1,
    borderColor: "#E5E2DA",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: "#FAF9F6",
    color: "#141413",
  },
  connectBtn: {
    backgroundColor: "#141413",
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 12,
  },
  connectBtnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 13 },

  keyFooter: {
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#F0EEE8",
  },
  keyLabel: {
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1.2,
    color: "#9A968E",
  },
  keyValue: {
    fontSize: 11,
    fontFamily: "monospace",
    color: "#57544E",
    marginTop: 3,
  },
});
