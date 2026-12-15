import { UserRound } from "@sketchyicons/react-native";
import { Image } from "expo-image";
import { memo } from "react";
import { Alert, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withTiming,
  Easing,
} from "react-native-reanimated";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { fonts, useTheme } from "@/theme/tokens";
import { type Accent, ACCENTS } from "@/theme/preferences";
import { accentSwatches, mix } from "@/theme/palette";
import { CardBrand } from "./card-brand";
import { CardFoil, cardHeight, Glint } from "./card-foil";
import { printNumber } from "./directory";
import { initials } from "./components";
import { DemoPortrait, type CollectionProfile } from "./collection-profiles";
import { Mark } from "./book-icons";
const networks = [
  ["instagram", "Instagram", "https://www.instagram.com/"],
  ["telegram", "Telegram", "https://t.me/"],
  ["linkedin", "LinkedIn", "https://www.linkedin.com/in/"],
] as const;
function NetworkIcon({ name, color }: { name: (typeof networks)[number][0]; color: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill={color}>
      {name === "instagram" ? (
        <>
          <Rect x={2} y={2} width={20} height={20} rx={6} fill="none" stroke={color} strokeWidth={2} />
          <Circle cx={12} cy={12} r={4.6} stroke={color} strokeWidth={2} fill="none" />
          <Circle cx={18} cy={6} r={1.3} />
        </>
      ) : name === "telegram" ? (
        <Path d="M2 10.8 20.7 3q2.2-.8 1.7 1.8L19 20q-.4 2.2-2.6.9l-6-4.5q-1-.8 0-1.8l7.2-7.1q.7-.9-.4-.4L7.4 13.5q-1 .6-2 .2L2 12.5q-2-.7 0-1.7Z" />
      ) : (
        <Path d="M2 8h4.5v14H2zM2 4a2.3 2.3 0 1 0 4.6 0A2.3 2.3 0 0 0 2 4M9 8h4.1v2c.9-1.6 2.6-2.4 4.2-2.4 4 0 5 2.5 5 6V22H18v-7.5c0-2-.3-3.3-2.2-3.3-2 0-2.5 1.6-2.5 3.3V22H9Z" />
      )}
    </Svg>
  );
}

type Controls = {
  favourite: boolean;
  onAction: (card: CollectionProfile) => void;
  onStar: (id: string) => void;
};
type Props = Controls & {
  card: CollectionProfile;
  index: number;
  step: number;
  scroll: SharedValue<number>;
  portrait?: string;
};

export const CollectionCard = memo(function CollectionCard({
  card,
  index,
  step,
  scroll,
  portrait,
  ...controls
}: Props) {
  const reduced = useReducedMotion();
  const offset = useDerivedValue(() => (reduced ? 0 : Math.min(1, Math.max(-1, index - scroll.value / step))));
  const pose = useAnimatedStyle(() => {
    const distance = Math.abs(offset.value);
    return {
      transform: [
        { perspective: 900 },
        { rotateY: -offset.value * 12 + "deg" },
        { translateX: -offset.value * 6 },
        { translateY: distance * 10 },
        { rotateZ: offset.value * 4 + "deg" },
        { scale: 1 - 0.065 * distance },
      ],
    };
  });
  return (
    <View style={[styles.slot, { width: step }]}>
      <Animated.View style={pose}>
        <CardFace
          card={card}
          width={step - 14}
          portrait={portrait}
          mine={index === 0}
          controls={controls}
          light={offset}
        />
      </Animated.View>
    </View>
  );
});

