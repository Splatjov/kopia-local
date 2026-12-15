import React from "react";
import { StyleSheet, Text, View } from "react-native";

export class AppErrorBoundary extends React.Component<React.PropsWithChildren, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <View style={styles.screen}>
          <Text style={styles.title}>KOPIA Local needs a restart</Text>
          <Text style={styles.body}>Close the app completely and open it again.</Text>
        </View>
      );
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
    backgroundColor: "#fff",
  },
  title: {
    fontSize: 24,
    fontWeight: "700",
    color: "#0b1b38",
    textAlign: "center",
  },
  body: {
    marginTop: 12,
    fontSize: 16,
    lineHeight: 23,
    color: "#64748b",
    textAlign: "center",
  },
});
