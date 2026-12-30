import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Linking,
  Modal,
  Platform,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { Camera, CameraView, useCameraPermissions } from "expo-camera";
import { verifyQrToken } from "@demo-id/crypto";
import { WRONG_DEMO_SERVER_KEY } from "../sync";

const RETICLE_SIZE = 264;

// Minimal crisp QR glyph for the center circular button
function MiniQrGlyph({ color = "#111114", size = 22 }) {
  const cell = Math.floor(size * 0.38);
  return (
    <View style={{ width: size, height: size, justifyContent: "space-between" }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <View
          style={{
            width: cell,
            height: cell,
            borderWidth: 1.8,
            borderColor: color,
            borderRadius: 2.5,
          }}
        />
        <View
          style={{
            width: cell,
            height: cell,
            borderWidth: 1.8,
            borderColor: color,
            borderRadius: 2.5,
          }}
        />
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <View
          style={{
            width: cell,
            height: cell,
            borderWidth: 1.8,
            borderColor: color,
            borderRadius: 2.5,
          }}
        />
        <View
          style={{
            width: cell,
            height: cell,
            alignItems: "flex-end",
            justifyContent: "flex-end",
          }}
        >
          <View
            style={{
              width: Math.max(4, cell - 2),
              height: Math.max(4, cell - 2),
              backgroundColor: color,
              borderRadius: 1.5,
            }}
          />
        </View>
      </View>
    </View>
  );
}

// Minimal circular history/sync icon (top right)
function SyncClockGlyph({ color = "#FFFFFF" }) {
  return (
    <View style={styles.clockRing}>
      <View style={[styles.clockArc, { borderColor: color }]} />
      <View style={[styles.clockHandV, { backgroundColor: color }]} />
      <View style={[styles.clockHandH, { backgroundColor: color }]} />
    </View>
  );
}

export function ScannerScreen({
  offlineCache,
  useWrongServerKey,
  onVerified,
  onOpenSync,
}) {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const [permission, requestPermission] = useCameraPermissions();
  const [locked, setLocked] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  const [cameraKey, setCameraKey] = useState(1);
  const [torchOn, setTorchOn] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [manualInput, setManualInput] = useState("");

  // Subtle organic breathing for the quarter-circle corner arcs
  const breatheAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breatheAnim, {
          toValue: 1,
          duration: 2200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(breatheAnim, {
          toValue: 0,
          duration: 2200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [breatheAnim]);

  // Listen for modern system barcode scanner results (Google Code Scanner / VisionKit)
  useEffect(() => {
    if (!CameraView.isModernBarcodeScannerAvailable) return;
    const sub = CameraView.onModernBarcodeScanned((event) => {
      if (event?.data) {
        handleQrData(event.data);
      }
    });
    return () => sub.remove();
  }, [offlineCache, useWrongServerKey, locked]);

  async function handleGrantPermission() {
    setCameraError(null);
    const res = await requestPermission();
    if (!res.granted && !res.canAskAgain) {
      setCameraError(
        "Camera access is disabled in system settings. Open Settings to enable it."
      );
    } else if (res.granted) {
      setCameraKey((k) => k + 1);
    }
  }

  async function handleRecheckPermission() {
    setCameraError(null);
    const res = await Camera.getCameraPermissionsAsync();
    if (res.granted) {
      await requestPermission();
      setCameraKey((k) => k + 1);
    } else {
      await handleGrantPermission();
    }
  }

  async function handleLaunchSystemScanner() {
    try {
      setCameraError(null);
      await CameraView.launchScanner({ barcodeTypes: ["qr"] });
    } catch (e) {
      setCameraError(e?.message || "Could not open system QR scanner.");
    }
  }

  function handleResetCamera() {
    if (!permission?.granted) return;
    setCameraReady(false);
    setCameraError(null);
    setCameraKey((k) => k + 1);
  }

  function handleQrData(rawData) {
    if (locked) return;
    setLocked(true);
    setTorchOn(false);

    const nowSeconds = Math.floor(Date.now() / 1000);
    const serverPublicKey = useWrongServerKey
      ? WRONG_DEMO_SERVER_KEY
      : offlineCache?.serverPublicKey;

    const blockedStudentIds = (offlineCache?.blocked || []).map(
      (b) => b.studentId
    );

    const result = verifyQrToken(rawData, {
      serverPublicKey,
      nowSeconds,
      maxAgeSeconds: 60,
      blockedStudentIds,
    });

    onVerified({ result, scannedAt: nowSeconds });
  }

  const reticleScale = breatheAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.985, 1.02],
  });

  const arcColor = useWrongServerKey
    ? "rgba(253, 164, 175, 0.92)"
    : "rgba(255, 255, 255, 0.85)";

  const topBarOffset =
    Platform.OS === "android" ? (RNStatusBar.currentHeight || 24) + 8 : 12;
  const reticleTop = Math.max(
    topBarOffset + 64,
    Math.round((screenHeight - RETICLE_SIZE) / 2)
  );
  const reticleLeft = Math.round((screenWidth - RETICLE_SIZE) / 2);

  return (
    <View style={styles.root}>
      {/* Full-Screen Edge-to-Edge Live Camera */}
      {!permission ? (
        <View style={styles.permissionCenter}>
          <Text style={styles.permissionText}>Checking camera access…</Text>
        </View>
      ) : !permission.granted ? (
        <View style={styles.permissionCenter}>
          <Text style={styles.permissionTitle}>Camera access needed</Text>
          <Text style={styles.permissionText}>
            Allow camera access to scan student passes completely offline.
          </Text>
          {cameraError && <Text style={styles.errorText}>{cameraError}</Text>}
          <TouchableOpacity
            style={styles.primaryPillBtn}
            onPress={handleGrantPermission}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryPillBtnText}>Enable Camera</Text>
          </TouchableOpacity>
          <View style={styles.permissionSecondaryRow}>
            {!permission.canAskAgain && (
              <TouchableOpacity
                style={styles.ghostPillBtn}
                onPress={() => Linking.openSettings()}
              >
                <Text style={styles.ghostPillBtnText}>Open Settings</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.ghostPillBtn}
              onPress={handleRecheckPermission}
            >
              <Text style={styles.ghostPillBtnText}>Re-check</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <CameraView
          key={cameraKey}
          style={StyleSheet.absoluteFill}
          facing="back"
          enableTorch={torchOn}
          active={!locked}
          barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
          onCameraReady={() => {
            setCameraReady(true);
            setCameraError(null);
          }}
          onMountError={(e) => {
            setCameraReady(false);
            setCameraError(e?.message || "Camera failed to start");
          }}
          onBarcodeScanned={
            locked ? undefined : ({ data }) => handleQrData(data)
          }
        />
      )}

      {/* Minimal Floating Top Bar (Lens Style) */}
      <View style={[styles.topBar, { top: topBarOffset }]}>
        <View style={styles.topSideLeft}>
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={onOpenSync}
            activeOpacity={0.7}
            accessibilityLabel="Open offline sync"
          >
            <Text style={styles.topIconText}>←</Text>
          </TouchableOpacity>

          {permission?.granted && (
            <TouchableOpacity
              style={styles.iconBtn}
              onPress={() => setTorchOn((v) => !v)}
              activeOpacity={0.7}
              accessibilityLabel="Toggle flashlight"
            >
              <Text
                style={[
                  styles.topIconText,
                  torchOn && styles.torchOnIcon,
                ]}
              >
                {torchOn ? "⚡" : "⚡̸"}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.brandCenter}>
          <Text style={styles.brandTitle}>
            <Text style={styles.brandBold}>Gate </Text>
            <Text style={styles.brandLight}>Scan</Text>
          </Text>
          {useWrongServerKey && (
            <View style={styles.warnBadge}>
              <Text style={styles.warnBadgeText}>Wrong Key Test</Text>
            </View>
          )}
        </View>

        <View style={styles.topSideRight}>
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={onOpenSync}
            activeOpacity={0.7}
            accessibilityLabel="Offline cache and blocked list"
          >
            <SyncClockGlyph color="#FFFFFF" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => setMenuOpen(true)}
            activeOpacity={0.7}
            accessibilityLabel="More scanner options"
          >
            <Text style={styles.topIconText}>⋮</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Organic Quarter-Circle Reticle — Exact Middle of Screen */}
      {permission?.granted && (
        <View style={styles.centerOverlay} pointerEvents="none">
          <Animated.View
            style={[
              styles.reticleBox,
              {
                top: reticleTop,
                left: reticleLeft,
                transform: [{ scale: reticleScale }],
              },
            ]}
          >
            <View
              style={[styles.arc, styles.arcTL, { borderColor: arcColor }]}
            />
            <View
              style={[styles.arc, styles.arcTR, { borderColor: arcColor }]}
            />
            <View
              style={[styles.arc, styles.arcBL, { borderColor: arcColor }]}
            />
            <View
              style={[styles.arc, styles.arcBR, { borderColor: arcColor }]}
            />
          </Animated.View>

          {(cameraError || !cameraReady) && (
            <View style={styles.statusToast}>
              <Text style={styles.statusToastText}>
                {cameraError || "Starting camera…"}
              </Text>
            </View>
          )}
        </View>
      )}

      {/* Minimal Floating Bottom Shutter Controls (No Search/Text/Extra Bars) */}
      <View style={styles.bottomControls} pointerEvents="box-none">
        <View style={styles.bottomSideSlot}>
          <TouchableOpacity
            style={styles.sideCircleBtn}
            onPress={() => setManualModalOpen(true)}
            activeOpacity={0.78}
            accessibilityLabel="Paste QR JSON"
          >
            <Text style={styles.sideCircleIcon}>⎘</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.shutterOuter}
          onPress={
            CameraView.isModernBarcodeScannerAvailable
              ? handleLaunchSystemScanner
              : handleResetCamera
          }
          activeOpacity={0.85}
          accessibilityLabel="Scan pass"
        >
          <View style={styles.shutterInner}>
            <MiniQrGlyph color="#111114" size={22} />
          </View>
        </TouchableOpacity>

        <View style={styles.bottomSideSlot} />
      </View>

      {/* Clean Minimal Overflow Menu */}
      <Modal
        visible={menuOpen}
        animationType="fade"
        transparent
        onRequestClose={() => setMenuOpen(false)}
      >
        <TouchableOpacity
          style={styles.menuBackdrop}
          activeOpacity={1}
          onPress={() => setMenuOpen(false)}
        >
          <View style={styles.menuCard}>
            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => {
                setMenuOpen(false);
                onOpenSync();
              }}
            >
              <Text style={styles.menuItemText}>Offline Sync & List</Text>
            </TouchableOpacity>

            {permission?.granted && (
              <TouchableOpacity
                style={styles.menuItem}
                onPress={() => {
                  setMenuOpen(false);
                  handleResetCamera();
                }}
              >
                <Text style={styles.menuItemText}>Restart Camera</Text>
              </TouchableOpacity>
            )}

            {CameraView.isModernBarcodeScannerAvailable && (
              <TouchableOpacity
                style={styles.menuItem}
                onPress={() => {
                  setMenuOpen(false);
                  handleLaunchSystemScanner();
                }}
              >
                <Text style={styles.menuItemText}>System QR Scanner</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[styles.menuItem, styles.menuItemLast]}
              onPress={() => {
                setMenuOpen(false);
                setManualModalOpen(true);
              }}
            >
              <Text style={styles.menuItemText}>Paste QR JSON</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Minimalist Manual Paste Modal */}
      <Modal visible={manualModalOpen} animationType="fade" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalEyebrow}>OFFLINE VERIFY</Text>
            <Text style={styles.modalTitle}>Paste QR Payload</Text>
            <Text style={styles.modalHint}>
              Verify a raw signed QR JSON string without using the camera.
            </Text>
            <TextInput
              style={styles.modalInput}
              multiline
              value={manualInput}
              onChangeText={setManualInput}
              placeholder='{"body":...,"deviceSig":"..."}'
              placeholderTextColor="#9CA3AF"
              autoCapitalize="none"
              autoCorrect={false}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setManualModalOpen(false)}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.verifyBtn}
                onPress={() => {
                  const text = manualInput.trim();
                  setManualModalOpen(false);
                  setManualInput("");
                  if (text) handleQrData(text);
                }}
              >
                <Text style={styles.verifyBtnText}>Verify</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const ARC_SIZE = 44;
