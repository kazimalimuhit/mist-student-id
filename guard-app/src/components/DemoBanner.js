import React from "react";
import { View, Text, StyleSheet } from "react-native";

export function DemoBanner({
  subtitle = "Offline Gate Verification",
  variant = "light", // "light" | "dark"
}) {
  const isDark = variant === "dark";
  return (
    <View style={[styles.bar, isDark && styles.barDark]}>
      <View style={styles.left}>
        <Text style={[styles.brand, isDark && styles.brandDark]}>
          GATE · GUARD
        </Text>
        {subtitle ? (
          <Text
            style={[styles.subtitle, isDark && styles.subtitleDark]}
            numberOfLines={1}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      <View style={[styles.pill, isDark && styles.pillDark]}>
        <View style={[styles.dot, isDark && styles.dotDark]} />
        <Text style={[styles.pillText, isDark && styles.pillTextDark]}>
          DEMO
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 10,
    backgroundColor: "#F7F7F5",
  },
  barDark: {
    backgroundColor: "transparent",
  },
  left: {
    flex: 1,
    paddingRight: 12,
  },
  brand: {
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 2.2,
    color: "#111827",
  },
  brandDark: {
    color: "#F8FAFC",
  },
  subtitle: {
    fontSize: 11,
    fontWeight: "500",
    color: "#6B7280",
    marginTop: 2,
  },
  subtitleDark: {
    color: "rgba(248, 250, 252, 0.65)",
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "#EFECE6",
    borderWidth: 1,
    borderColor: "#E4DFD5",
  },
  pillDark: {
    backgroundColor: "rgba(255, 255, 255, 0.1)",
    borderColor: "rgba(255, 255, 255, 0.16)",
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#D97706",
  },
  dotDark: {
    backgroundColor: "#FBBF24",
  },
  pillText: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.2,
    color: "#78350F",
  },
  pillTextDark: {
    color: "#FDE68A",
  },
});