type FaceProps = {
  card: CollectionProfile;
  width: number;
  light: SharedValue<number>;
  portrait?: string;
  mine?: boolean;
  controls?: Controls;
};
export function CardFace({ card, width, light, portrait, mine = false, controls }: FaceProps) {
  const { activeTheme, isDark } = useTheme();
  const demo = card.id.startsWith("demo:");
  const unit = width / 315;
  const tile = demo ? card.tile : undefined;
  const photo = portrait ?? card.photo;
  const links = networks.filter(([key]) => card[key]);
  const guest = mine && card.name === "KOPIA Local user";
  const name = guest ? "My card" : card.name;
  const longName = name.length > 20;
  const [first, ...rest] = name.split(/\s+/u);
  const edition = !mine && ACCENTS.includes(card.accent as Accent) ? (card.accent as Accent) : activeTheme.accent;
  const tint = accentSwatches[edition];
  const pearl = mix(tint, "#FFFFFF", 0.82);
  const serial = printNumber(card.id);
  const major = card.major || card.about;
  const details = [card.college, card.year].filter(Boolean).join("  ·  ");
  const diameter = 98 * unit;
  const reduced = useReducedMotion();
  const flash = useSharedValue(0);
  const reflection = useDerivedValue(() => light.value + flash.value);
  const polish = () => {
    if (reduced) return;
    flash.value = 0.88;
    flash.value = withTiming(0, { duration: 800, easing: Easing.out(Easing.quad) });
  };
  return (
    <View
      style={[
        styles.card,
        {
          width,
          height: cardHeight(width),
          borderRadius: 20 * unit,
          shadowColor: isDark ? "#000" : mix(tint, "#101426", 0.65),
          shadowOpacity: isDark ? 0.55 : 0.31,
        },
      ]}
    >
      <View style={[styles.stock, { borderRadius: 20 * unit, backgroundColor: mix(tint, "#080B1B", 0.79) }]}>
        <CardFoil tint={tint} die={parseInt(serial, 36)} />
        <Pressable
          style={StyleSheet.absoluteFill}
          accessibilityLabel={
            mine ? [name, major, details, "Edit profile and photo"].filter(Boolean).join(", ") : undefined
          }
          accessibilityRole={mine ? "button" : undefined}
          accessible={mine}
          focusable={mine}
          onPress={mine && controls ? () => controls.onAction(card) : polish}
        >
          <View
            style={[
              styles.photo,
              {
                backgroundColor: pearl,
                width: diameter,
                height: diameter,
                borderRadius: diameter / 2,
                top: 104 * unit,
              },
            ]}
          >
            {tile !== undefined ? (
              <DemoPortrait size={diameter} tile={tile} />
            ) : photo ? (
              <Image
                source={{ uri: "data:image/jpeg;base64," + photo }}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
                cachePolicy="memory"
              />
            ) : guest ? (
              <UserRound size={diameter * 0.46} color={mix(tint, "#020716", 0.45)} />
            ) : (
              <Text
                adjustsFontSizeToFit
                maxFontSizeMultiplier={1}
                numberOfLines={1}
                style={[styles.initials, { color: mix(tint, "#020716", 0.45), fontSize: diameter * 0.5 }]}
              >
                {initials(name)}
              </Text>
            )}
          </View>
          <View style={[styles.caption, { top: 250 * unit, height: 115 * unit }]}>
            <Text
              numberOfLines={longName ? 2 : 1}
              adjustsFontSizeToFit
              minimumFontScale={0.6}
              maxFontSizeMultiplier={1.04}
              style={[
                styles.name,
                {
                  fontSize: unit * (longName ? 24 : Math.min(36, 475 / name.length)),
                  lineHeight: unit * (longName ? 28 : 44),
                },
              ]}
            >
              {first}
              {rest.length ? <Text style={styles.surname}>{" " + rest.join(" ")}</Text> : null}
            </Text>
            {major || (mine && !details) ? (
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.78}
                maxFontSizeMultiplier={1.1}
                style={[styles.major, { color: pearl, fontSize: 17 * unit, lineHeight: 24 * unit }]}
              >
                {major || "Tap to add your details"}
              </Text>
            ) : null}
            {details ? (
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                style={[styles.meta, { color: pearl, fontSize: 15 * unit, lineHeight: 22 * unit }]}
              >
                {details}
              </Text>
            ) : null}
          </View>
        </Pressable>
        <View style={styles.top} pointerEvents="box-none">
          <CardBrand size={25 * unit} color="#FFFFFF" />
          <View style={{ flex: 1 }} pointerEvents="none" />
          {controls ? (
            <>
              {!mine ? (
                <Pressable
                  style={styles.action}
                  accessibilityLabel={"Manage " + card.name}
                  accessibilityRole="button"
                  onPress={() => controls.onAction(card)}
                >
                  <Mark name="more" size={20} color={pearl} />
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={mine ? "Edit profile" : (controls.favourite ? "Unstar " : "Star ") + name}
                accessibilityState={mine ? {} : { selected: controls.favourite }}
                onPress={() => (mine ? controls.onAction(card) : controls.onStar(card.id))}
                style={({ pressed }) => [styles.action, { opacity: pressed ? 0.55 : 1 }]}
              >
                <Mark name={mine ? "pencil" : "star"} size={21} color="#FFFFFF" filled={!mine && controls.favourite} />
              </Pressable>
            </>
          ) : null}
        </View>
        <View style={styles.footer} pointerEvents="box-none">
          <Text
            maxFontSizeMultiplier={1}
            numberOfLines={1}
            style={[styles.number, { fontSize: 12 * unit, color: pearl }]}
          >
            {"Nº " + serial}
          </Text>
          <View style={{ flex: 1 }} pointerEvents="none" />
          {demo ? (
            <Text maxFontSizeMultiplier={1} style={[styles.number, { color: pearl, fontSize: 11 * unit }]}>
              DEMO
            </Text>
          ) : null}
          {links.length ? (
            links.map(([key, label, url]) => (
              <Pressable
                key={key}
                style={[styles.link, links.length === 1 && { flexShrink: 1 }]}
                accessibilityLabel={label + " " + card[key]}
                accessibilityRole="link"
                onPress={() =>
                  void Linking.openURL(url + encodeURIComponent(card[key]!)).catch(() =>
                    Alert.alert("Could not open " + label),
                  )
                }
              >
                <NetworkIcon name={key} color={pearl} />
                {links.length === 1 ? (
                  <Text numberOfLines={1} style={[styles.handle, { color: pearl }]}>
                    {card[key]}
                  </Text>
                ) : null}
              </Pressable>
            ))
          ) : !demo ? (
            <View style={styles.bars}>
              {Array.from(serial).map((letter, i) => (
                <View key={i} style={{ width: (1 + (letter.charCodeAt(0) % 4)) * unit, backgroundColor: pearl }} />
              ))}
            </View>
          ) : null}
        </View>
        <Glint width={width} light={reflection} />
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  slot: { paddingTop: 20, paddingBottom: 24, alignItems: "center" },
  card: { shadowOffset: { width: 0, height: 8 }, shadowRadius: 12, elevation: 9, backgroundColor: "#101528" },
  stock: { flex: 1, overflow: "hidden" },
  top: {
    position: "absolute",
    left: "8%",
    right: "5%",
    top: "3.5%",
    height: "10%",
    flexDirection: "row",
    alignItems: "center",
  },
  action: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  photo: {
    position: "absolute",
    alignSelf: "center",
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  initials: { fontFamily: fonts.serif, letterSpacing: -2, paddingRight: 4 },
  caption: { position: "absolute", left: "8%", right: "8%", alignItems: "center", justifyContent: "center", gap: 3 },
  name: { letterSpacing: -1.4, fontFamily: fonts.semibold, textAlign: "center", color: "white", paddingHorizontal: 4 },
  surname: { fontFamily: fonts.serif, letterSpacing: -1.2 },
  major: { fontFamily: fonts.medium, letterSpacing: -0.35, textAlign: "center" },
  meta: { fontFamily: fonts.regular, textAlign: "center" },
  footer: {
    position: "absolute",
    left: "8%",
    right: "8%",
    height: "12%",
    bottom: "2.8%",
    flexDirection: "row",
    alignItems: "center",
  },
  number: { fontFamily: "RobotoMonoOriginal", letterSpacing: 1.4 },
  bars: { flexDirection: "row", height: 14, gap: 3, transform: [{ skewX: "-20deg" }] },
  link: { flexDirection: "row", justifyContent: "center", alignItems: "center", minWidth: 44, minHeight: 44, gap: 5 },
  handle: { fontSize: 13, fontFamily: fonts.medium, flexShrink: 1 },
});
