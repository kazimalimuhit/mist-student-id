import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import QRCode from "react-native-qrcode-svg";
import { createQrToken } from "@demo-id/crypto";
import { DemoBanner } from "../components/DemoBanner";

const REFRESH_INTERVAL_SECONDS = 30;

function formatDate(unixSeconds) {
  return new Date(unixSeconds * 1000).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatTime(unixSeconds) {
  return new Date(unixSeconds * 1000).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function PassScreen({ passRecord, deviceKeys, onSignOut }) {
  const { signedPass, department } = passRecord;
  const payload = signedPass.payload;

  // "normal" | "old_screenshot" | "edited_pass"
  const [testMode, setTestMode] = useState("normal");
  const [toolsOpen, setToolsOpen] = useState(false);
  const [qrValue, setQrValue] = useState("");
  const [qrSigPreview, setQrSigPreview] = useState("");
  const [qrIssuedAt, setQrIssuedAt] = useState(0);
  const [rotationCount, setRotationCount] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(REFRESH_INTERVAL_SECONDS);

  // Subtle living animations
  const pulseAnim = useRef(new Animated.Value(0)).current;
  const qrTapScale = useRef(new Animated.Value(1)).current;
  const progressAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulseAnim]);

  const startProgressBar = useCallback(() => {
    progressAnim.setValue(1);
    Animated.timing(progressAnim, {
      toValue: 0,
      duration: REFRESH_INTERVAL_SECONDS * 1000,
      easing: Easing.linear,
      useNativeDriver: false,
    }).start();
  }, [progressAnim]);

  const buildTokenForMode = useCallback(
    (mode) => {
      const now = Math.floor(Date.now() / 1000);
      let passToSign = signedPass;
      let tsToSign = now;

      if (mode === "old_screenshot") {
        tsToSign = now - 75;
      } else if (mode === "edited_pass") {
        passToSign = {
          ...signedPass,
          payload: {
            ...signedPass.payload,
            name: `${signedPass.payload.name} (EDITED)`,
          },
        };
      }

      const token = createQrToken(passToSign, deviceKeys.privateKey, tsToSign);
      const parsed = JSON.parse(token);
      setQrValue(token);
      setQrSigPreview(parsed.deviceSig.slice(0, 10));
      setQrIssuedAt(tsToSign);
      setRotationCount((c) => c + 1);
      setSecondsLeft(REFRESH_INTERVAL_SECONDS);

      if (mode === "normal") {
        startProgressBar();
      } else {
        progressAnim.stopAnimation();
        progressAnim.setValue(1);
      }
    },
    [signedPass, deviceKeys.privateKey, startProgressBar, progressAnim]
  );

  // Generate QR immediately and rotate every 30 seconds in normal mode (works 100% offline)
  useEffect(() => {
    buildTokenForMode(testMode);

    if (testMode !== "normal") {
      return undefined;
    }

    const tick = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          buildTokenForMode("normal");
          return REFRESH_INTERVAL_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(tick);
  }, [testMode, buildTokenForMode]);

  function handleTapQr() {
    Animated.sequence([
      Animated.timing(qrTapScale, {
        toValue: 0.96,
        duration: 90,
        useNativeDriver: true,
      }),
      Animated.spring(qrTapScale, {
        toValue: 1,
        tension: 140,
        friction: 8,
        useNativeDriver: true,
      }),
    ]).start();
    buildTokenForMode(testMode);
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  const isPassExpired = nowSeconds > payload.expiresAt;
  const isTestActive = testMode !== "normal";

  const sealScale = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.85, 1.35],
  });
  const sealOpacity = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.7, 0.15],
  });

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["0%", "100%"],
  });

  return (
    <View style={styles.root}>
      <DemoBanner
        subtitle="Works offline · Airplane Mode ready"
        rightSlot={
          <TouchableOpacity
            style={styles.switchChip}
            onPress={onSignOut}
            activeOpacity={0.75}
          >
            <Text style={styles.switchChipText}>Switch</Text>
          </TouchableOpacity>
        }
      />

      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        {/* Unified Boarding-Pass Artifact */}
        <View style={styles.ticketShadow}>
          {/* Top Identity Stub (Editorial Ink) */}
          <View
            style={[
              styles.ticketTop,
              isTestActive && styles.ticketTopWarn,
            ]}
          >
            {/* Subtle organic geometric watermark */}
            <View style={styles.watermarkRingLarge} pointerEvents="none" />
            <View style={styles.watermarkRingSmall} pointerEvents="none" />

            <View style={styles.stubHeader}>
              <Text style={styles.stubEyebrow}>CAMPUS GATE PASS</Text>
              <View style={styles.liveSeal}>
                <View style={styles.sealDotWrap}>
                  <Animated.View
                    style={[
                      styles.sealPulse,
                      {
                        backgroundColor: isTestActive ? "#FCA5A5" : "#34D399",
                        opacity: sealOpacity,
                        transform: [{ scale: sealScale }],
                      },
                    ]}
                  />
                  <View
                    style={[
                      styles.sealCore,
                      { backgroundColor: isTestActive ? "#F87171" : "#34D399" },
                    ]}
                  />
                </View>
                <Text style={styles.liveSealText}>
                  {isTestActive ? "TEST MODE" : "LIVE OFFLINE"}
                </Text>
              </View>
            </View>

            <Text style={styles.studentName}>{payload.name}</Text>
            <View style={styles.identitySubRow}>
              <Text style={styles.studentId}>{payload.studentId}</Text>
              {department ? (
                <Text style={styles.department} numberOfLines={1}>
                  · {department}
                </Text>
              ) : null}
            </View>

            <View style={styles.datesRow}>
              <View style={styles.dateCol}>
                <Text style={styles.dateLabel}>ISSUED</Text>
                <Text style={styles.dateValue}>{formatDate(payload.issuedAt)}</Text>
              </View>
              <View style={styles.dateCol}>
                <Text style={styles.dateLabel}>VALID UNTIL</Text>
                <Text
                  style={[
                    styles.dateValue,
                    isPassExpired && { color: "#FCA5A5" },
                  ]}
                >
                  {formatDate(payload.expiresAt)}
                  {isPassExpired ? " · EXPIRED" : ""}
                </Text>
              </View>
            </View>
          </View>

          {/* Creative Ticket Perforation Seam + Live Progress Wave */}
          <View style={styles.seamRow}>
            <View style={styles.notchLeft} />
            <View style={styles.seamTrack}>
              <Animated.View
                style={[
                  styles.seamFill,
                  {
                    width: progressWidth,
                    backgroundColor: isTestActive ? "#DC2626" : "#141413",
                  },
                ]}
              />
            </View>
            <View style={styles.notchRight} />
          </View>

          {/* Bottom Luminous QR Chamber */}
          <View style={styles.ticketBottom}>
            {isTestActive && (
              <View style={styles.testAlertPill}>
                <Text style={styles.testAlertText}>
                  {testMode === "old_screenshot"
                    ? "75s Old Screenshot · Should Reject"
                    : "Tampered Name · Should Reject"}
                </Text>
              </View>
            )}

            <TouchableOpacity
              onPress={handleTapQr}
              activeOpacity={0.92}
              style={styles.qrTouchArea}
            >
              <Animated.View
                style={[
                  styles.qrFrame,
                  isTestActive && styles.qrFrameWarn,
                  { transform: [{ scale: qrTapScale }] },
                ]}
              >
                {/* Minimalist corner registration marks */}
                <View style={[styles.regMark, styles.regTL]} />
                <View style={[styles.regMark, styles.regTR]} />
                <View style={[styles.regMark, styles.regBL]} />
                <View style={[styles.regMark, styles.regBR]} />

                {qrValue ? (
                  <QRCode
                    value={qrValue}
                    size={212}
                    ecl="L"
                    color="#141413"
                    backgroundColor="#FFFFFF"
                  />
                ) : (
                  <View style={styles.qrLoading}>
                    <Text style={styles.qrLoadingText}>Signing…</Text>
                  </View>
                )}
              </Animated.View>
            </TouchableOpacity>

            <View style={styles.qrFooter}>
              <Text style={styles.countdownText}>
                {isTestActive
                  ? "Auto-rotation paused"
                  : `Rotates in ${String(secondsLeft).padStart(2, "0")}s`}
              </Text>
              <Text style={styles.sigText}>
                #{rotationCount} · {qrIssuedAt ? formatTime(qrIssuedAt) : "--"} ·{" "}
                {qrSigPreview}…
              </Text>
              <Text style={styles.tapWhisper}>Tap QR to rotate now</Text>
            </View>
          </View>
        </View>

        {/* Minimalist Bottom Utility Pill */}
        <View style={styles.bottomBar}>
          <TouchableOpacity
            style={[
              styles.toolsPill,
              isTestActive && styles.toolsPillWarn,
            ]}
            onPress={() => setToolsOpen(true)}
            activeOpacity={0.8}
          >
            <View
              style={[
                styles.toolsDot,
                { backgroundColor: isTestActive ? "#DC2626" : "#78756E" },
              ]}
            />
            <Text
              style={[
                styles.toolsPillText,
                isTestActive && styles.toolsPillTextWarn,
              ]}
            >
              {isTestActive
                ? `Demo Test: ${
                    testMode === "old_screenshot" ? "Old Screenshot" : "Edited Pass"
                  }`
                : "Demo Test Modes & Device Key"}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Clean Bottom Sheet for Demo Test Modes & Device Key */}
      <Modal
        visible={toolsOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setToolsOpen(false)}
      >
        <TouchableOpacity
          style={styles.sheetBackdrop}
          activeOpacity={1}
          onPress={() => setToolsOpen(false)}
        >
          <TouchableOpacity activeOpacity={1} style={styles.sheetCard}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetEyebrow}>DEMO TOOLS</Text>
            <Text style={styles.sheetTitle}>Failure Test Modes</Text>
            <Text style={styles.sheetSub}>
              Switch modes to verify offline rejection on the Guard scanner.
            </Text>

            <View style={styles.modeStack}>
              {[
                {
                  id: "normal",
                  label: "Normal Live Pass",
                  desc: "Valid pass rotating every 30 seconds",
                  danger: false,
                },
                {
                  id: "old_screenshot",
                  label: "Old Screenshot (75s)",
                  desc: "Simulates a stale screenshot beyond 60s window",
                  danger: true,
                },
                {
                  id: "edited_pass",
                  label: "Edited Pass Name",
                  desc: "Simulates tampering after server signing",
                  danger: true,
                },
              ].map((m) => {
                const active = testMode === m.id;
                return (
                  <TouchableOpacity
                    key={m.id}
                    style={[
                      styles.modeOption,
                      active &&
                        (m.danger
                          ? styles.modeOptionDanger
                          : styles.modeOptionActive),
                    ]}
                    onPress={() => {
                      setTestMode(m.id);
                      setToolsOpen(false);
                    }}
                    activeOpacity={0.8}
                  >
                    <View style={styles.flex1}>
                      <Text
                        style={[
                          styles.modeOptionLabel,
                          active && styles.modeOptionLabelActive,
                        ]}
                      >
                        {m.label}
                      </Text>
                      <Text
                        style={[
                          styles.modeOptionDesc,
                          active && styles.modeOptionDescActive,
                        ]}
                      >
                        {m.desc}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.radioOuter,
                        active && styles.radioOuterActive,
                      ]}
                    >
                      {active && <View style={styles.radioInner} />}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.sheetKeyBox}>
              <Text style={styles.sheetKeyLabel}>
                BOUND PHONE PUBLIC KEY · {deviceKeys.storageBackend}
              </Text>
              <Text
                style={styles.sheetKeyValue}
                numberOfLines={1}
                ellipsizeMode="middle"
              >
                {payload.devicePublicKey}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.sheetCloseBtn}
              onPress={() => setToolsOpen(false)}
            >
              <Text style={styles.sheetCloseText}>Done</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#F5F4F0" },
  flex1: { flex: 1 },
  container: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 36,
  },

  switchChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "#EAE6DC",
  },
  switchChipText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#141413",
  },

  ticketShadow: {
    borderRadius: 28,
    shadowColor: "#141413",
    shadowOpacity: 0.08,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 5,
  },
  ticketTop: {
    backgroundColor: "#141413",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 24,
    paddingTop: 22,
    paddingBottom: 24,
    overflow: "hidden",
  },
  ticketTopWarn: {
    backgroundColor: "#3B0D11",
  },
  watermarkRingLarge: {
    position: "absolute",
    right: -46,
    top: -46,
    width: 170,
    height: 170,
    borderRadius: 85,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.07)",
  },
  watermarkRingSmall: {
    position: "absolute",
    right: -12,
    top: -12,
    width: 102,
    height: 102,
    borderRadius: 51,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.06)",
  },

  stubHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18,
  },
  stubEyebrow: {
    color: "rgba(255, 255, 255, 0.5)",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.8,
  },
  liveSeal: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  sealDotWrap: {
    width: 10,
    height: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  sealPulse: {
    position: "absolute",
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  sealCore: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  liveSealText: {
    color: "rgba(255, 255, 255, 0.85)",
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1.2,
  },

  studentName: {
    color: "#FFFFFF",
    fontSize: 26,
    fontWeight: "700",
    letterSpacing: -0.5,
  },
  identitySubRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 4,
  },
  studentId: {
    color: "rgba(255, 255, 255, 0.72)",
    fontSize: 13,
    fontFamily: "monospace",
    fontWeight: "600",
  },
  department: {
    color: "rgba(255, 255, 255, 0.5)",
    fontSize: 13,
    flexShrink: 1,
  },

  datesRow: {
    flexDirection: "row",
    marginTop: 22,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: "rgba(255, 255, 255, 0.1)",
    gap: 20,
  },
  dateCol: { flex: 1 },
  dateLabel: {
    color: "rgba(255, 255, 255, 0.42)",
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1.4,
  },
  dateValue: {
    color: "#F8FAFC",
    fontSize: 13,
    fontWeight: "600",
    marginTop: 4,
  },

  // Creative ticket perforation seam
  seamRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    height: 22,
  },
  notchLeft: {
    width: 11,
    height: 22,
    borderTopRightRadius: 11,
    borderBottomRightRadius: 11,
    backgroundColor: "#F5F4F0",
  },
  notchRight: {
    width: 11,
    height: 22,
    borderTopLeftRadius: 11,
    borderBottomLeftRadius: 11,
    backgroundColor: "#F5F4F0",
  },
  seamTrack: {
    flex: 1,
    height: 2.5,
    marginHorizontal: 10,
    backgroundColor: "#EFECE6",
    borderRadius: 999,
    overflow: "hidden",
  },
  seamFill: {
    height: "100%",
    borderRadius: 999,
  },

  ticketBottom: {
    backgroundColor: "#FFFFFF",
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    paddingHorizontal: 24,
    paddingTop: 14,
    paddingBottom: 24,
    alignItems: "center",
  },
  testAlertPill: {
    backgroundColor: "#FEF2F2",
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    marginBottom: 14,
  },
  testAlertText: {
    color: "#B91C1C",
    fontSize: 11,
    fontWeight: "700",
  },

  qrTouchArea: {
    alignItems: "center",
    justifyContent: "center",
  },
  qrFrame: {
    padding: 18,
    borderRadius: 22,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#EFECE6",
    position: "relative",
  },
  qrFrameWarn: {
    borderColor: "#FECACA",
    backgroundColor: "#FFFDFD",
  },
  regMark: {
    position: "absolute",
    width: 14,
    height: 14,
    borderColor: "#141413",
    opacity: 0.22,
  },
  regTL: {
    top: 8,
    left: 8,
    borderTopWidth: 2,
    borderLeftWidth: 2,
    borderTopLeftRadius: 5,
  },
  regTR: {
    top: 8,
    right: 8,
    borderTopWidth: 2,
    borderRightWidth: 2,
    borderTopRightRadius: 5,
  },
  regBL: {
    bottom: 8,
    left: 8,
    borderBottomWidth: 2,
    borderLeftWidth: 2,
    borderBottomLeftRadius: 5,
  },
  regBR: {
    bottom: 8,
    right: 8,
    borderBottomWidth: 2,
    borderRightWidth: 2,
    borderBottomRightRadius: 5,
  },
  qrLoading: {
    width: 212,
    height: 212,
    alignItems: "center",
    justifyContent: "center",
  },
  qrLoadingText: { color: "#78756E", fontSize: 13 },

  qrFooter: {
    alignItems: "center",
    marginTop: 18,
  },
  countdownText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#141413",
    letterSpacing: -0.2,
  },
  sigText: {
    marginTop: 4,
    fontSize: 11,
    fontFamily: "monospace",
    color: "#8C8982",
  },
  tapWhisper: {
    marginTop: 8,
    fontSize: 11,
    fontWeight: "500",
    color: "#A8A49C",
  },

  bottomBar: {
    alignItems: "center",
    marginTop: 20,
  },
  toolsPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#EAE6DC",
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 999,
  },
  toolsPillWarn: {
    backgroundColor: "#FEE2E2",
  },
  toolsDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  toolsPillText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#3F3D39",
  },
  toolsPillTextWarn: {
    color: "#991B1B",
  },

  // Bottom sheet
  sheetBackdrop: {
    flex: 1,
    backgroundColor: "rgba(20, 20, 19, 0.52)",
    justifyContent: "flex-end",
  },
  sheetCard: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 32,
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#E5E2DA",
    alignSelf: "center",
    marginBottom: 16,
  },
  sheetEyebrow: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.6,
    color: "#9A968E",
  },
  sheetTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#141413",
    marginTop: 3,
  },
  sheetSub: {
    fontSize: 13,
    color: "#78756E",
    marginTop: 4,
    marginBottom: 16,
  },
  modeStack: { gap: 10 },
  modeOption: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: "#EBE8E1",
    backgroundColor: "#FAF9F6",
  },
  modeOptionActive: {
    borderColor: "#141413",
    backgroundColor: "#141413",
  },
  modeOptionDanger: {
    borderColor: "#DC2626",
    backgroundColor: "#DC2626",
  },
  modeOptionLabel: {
    fontSize: 14,
    fontWeight: "700",
    color: "#141413",
  },
  modeOptionLabelActive: {
    color: "#FFFFFF",
  },
  modeOptionDesc: {
    fontSize: 12,
    color: "#78756E",
    marginTop: 2,
  },
  modeOptionDescActive: {
    color: "rgba(255, 255, 255, 0.78)",
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: "#CBC7BE",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 12,
  },
  radioOuterActive: {
    borderColor: "#FFFFFF",
  },
  radioInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#FFFFFF",
  },
  sheetKeyBox: {
    marginTop: 18,
    padding: 14,
    borderRadius: 14,
    backgroundColor: "#F5F4F0",
  },
  sheetKeyLabel: {
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1.2,
    color: "#8C8982",
  },
  sheetKeyValue: {
    fontSize: 11,
    fontFamily: "monospace",
    color: "#3F3D39",
    marginTop: 4,
  },
  sheetCloseBtn: {
    marginTop: 16,
    backgroundColor: "#141413",
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: "center",
  },
  sheetCloseText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
});
