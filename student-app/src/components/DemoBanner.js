import React from "react";
import { View, Text, StyleSheet } from "react-native";

export function DemoBanner({ subtitle = "Offline Student ID", rightSlot = null }) {
  return (
    <View style={styles.bar}>
      <View style={styles.left}>
        <View style={styles.brandRow}>
          <Text style={styles.brand}>MIST · PASS</Text>
          <View style={styles.pill}>
            <View style={styles.dot} />
            <Text style={styles.pillText}>DEMO</Text>
          </View>
        </View>
        {subtitle ? (
          <Text style={styles.subtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {rightSlot}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 10,
    backgroundColor: "#F5F4F0",
  },
  left: {
    flex: 1,
    paddingRight: 10,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  brand: {
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 2.2,
    color: "#141413",
  },
  subtitle: {
    fontSize: 11,
    fontWeight: "500",
    color: "#78756E",
    marginTop: 2,
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 999,
    backgroundColor: "#EAE6DC",
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: "#D97706",
  },
  pillText: {
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1.1,
    color: "#78350F",
  },
});
