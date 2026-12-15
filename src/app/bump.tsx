import { Accelerometer } from "expo-sensors";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { Nearby } from "kopia-nearby";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Platform, StyleSheet, Text, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { CampusPageHeader } from "@/components/campus-page-header";
import { DrawnButton } from "@/components/drawn-button";
import { SketchFrame } from "@/components/drawably-native";
import { CardReveal } from "@/social/card-reveal";
import type { ProfileCard } from "@/social/protocol";
import { useSocial, type NearbyPeerSeen } from "@/social/social-provider";
import { fonts, themed, useTheme } from "@/theme/tokens";

/** Signal strength of phones that are touching or almost touching. */
const TOUCHING_RSSI = -45;
/** The weakest signal a tap may still pick, so a phone across the room is never chosen. */
const CLOSE_RSSI = -72;
/** A bump is a jolt well above gravity. */
const JOLT_G = 2.1;

function strongest(peers: NearbyPeerSeen[], minimum: number) {
  return peers
    .filter((peer) => Date.now() - peer.seenAt < 3_000 && peer.rssi >= minimum)
    .sort((a, b) => b.rssi - a.rssi)[0];
}

export default function BumpRoute() {
  const { colors } = useTheme();
  const styles = useStyles();

  const social = useSocial();
  const [status, setStatus] = useState("Hold your phones together and tap them.");
  const [added, setAdded] = useState<ProfileCard | null>(null);
  const [busy, setBusy] = useState(false);
  const attempted = useRef(new Set<string>());
  const peersRef = useRef(social.nearbyPeers);
  peersRef.current = social.nearbyPeers;
  const reduced = useReducedMotion();
  const pulse = useRef(new Animated.Value(0)).current;

  const { setBumpOpen, allowBump } = social;
  const open = allowBump && !added;
  useEffect(() => {
    setBumpOpen(open);
    return () => setBumpOpen(false);
  }, [open, setBumpOpen]);

  useEffect(() => {
    if (reduced || !open) return;
    const loop = Animated.loop(
      Animated.timing(pulse, { toValue: 1, duration: 1_600, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [open, pulse, reduced]);

  const exchange = async (peer: NearbyPeerSeen | undefined) => {
    if (!peer || busy || !open || attempted.current.size) return;
    attempted.current.add(peer.id);
    setBusy(true);
    setStatus("Swapping profiles…");
    try {
      const card = await social.bump(peer);
      setAdded(card);
      if (Platform.OS !== "web")
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    } catch (cause) {
      setTimeout(() => attempted.current.delete(peer.id), 3000);
      setStatus(cause instanceof Error ? cause.message : "That did not work. Tap again.");
    } finally {
      setBusy(false);
    }
  };
  const exchangeRef = useRef(exchange);
  exchangeRef.current = exchange;

  // Phones that are touching swap at once; a tap picks the closest phone in reach.
  useEffect(() => {
    const touching = strongest(social.nearbyPeers, TOUCHING_RSSI);
    if (touching) void exchangeRef.current(touching);
  }, [social.nearbyPeers]);

  useEffect(() => {
    if (!open || !Nearby.available) return;
    Accelerometer.setUpdateInterval(60);
    let last = 0;
    const subscription = Accelerometer.addListener(({ x, y, z }) => {
      const force = Math.sqrt(x * x + y * y + z * z);
      if (force < JOLT_G || Date.now() - last < 1_200) return;
      last = Date.now();
      const peer = strongest(peersRef.current, CLOSE_RSSI);
      if (peer) void exchangeRef.current(peer);
      else setStatus("No KOPIA Local phone close enough. Hold them together and tap again.");
    });
    return () => subscription.remove();
  }, [open]);

  if (!allowBump) {
    return (
      <SafeAreaView style={styles.screen}>
        <CampusPageHeader title="bump" onBack={() => router.back()} />
        <View style={styles.body}>
          <Text style={styles.status}>Bump is off</Text>
          <Text style={styles.meta}>
            While Bump is open, nearby users can see your name over Bluetooth. Bringing phones together can exchange
            your card, including your photo and handles.
          </Text>
          {Nearby.available ? (
            <DrawnButton
              label="Turn on Bump"
              disabled={!social.ready || social.savingBump}
              onPress={() => void social.changeBump(true)}
            />
          ) : (
            <Text style={styles.meta}>Bump needs the iPhone or Android app.</Text>
          )}
        </View>
      </SafeAreaView>
    );
  }
  if (added) {
    return (
      <SafeAreaView style={styles.screen}>
        <CampusPageHeader title="bump" subtitle="Card saved to your collection" onBack={() => router.back()} />
        <CardReveal card={added} onView={() => router.replace({ pathname: "/social", params: { focus: added.id } })} />
      </SafeAreaView>
    );
  }

  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1.18] });
  const opacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] });
  const nearbyCount = social.nearbyPeers.filter((peer) => Date.now() - peer.seenAt < 5_000).length;

  return (
    <SafeAreaView style={styles.screen}>
      <CampusPageHeader title="bump" subtitle="swap profiles phone to phone" onBack={() => router.back()} />
      <View style={styles.body}>
        <View style={styles.target}>
          <Animated.View style={[styles.ring, { transform: [{ scale }], opacity }]} />
          <View style={styles.circle}>
            <SketchFrame
              shape="circle"
              fill={colors.marker}
              stroke={colors.blue}
              strokeWidth={1.8}
              treatment="scribble"
              seed={4711}
            />
            <Text style={styles.glyph}>⇄</Text>
          </View>
        </View>
        <Text accessibilityLiveRegion="polite" style={styles.status}>
          {Nearby.available ? status : "Bluetooth bumps need the iPhone or Android app."}
        </Text>
        {Nearby.available ? (
          <Text style={styles.meta}>
            {social.nearbyState === "unauthorized"
              ? "Allow Bluetooth access in system settings."
              : social.nearbyState === "unsupported"
                ? "Bluetooth is unavailable."
                : social.nearbyState === "poweredOff"
                  ? "Bluetooth is off."
                  : nearbyCount
                    ? `${nearbyCount} KOPIA Local ${nearbyCount === 1 ? "phone" : "phones"} nearby`
                    : "Looking for KOPIA Local phones nearby…"}
          </Text>
        ) : null}
        <Text style={styles.footnote}>
          Nearby users can see your name while Bump is open. A bump shares your card, photo and handles.
        </Text>
      </View>
    </SafeAreaView>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.paper },
    body: { flex: 1, alignItems: "center", paddingHorizontal: 28, paddingTop: 30, gap: 14 },
    target: { width: 220, height: 220, alignItems: "center", justifyContent: "center", marginBottom: 10 },
    ring: {
      position: "absolute",
      width: 220,
      height: 220,
      borderRadius: 110,
      borderWidth: 3,
      borderColor: colors.blue,
    },
    circle: { width: 168, height: 168, alignItems: "center", justifyContent: "center" },
    glyph: { fontFamily: fonts.semibold, fontSize: 56, color: colors.blue },
    status: { fontFamily: fonts.semibold, fontSize: 18, lineHeight: 24, color: colors.ink, textAlign: "center" },
    meta: { fontFamily: fonts.regular, fontSize: 13.5, color: colors.muted, textAlign: "center" },
    footnote: {
      fontFamily: fonts.serif,
      fontSize: 15,
      lineHeight: 20,
      color: colors.metaOnMarker,
      textAlign: "center",
      marginTop: "auto",
      marginBottom: 24,
    },
  }),
);