const ARC_RADIUS = 32;

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#09090B",
  },

  // Minimal Floating Top Bar
  topBar: {
    position: "absolute",
    top: 12,
    left: 12,
    right: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    zIndex: 10,
  },
  topSideLeft: {
    flexDirection: "row",
    alignItems: "center",
    width: 92,
  },
  topSideRight: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    width: 92,
  },
  iconBtn: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  topIconText: {
    color: "#FFFFFF",
    fontSize: 22,
    fontWeight: "400",
    textShadowColor: "rgba(0, 0, 0, 0.45)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  torchOnIcon: {
    color: "#FDE047",
  },
  brandCenter: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  brandTitle: {
    color: "#FFFFFF",
    fontSize: 21,
    letterSpacing: -0.2,
    textShadowColor: "rgba(0, 0, 0, 0.45)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  brandBold: {
    fontWeight: "600",
  },
  brandLight: {
    fontWeight: "300",
  },
  warnBadge: {
    marginTop: 4,
    backgroundColor: "rgba(220, 38, 38, 0.75)",
    paddingHorizontal: 10,
    paddingVertical: 2.5,
    borderRadius: 999,
  },
  warnBadgeText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700",
  },

  clockRing: {
    width: 22,
    height: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  clockArc: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.8,
    borderTopColor: "transparent",
    transform: [{ rotate: "-35deg" }],
  },
  clockHandV: {
    position: "absolute",
    width: 1.8,
    height: 5.5,
    top: 6,
    borderRadius: 1,
  },
  clockHandH: {
    position: "absolute",
    width: 4.5,
    height: 1.8,
    right: 6.5,
    top: 10.5,
    borderRadius: 1,
  },

  // Dead-Center Organic Quarter-Circle Reticle
  centerOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 5,
    elevation: 5,
  },
  reticleBox: {
    position: "absolute",
    width: RETICLE_SIZE,
    height: RETICLE_SIZE,
  },
  arc: {
    position: "absolute",
    width: ARC_SIZE,
    height: ARC_SIZE,
  },
  arcTL: {
    top: 0,
    left: 0,
    borderTopWidth: 2.4,
    borderLeftWidth: 2.4,
    borderTopLeftRadius: ARC_RADIUS,
  },
  arcTR: {
    top: 0,
    right: 0,
    borderTopWidth: 2.4,
    borderRightWidth: 2.4,
    borderTopRightRadius: ARC_RADIUS,
  },
  arcBL: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 2.4,
    borderLeftWidth: 2.4,
    borderBottomLeftRadius: ARC_RADIUS,
  },
  arcBR: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 2.4,
    borderRightWidth: 2.4,
    borderBottomRightRadius: ARC_RADIUS,
  },
  statusToast: {
    position: "absolute",
    bottom: 146,
    alignSelf: "center",
    backgroundColor: "rgba(9, 9, 11, 0.68)",
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
  },
  statusToastText: {
    color: "rgba(255, 255, 255, 0.92)",
    fontSize: 12,
    fontWeight: "500",
  },

  // Minimal Bottom Shutter Row
  bottomControls: {
    position: "absolute",
    bottom: 42,
    left: 28,
    right: 28,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    zIndex: 10,
    elevation: 10,
  },
  bottomSideSlot: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  sideCircleBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "rgba(18, 18, 22, 0.42)",
    borderWidth: 1.5,
    borderColor: "rgba(255, 255, 255, 0.78)",
    alignItems: "center",
    justifyContent: "center",
  },
  sideCircleIcon: {
    color: "#FFFFFF",
    fontSize: 19,
  },
  shutterOuter: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: "rgba(255, 255, 255, 0.34)",
    alignItems: "center",
    justifyContent: "center",
  },
  shutterInner: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },

  // Permission Prompt
  permissionCenter: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  permissionTitle: {
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "600",
    marginBottom: 8,
  },
  permissionText: {
    color: "rgba(255, 255, 255, 0.65)",
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 22,
  },
  errorText: {
    color: "#FDA4AF",
    fontSize: 13,
    fontWeight: "600",
    textAlign: "center",
    marginBottom: 16,
  },
  primaryPillBtn: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 26,
    paddingVertical: 14,
    borderRadius: 999,
  },
  primaryPillBtnText: {
    color: "#09090B",
    fontWeight: "700",
    fontSize: 14,
  },
  permissionSecondaryRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
  },
  ghostPillBtn: {
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.18)",
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
  },
  ghostPillBtnText: {
    color: "#E4E4E7",
    fontWeight: "600",
    fontSize: 13,
  },

  // Overflow Menu
  menuBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.3)",
    alignItems: "flex-end",
    paddingTop: 64,
    paddingRight: 16,
  },
  menuCard: {
    width: 210,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    paddingVertical: 6,
    shadowColor: "#000000",
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  menuItem: {
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: "#F4F4F5",
  },
  menuItemLast: {
    borderBottomWidth: 0,
  },
  menuItemText: {
    fontSize: 14,
    fontWeight: "500",
    color: "#111114",
  },

  // Manual Paste Modal
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(9, 9, 11, 0.78)",
    justifyContent: "center",
    padding: 22,
  },
  modalCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 22,
  },
  modalEyebrow: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.6,
    color: "#71717A",
  },
  modalTitle: {
    fontSize: 19,
    fontWeight: "700",
    color: "#111114",
    marginTop: 4,
  },
  modalHint: {
    fontSize: 13,
    color: "#71717A",
    marginTop: 4,
    marginBottom: 14,
  },
  modalInput: {
    borderWidth: 1,
    borderColor: "#E4E4E7",
    borderRadius: 14,
    minHeight: 112,
    padding: 12,
    fontFamily: "monospace",
    fontSize: 12,
    color: "#111114",
    backgroundColor: "#FAFAFA",
    textAlignVertical: "top",
  },
  modalActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 16,
  },
  cancelBtn: {
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 999,
    backgroundColor: "#F4F4F5",
  },
  cancelBtnText: { color: "#3F3F46", fontWeight: "700", fontSize: 13 },
  verifyBtn: {
    paddingHorizontal: 22,
    paddingVertical: 11,
    borderRadius: 999,
    backgroundColor: "#111114",
  },
  verifyBtnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 13 },
});
