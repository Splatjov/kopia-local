import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { DrawnButton } from "@/components/drawn-button";
import { fonts, radii, themed, useTheme } from "@/theme/tokens";

export function LoadingState({ label = "Loading CampusNet…" }: { label?: string }) {
  const { colors } = useTheme();
  const styles = useStyles();

  return (
    <View accessibilityLiveRegion="polite" style={[styles.panel, styles.loading]}>
      <ActivityIndicator color={colors.bluePressed} />
      <Text style={[styles.message, styles.loadingLabel]}>{label}</Text>
    </View>
  );
}

export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  const styles = useStyles();

  return (
    <View style={styles.panel}>
      <Text accessibilityRole="alert" style={[styles.message, styles.error]}>
        {message}
      </Text>
      {retry ? <DrawnButton label="Try again" variant="outline" onPress={retry} style={styles.retry} /> : null}
    </View>
  );
}

export function EmptyState({ title, detail }: { title: string; detail?: string }) {
  const styles = useStyles();

  return (
    <View style={styles.panel}>
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {detail ? <Text style={styles.message}>{detail}</Text> : null}
    </View>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    panel: {
      backgroundColor: colors.surface,
      borderRadius: radii.card,
      padding: 16,
      gap: 8,
    },
    loading: { flexDirection: "row", alignItems: "center", gap: 12 },
    loadingLabel: { flex: 1 },
    title: {
      color: colors.ink,
      fontFamily: fonts.semibold,
      fontSize: 16,
      lineHeight: 21,
    },
    message: {
      color: colors.muted,
      fontFamily: fonts.regular,
      fontSize: 14,
      lineHeight: 20,
    },
    error: { color: colors.error },
    retry: { alignSelf: "flex-start" },
  }),
);
