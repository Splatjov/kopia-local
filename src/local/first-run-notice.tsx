import { useEffect, useState } from "react";
import { Platform, StyleSheet, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { cacheStorage } from "@/cache/cache-storage";
import { SketchFrame } from "@/components/drawably-native";
import { DrawnButton } from "@/components/drawn-button";
import { PaperScreen } from "@/components/paper-screen";
import { Highlighter } from "@/components/sketch-components";
import { fonts, spacing, themed, useTheme } from "@/theme/tokens";
import { acceptPrivacy, readNotice } from "./app-data";
import { clearPrivateData } from "./clear-private-data";

/** `null` while reading, then whether the person has accepted the first-run notice. */
export function useNoticeAccepted() {
  const [accepted, setAccepted] = useState<boolean | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const retry = () => {
    setFailed(false);
    setAttempt((previous) => previous + 1);
  };
  useEffect(() => {
    let active = true;
    void readNotice(cacheStorage, clearPrivateData)
      .then((value) => active && setAccepted(value))
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [attempt]);
  const accept = async (allowBump: boolean) => {
    await acceptPrivacy(cacheStorage, allowBump);
    setAccepted(true);
  };
  return { accepted, accept, failed, retry };
}

export const passwordNotice =
  Platform.OS === "web"
    ? "Your CampusNet password is kept in memory in this tab to sign you back in when your session expires."
    : "KOPIA Local saves your CampusNet password in secure storage on this device to sign you back in automatically.";

const points = [
  {
    title: "CampusNet & Moodle",
    body:
      passwordNotice +
      " The app connects directly to both services. Disconnect CampusNet in Settings to remove the password.",
  },
  {
    title: "Your data",
    body: "Your schedule, grades and cards stay on this device. Clear all data in Settings removes local copies. Cards you share stay on recipients’ phones.",
  },
] as const;

export function FirstRunNotice({ onAccept }: { onAccept: (allowBump: boolean) => Promise<void> }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { top } = useSafeAreaInsets();
  const [allowBump, setAllowBump] = useState(false);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <PaperScreen
      contentInsetAdjustmentBehavior="never"
      contentContainerStyle={[styles.screen, { paddingTop: top + 16 }]}
    >
      <View accessible accessibilityRole="header" accessibilityLabel="KOPIA Local">
        <Highlighter seed={61} style={styles.marker}>
          <Text style={styles.title}>KOPIA.</Text>
        </Highlighter>
        <Text style={styles.subtitle}>local</Text>
      </View>
      <Text style={styles.lead}>Privacy policy</Text>
      <View style={styles.card}>
        <SketchFrame fill={colors.surface} inset={4} radius={20} seed={2321} stroke={colors.blue} strokeWidth={1.3} />
        {points.map((point, index) => (
          <View key={point.title} style={[styles.point, index > 0 && styles.divided]}>
            <Text style={styles.pointTitle}>{point.title}</Text>
            <Text style={styles.pointBody}>{point.body}</Text>
          </View>
        ))}
        <View style={[styles.point, styles.divided]}>
          <View style={styles.choice}>
            <Text style={styles.pointTitle}>Allow Bump</Text>
            <Switch
              accessibilityLabel="Allow Bump"
              disabled={busy || Platform.OS === "web"}
              value={allowBump}
              onValueChange={setAllowBump}
            />
          </View>
          <Text style={styles.pointBody}>
            While Bump is open, nearby users can see your name over Bluetooth. Touching phones can exchange your card,
            including your photo and handles. You can turn Bump off in Settings.
          </Text>
        </View>
      </View>
      <Text style={styles.footer}>
        KOPIA Local is independent of Constructor University and comes without warranty.
      </Text>
      {failed ? (
        <Text accessibilityRole="alert" style={{ color: colors.error }}>
          Couldn’t save your choice. Please try again.
        </Text>
      ) : null}
      <DrawnButton
        label="I understand and accept"
        busy={busy}
        onPress={() => {
          setBusy(true);
          void onAccept(allowBump).catch(() => {
            setFailed(true);
            setBusy(false);
          });
        }}
      />
    </PaperScreen>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    screen: {
      paddingHorizontal: spacing.screenGutter + 8,
      paddingBottom: 40,
      gap: 15,
    },
    marker: { marginLeft: -8, alignSelf: "flex-start" },
    title: {
      color: colors.ink,
      fontFamily: fonts.semibold,
      fontSize: 44,
      letterSpacing: -1.5,
      lineHeight: 50,
    },
    subtitle: {
      color: colors.metaOnMarker,
      fontFamily: fonts.serif,
      fontSize: 22,
      lineHeight: 26,
      marginTop: 2,
    },
    lead: {
      color: colors.ink,
      fontFamily: fonts.medium,
      fontSize: 21,
      lineHeight: 27,
    },
    card: {
      position: "relative",
      borderRadius: 23,
      paddingHorizontal: 18,
      paddingVertical: 6,
    },
    choice: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
    point: { paddingVertical: 13, gap: 4 },
    divided: { borderTopWidth: 1, borderTopColor: colors.divider },
    pointTitle: {
      color: colors.ink,
      fontFamily: fonts.semibold,
      fontSize: 16,
      lineHeight: 21,
    },
    pointBody: {
      color: colors.metaOnMarker,
      fontFamily: fonts.regular,
      fontSize: 14.5,
      lineHeight: 20.5,
    },
    footer: {
      color: colors.muted,
      fontFamily: fonts.serif,
      fontSize: 15.5,
      lineHeight: 21,
    },
  }),
);
