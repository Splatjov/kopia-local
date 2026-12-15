import { memo, useId } from "react";
import { StyleSheet } from "react-native";
import Animated, { type SharedValue, useAnimatedStyle, useReducedMotion } from "react-native-reanimated";
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from "react-native-svg";
import { mix } from "@/theme/palette";

// A single engraved path per die. Rotating the elliptical cuts produces a
// guilloché ring, with a different number of lobes for each print.
function engraving(lobes: number) {
  const count = lobes * 8;
  const cuts = [];
  for (let i = 0; i < count; i++) {
    const angle = (i * Math.PI * 2) / count;
    const radius = 89 + 6 * Math.cos(angle * lobes);
    const x = Number((Math.cos(angle) * radius).toFixed(2));
    const y = Number((Math.sin(angle) * radius).toFixed(2));
    const arc = "A" + radius.toFixed(2) + " 54 " + (360 * i) / count;
    cuts.push("M" + x + " " + y + arc + " 0 1 " + -x + " " + -y);
  }
  return cuts.join(" ");
}
const dies = [8, 10, 12].map(engraving);
export const cardHeight = (width: number) => (width * 88) / 63;

export function FoilGradient({ id }: { id: string }) {
  return (
    <LinearGradient id={id} x1="0%" y1="0%" x2="95%" y2="100%">
      <Stop offset="0" stopColor="#92ADC5" />
      <Stop offset="0.11" stopColor="#FFFAEE" />
      <Stop offset="0.23" stopColor="#9ACDEC" />
      <Stop offset="0.34" stopColor="#E1C0FB" />
      <Stop offset="0.43" stopColor="#FFF3CA" />
      <Stop offset="0.51" stopColor="#AAFFF5" />
      <Stop offset="0.65" stopColor="#8599D7" />
      <Stop offset="0.77" stopColor="#F4DEFF" />
      <Stop offset="0.87" stopColor="#FFFFEB" />
      <Stop offset="1" stopColor="#95CEEA" />
    </LinearGradient>
  );
}

export const CardFoil = memo(function CardFoil({ tint, die }: { tint: string; die: number }) {
  const id = useId().replace(/[^a-z0-9]/gi, "");
  const foil = "url(#" + id + "foil)";
  const dark = mix(tint, "#080B1B", 0.79);
  return (
    <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 315 440">
      <Defs>
        <FoilGradient id={id + "foil"} />
        <LinearGradient id={id + "ink"} x1="8%" y1="0%" x2="68%" y2="100%">
          <Stop offset="0" stopColor={dark} />
          <Stop offset="0.37" stopColor={mix(tint, "#0E1032", 0.37)} />
          <Stop offset="0.68" stopColor={mix(tint, "#080E22", 0.65)} />
          <Stop offset="1" stopColor={dark} />
        </LinearGradient>
        <RadialGradient id={id + "halo"}>
          <Stop offset="0" stopColor={tint} />
          <Stop offset="1" stopColor={tint} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Rect x="0.5" y="0.5" width="314" height="439" rx="20" fill={foil} stroke="#122448" strokeOpacity="0.32" />
      <Rect
        x="5"
        y="5"
        width="305"
        height="430"
        rx="16"
        fill={"url(#" + id + "ink)"}
        stroke="#FFFFFF"
        strokeOpacity="0.6"
      />
      <Circle cx="157.5" cy="153" r="143" fill={"url(#" + id + "halo)"} />
      <Rect
        x="11"
        y="11"
        width="293"
        height="418"
        rx="11"
        fill="none"
        stroke={foil}
        strokeOpacity="0.65"
        strokeWidth="0.8"
      />
      <Path
        transform="translate(157.5 153)"
        d={dies[die % dies.length]}
        stroke={foil}
        strokeOpacity="0.87"
        strokeWidth="0.72"
        fill="none"
      />
      <Circle cx="157.5" cy="153" r="57" fill={dark} stroke={foil} strokeWidth="1.2" />
      <Circle cx="157.5" cy="153" r="52" fill={foil} />
      <Rect x="25" y="374" width="265" height="0.8" fill={foil} fillOpacity="0.52" />
    </Svg>
  );
});

// Translate the reflection, never redraw the engraving while the deck scrolls.
export function Glint({ light, width }: { light: SharedValue<number>; width: number }) {
  const id = "shine" + useId().replace(/[^a-z0-9]/gi, "");
  const reduced = useReducedMotion();
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: reduced ? 0 : light.value * width * 1.4 }],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { left: -width / 2, right: -width / 2 }, style]}
    >
      <Svg width="100%" height="100%" viewBox="0 0 630 440">
        <Defs>
          <LinearGradient id={id} x1="0%" x2="100%" y1="0%" y2="66%">
            <Stop offset="0.18" stopColor="#FFEEFF" stopOpacity="0" />
            <Stop offset="0.28" stopColor="#F9DCFF" stopOpacity="0.09" />
            <Stop offset="0.337" stopColor="white" stopOpacity="0.21" />
            <Stop offset="0.339" stopColor="white" stopOpacity="0.035" />
            <Stop offset="0.353" stopColor="#9EFCFF" stopOpacity="0.15" />
            <Stop offset="0.41" stopColor="#9EFCFF" stopOpacity="0" />
            <Stop offset="0.62" stopColor="#E2E5FF" stopOpacity="0" />
            <Stop offset="0.72" stopColor="#E2E5FF" stopOpacity="0.11" />
            <Stop offset="0.8" stopColor="#FFF8EA" stopOpacity="0" />
          </LinearGradient>
        </Defs>
        <Rect width="630" height="440" fill={"url(#" + id + ")"} />
      </Svg>
    </Animated.View>
  );
}
