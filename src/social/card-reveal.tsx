import { ChevronsRight } from "@sketchyicons/react-native";
import * as Haptics from "expo-haptics";
import { useId, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import { DrawnButton } from "@/components/drawn-button";
import { fonts, useTheme } from "@/theme/tokens";
import { CardBrand } from "./card-brand";
import { cardHeight, FoilGradient } from "./card-foil";
import { CardFace } from "./collection-card";
import { printNumber, type CollectionProfile } from "./directory";

const ink = "#122347";
const crimp = Array.from({ length: 82 }, (_, i) => "M" + (3 + 4 * i) + " 0v19").join("");
function Seal() {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 331 20" preserveAspectRatio="none">
      <Path d={crimp} stroke={ink} strokeOpacity="0.38" strokeWidth="1.5" />
      <Path d={crimp} transform="translate(1.6 0)" stroke="#FFFFFF" strokeOpacity="0.9" strokeWidth="1.5" />
    </Svg>
  );
}

// The window is a cutout. The actual photo stays fixed while the sleeve slips off.
function Sleeve({ unit, serial }: { unit: number; serial: string }) {
  const id = "sleeve" + useId().replace(/[^a-z0-9]/gi, "");
  const windowPath = "M0 0H331V410H0Z M107.5 103a58 58 0 1 0 116 0a58 58 0 1 0 -116 0Z";
  return (
    <>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 331 410">
        <Defs>
          <FoilGradient id={id} />
          <LinearGradient id={id + "fold"} x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0" stopColor={ink} stopOpacity="0.4" />
            <Stop offset="0.014" stopColor="#FFFFFF" stopOpacity="0.75" />
            <Stop offset="0.046" stopColor={ink} stopOpacity="0.2" />
            <Stop offset="0.085" stopColor="#FFFFFF" stopOpacity="0.5" />
            <Stop offset="0.21" stopColor="#FFFFFF" stopOpacity="0" />
            <Stop offset="0.62" stopColor="#FFFFFF" stopOpacity="0.25" />
            <Stop offset="0.84" stopColor={ink} stopOpacity="0.09" />
            <Stop offset="0.934" stopColor="#FFFFFF" stopOpacity="0.48" />
            <Stop offset="0.965" stopColor={ink} stopOpacity="0.24" />
            <Stop offset="0.99" stopColor="#FFFFFF" stopOpacity="0.7" />
            <Stop offset="1" stopColor={ink} stopOpacity="0.35" />
          </LinearGradient>
        </Defs>
        <Path d={windowPath} fillRule="evenodd" fill={"url(#" + id + ")"} />
        <Path d={windowPath} fillRule="evenodd" fill={"url(#" + id + "fold)"} />
        <Circle cx="165.5" cy="103" r="63" stroke={ink} strokeWidth="9" fill="none" />
        <Circle cx="165.5" cy="103" r="73" stroke={ink} strokeWidth="5" strokeDasharray="1 3.1" fill="none" />
        <Rect x="1" y="389" width="329" height="1" fill={ink} fillOpacity="0.42" />
      </Svg>
      <View style={{ marginTop: 222 * unit, marginBottom: 22 * unit }}>
        <CardBrand size={60 * unit} color={ink} />
      </View>
      <Text maxFontSizeMultiplier={1} style={[styles.serial, { fontSize: 12 * unit }]}>
        {"Nº " + serial}
      </Text>
      <View style={[styles.seal, { height: 20 * unit }]}>
        <Seal />
      </View>
    </>
  );
}

