import React, { useEffect, useRef } from "react";
import {
  Animated,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

function formatDate(unixSeconds) {
  return new Date(unixSeconds * 1000).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function ResultScreen({ scanOutcome, offlineCache, onScanNext }) {
  const { result, scannedAt } = scanOutcome;
  const isValid = result.valid === true;

  const studentId = result.student?.studentId;
  const localPhotoUri = studentId ? offlineCache?.photoMap?.[studentId] : null;
  const studentMeta = studentId
    ? (offlineCache?.students || []).find((s) => s.studentId === studentId)
    : null;

  const qrAgeSeconds =
    typeof result.qrTimestamp === "number"
      ? Math.max(0, scannedAt - result.qrTimestamp)
      : null;

  const slideAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(slideAnim, {
      toValue: 1,
      tension: 62,
      friction: 11,
      useNativeDriver: true,
    }).start();
  }, [slideAnim]);

  const sheetTranslateY = slideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [60, 0],
  });

  return (
    <View style={styles.root}>
      {/* Subtle colored atmospheric top peek above the white sheet */}
      <View
        style={[
          styles.topPeek,
          isValid ? styles.topPeekValid : styles.topPeekRejected,
        ]}
      >
        <View style={styles.sheetHandle} />
      </View>

      {/* Rounded-Top White Result Sheet */}
      <Animated.View
        style={[
          styles.sheet,
          {
            opacity: slideAnim,
            transform: [{ translateY: sheetTranslateY }],
          },
        ]}
      >
        <ScrollView
          contentContainerStyle={styles.sheetContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Sheet Header (Eyebrow + Title + Status Subtitle + Right Thumbnail) */}
          <View style={styles.headerRow}>
            <View style={styles.headerLeft}>
              <Text style={styles.eyebrow}>THIS PASS CONTAINS</Text>
              <View style={styles.titleRow}>
                <View
                  style={[
                    styles.statusIconBadge,
                    isValid ? styles.badgeValid : styles.badgeRejected,
                  ]}
                >
                  <Text style={styles.statusIconText}>
                    {isValid ? "✓" : "✕"}
                  </Text>
                </View>
                <Text style={styles.sheetTitle}>
                  {isValid ? "Valid Student ID" : "Pass Rejected"}
                </Text>
              </View>
              <Text style={styles.subEyebrow}>
                {isValid
                  ? "VERIFIED 100% OFFLINE · DEMO"
                  : "DO NOT ALLOW ENTRY · DEMO"}
              </Text>
            </View>

            {isValid ? (
              localPhotoUri ? (
                <View style={styles.thumbFrame}>
                  <Image source={{ uri: localPhotoUri }} style={styles.thumb} />
                </View>
              ) : (
                <View style={[styles.thumbFrame, styles.thumbFallback]}>
                  <Text style={styles.thumbFallbackText}>ID</Text>
                </View>
              )
            ) : (
              <View style={[styles.thumbFrame, styles.thumbRejected]}>
                <Text style={styles.thumbRejectedText}>!</Text>
              </View>
            )}
          </View>

          {/* Soft Gray Highlight Card */}
          <View
            style={[
              styles.highlightBox,
              !isValid && styles.highlightBoxRejected,
            ]}
          >
            {isValid ? (
              <>
                <Text style={styles.highlightTitle}>{result.student.name}</Text>
                <Text style={styles.highlightSub}>
                  {studentMeta?.department || "Demo University Student"}
                </Text>
              </>
            ) : (
              <>
                <Text style={styles.highlightTitleRejected}>
                  {result.reason}
                </Text>
                <Text style={styles.highlightCode}>CODE · {result.code}</Text>
              </>
            )}
          </View>

          {/* Clean Hairline-Divided Details List */}
          {isValid && (
            <View style={styles.detailList}>
              <View style={styles.detailRow}>
                <View>
                  <Text style={styles.detailLabel}>Student ID</Text>
                  <Text style={styles.detailValue}>
                    {result.student.studentId}
                  </Text>
                </View>
                <View style={styles.verifiedTag}>
                  <Text style={styles.verifiedTagText}>Allow</Text>
                </View>
              </View>

              <View style={styles.detailRow}>
                <View>
                  <Text style={styles.detailLabel}>Validity</Text>
                  <Text style={styles.detailValue}>
                    {formatDate(result.student.issuedAt)} —{" "}
                    {formatDate(result.student.expiresAt)}
                  </Text>
                </View>
              </View>

              {qrAgeSeconds !== null && (
                <View style={[styles.detailRow, styles.detailRowLast]}>
                  <View>
                    <Text style={styles.detailLabel}>QR Freshness</Text>
                    <Text style={styles.detailValue}>
                      {qrAgeSeconds}s old · Ed25519 signed
                    </Text>
                  </View>
                </View>
              )}
            </View>
          )}

          <Text style={styles.helperNote}>
            {isValid
              ? "Server signature, device signature, freshness (<60s), and offline blocked list all checked locally."
              : "Verified offline against the cached server public key and offline blocked list."}
          </Text>

          {/* Bold Glossy Black Primary Pill Button */}
          <TouchableOpacity
            style={styles.primaryCta}
            onPress={onScanNext}
            activeOpacity={0.86}
          >
            <Text style={styles.primaryCtaText}>Scan next student</Text>
          </TouchableOpacity>

          {/* Bottom Centered Circular Close Button */}
          <View style={styles.closeWrap}>
            <TouchableOpacity
              style={styles.closeCircle}
              onPress={onScanNext}
              activeOpacity={0.75}
              accessibilityLabel="Close result and return to scanner"
            >
              <Text style={styles.closeIcon}>✕</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#09090B",
  },
  topPeek: {
    height: 46,
    alignItems: "center",
    justifyContent: "flex-end",
    paddingBottom: 10,
  },
  topPeekValid: {
    backgroundColor: "#091A14",
  },
  topPeekRejected: {
    backgroundColor: "#1F0A0A",
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255, 255, 255, 0.35)",
  },

  sheet: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: "hidden",
  },
  sheetContent: {
    paddingHorizontal: 22,
    paddingTop: 22,
    paddingBottom: 28,
  },

  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 14,
  },
  headerLeft: {
    flex: 1,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: "600",
    letterSpacing: 1.2,
    color: "#71717A",
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 6,
  },
  statusIconBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeValid: {
    backgroundColor: "#10B981",
  },
  badgeRejected: {
    backgroundColor: "#EF4444",
  },
  statusIconText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },
  sheetTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#111114",
    letterSpacing: -0.3,
  },
  subEyebrow: {
    fontSize: 10,
    fontWeight: "600",
    letterSpacing: 1,
    color: "#9CA3AF",
    marginTop: 6,
  },

  thumbFrame: {
    width: 68,
    height: 68,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
    padding: 3,
    borderWidth: 1,
    borderColor: "#E4E4E7",
    shadowColor: "#000000",
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  thumb: {
    width: "100%",
    height: "100%",
    borderRadius: 11,
  },
  thumbFallback: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F4F4F5",
  },
  thumbFallbackText: {
    color: "#71717A",
    fontWeight: "700",
    fontSize: 16,
  },
  thumbRejected: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FEF2F2",
    borderColor: "#FECACA",
  },
  thumbRejectedText: {
    color: "#DC2626",
    fontWeight: "800",
    fontSize: 26,
  },

  highlightBox: {
    backgroundColor: "#F4F4F5",
    borderRadius: 18,
    paddingHorizontal: 18,
    paddingVertical: 16,
    marginTop: 20,
  },
  highlightBoxRejected: {
    backgroundColor: "#FEF2F2",
  },
  highlightTitle: {
    fontSize: 19,
    fontWeight: "700",
    color: "#111114",
  },
  highlightSub: {
    fontSize: 13,
    color: "#71717A",
    marginTop: 3,
  },
  highlightTitleRejected: {
    fontSize: 17,
    fontWeight: "700",
    color: "#991B1B",
    lineHeight: 23,
  },
  highlightCode: {
    fontSize: 12,
    fontFamily: "monospace",
    fontWeight: "700",
    color: "#B91C1C",
    marginTop: 6,
  },

  detailList: {
    marginTop: 14,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F1F3",
  },
  detailRowLast: {
    borderBottomWidth: 0,
  },
  detailLabel: {
    fontSize: 12,
    color: "#71717A",
  },
  detailValue: {
    fontSize: 15,
    fontWeight: "500",
    color: "#111114",
    marginTop: 3,
  },
  verifiedTag: {
    backgroundColor: "#ECFDF5",
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  verifiedTagText: {
    color: "#059669",
    fontSize: 12,
    fontWeight: "700",
  },

  helperNote: {
    marginTop: 14,
    fontSize: 13,
    lineHeight: 19,
    color: "#52525B",
  },

  primaryCta: {
    backgroundColor: "#111114",
    borderRadius: 999,
    paddingVertical: 16,
    alignItems: "center",
    marginTop: 22,
  },
  primaryCtaText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "600",
  },

  closeWrap: {
    alignItems: "center",
    marginTop: 22,
  },
  closeCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E4E4E7",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000000",
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  closeIcon: {
    fontSize: 16,
    color: "#111114",
    fontWeight: "600",
  },
});