export function CardReveal({ card, onView }: { card: CollectionProfile; onView: () => void }) {
  const { width, height } = useWindowDimensions();
  const { colors } = useTheme();
  // The sleeve extends 8 units past each side of the print and 20 past each end.
  const unit = Math.min((width - 48) / 331, Math.max(0.75, (height - 305) / 480), 1.08);
  const cardWidth = 315 * unit;
  const [opened, setOpened] = useState(false);
  const opening = useSharedValue(false);
  const reduced = useReducedMotion();
  const dragging = useSharedValue(false);
  const tear = useSharedValue(0);
  const release = useSharedValue(0);
  const light = useDerivedValue(() => interpolate(release.value, [0, 0.25, 0.84, 1], [0.88, 0.75, 0.12, 0]));
  const showCard = () => setOpened(true);
  const open = () => {
    if (opening.value) return;
    opening.value = true;
    if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
    if (reduced) {
      release.value = 1;
      showCard();
      return;
    }
    tear.value = withTiming(1, { duration: 180, easing: Easing.out(Easing.cubic) }, (finished) => {
      if (finished)
        release.value = withTiming(1, { duration: 690, easing: Easing.out(Easing.quad) }, (done) => {
          if (done) scheduleOnRN(showCard);
        });
    });
  };
  const drag = Gesture.Pan()
    .activeOffsetX([-8, 8])
    .failOffsetY([-24, 24])
    .onBegin(() => {
      dragging.value = false;
    })
    .onStart(() => {
      dragging.value = true;
    })
    .onUpdate((e) => {
      if (!reduced && !opening.value) tear.value = Math.min(0.99, Math.max(0, e.translationX / cardWidth));
    })
    .onFinalize((e, success) => {
      if (opening.value) return;
      if (success && (e.translationX > cardWidth * 0.35 || (e.translationX > cardWidth * 0.18 && e.velocityX > 600)))
        scheduleOnRN(open);
      else if (tear.value > 0) tear.value = withTiming(0, { duration: 180 });
    });
  const strip = useAnimatedStyle(() => ({
    opacity: 1 - Math.min(1, release.value * 4),
    transform: [
      { translateX: cardWidth * (tear.value * 0.32 + release.value * 2) },
      { translateY: -cardWidth * (tear.value * 0.055 + release.value * 0.7) },
      { rotateZ: tear.value * 7 + release.value * 28 + "deg" },
    ],
  }));
  const sleeve = useAnimatedStyle(() => ({
    opacity: interpolate(release.value, [0, 0.45, 0.77, 1], [1, 1, 0, 0]),
    transform: [{ translateY: release.value * cardWidth * 2 }, { rotateZ: release.value * 10 + "deg" }],
  }));
  const hint = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, tear.value * 2) }));
  const lift = useAnimatedStyle(() => ({
    transform: [
      { perspective: 900 },
      { translateY: interpolate(release.value, [0, 0.42, 1], [0, -26, 0]) },
      { rotateY: interpolate(release.value, [0, 0.4, 0.74, 1], [0, -13, 5, 0]) + "deg" },
      { scale: interpolate(release.value, [0, 0.55, 1], [1, 1.04, 1]) },
    ],
  }));
  return (
    <ScrollView contentContainerStyle={styles.body} bounces={false} contentInsetAdjustmentBehavior="never">
      <View
        style={{
          width: 331 * unit,
          height: cardHeight(cardWidth) + 40 * unit,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Animated.View
          pointerEvents={opened ? "auto" : "none"}
          aria-hidden={!opened}
          accessibilityElementsHidden={!opened}
          importantForAccessibility={opened ? "auto" : "no-hide-descendants"}
          style={lift}
        >
          <CardFace card={card} width={cardWidth} light={light} />
        </Animated.View>
        {!opened ? (
          <GestureDetector gesture={drag}>
            <Pressable
              style={StyleSheet.absoluteFill}
              accessibilityRole="button"
              accessibilityLabel="Open card"
              onAccessibilityTap={open}
              onPress={() => {
                // A browser can dispatch a click after a cancelled drag.
                if (!dragging.value) open();
                dragging.value = false;
              }}
            >
              <Animated.View style={[styles.sleeve, { top: 70 * unit }, sleeve]}>
                <Sleeve unit={unit} serial={printNumber(card.id)} />
              </Animated.View>
              <Animated.View style={[styles.strip, { height: 70 * unit }, strip]}>
                <View style={{ height: 20 * unit, backgroundColor: "#CEDCF3" }}>
                  <Seal />
                </View>
                <View style={styles.punch}>
                  <ChevronsRight color="#C7E9FF" size={20 * unit} />
                  <Text maxFontSizeMultiplier={1} style={[styles.tear, { fontSize: 13 * unit }]}>
                    TEAR OPEN
                  </Text>
                  <ChevronsRight color="#C7E9FF" size={20 * unit} />
                </View>
              </Animated.View>
            </Pressable>
          </GestureDetector>
        ) : null}
      </View>
      <View style={styles.below}>
        {opened ? (
          <DrawnButton label="View in collection" onPress={onView} style={{ width: cardWidth }} />
        ) : (
          <Animated.Text accessibilityLiveRegion="polite" style={[styles.hint, { color: colors.muted }, hint]}>
            Swipe right or tap to open
          </Animated.Text>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { flexGrow: 1, alignItems: "center", justifyContent: "center", paddingVertical: 24, gap: 20 },
  sleeve: {
    shadowColor: ink,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 12,
    shadowOpacity: 0.23,
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    overflow: "hidden",
    borderBottomLeftRadius: 5,
    borderBottomRightRadius: 5,
  },
  seal: { position: "absolute", bottom: 0, width: "100%" },
  strip: { backgroundColor: ink, borderTopLeftRadius: 5, borderTopRightRadius: 5, overflow: "hidden" },
  punch: {
    flex: 1,
    paddingHorizontal: "8%",
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    borderBottomColor: "#CCDCFF",
    borderBottomWidth: 1,
    borderStyle: "dashed",
  },
  serial: { color: ink, fontFamily: "RobotoMonoOriginal", letterSpacing: 2 },
  tear: { fontFamily: fonts.semibold, letterSpacing: 3, color: "white" },
  below: { minHeight: 48, justifyContent: "center", alignItems: "center" },
  hint: { fontFamily: fonts.medium, fontSize: 16, textAlign: "center" },
});
